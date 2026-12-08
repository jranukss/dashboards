/**
 * Launches the built app (out/), or the packaged executable that `CC_APP_PATH` names (T14.07), under Playwright on fixture data (T14.03). Every launch has its own
 * temp folder, control pipe and PTY log, so tests never meet the real data or a running helper.
 * The helper outlives the app (T20.01): `quit()` closes only the app, and a launch given the `pipe` of an
 * earlier one adopts that helper. `stop()` closes the app, asks the test's helper to stop (its pid comes
 * from `hello`) and fails when any process below it is left.
 */
import { _electron, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import path from 'node:path'
import { readHello } from '../../electron/helper.ts'
import { askHello, askStop, controlPath, readToken } from '../../server/host/control.ts'
import { removeSandbox } from '../fixtures/sandbox.ts'
import type { StoreName } from '../fixtures/stores.ts'
import { buildLaunchEnv, descendants, inspectProcess, isAlive, launchTarget, readPtyLog, waitForExit } from './launchEnv.ts'
import type { BuildOptions } from './launchEnv.ts'

const APP_ROOT = path.resolve(import.meta.dirname, '..', '..')
const HELLO_WAIT_MS = 20_000
/** How long the helper and what it started get to exit once the app is closed. */
export const EXIT_WAIT_MS = 5_000
/** How long the helper gets to exit after `stop`: a working session is given a 3 s grace first (12 stops with two working sessions took 3.3 to 3.8 s), which left little of EXIT_WAIT_MS for a busy machine. */
const HELPER_EXIT_WAIT_MS = 15_000
/** How long `quit()` waits for the app process to exit after `electron.close()` before it ends that process (BUG-115). */
export const QUIT_WAIT_MS = 20_000
/** A `stop()` that takes longer than this is reported with the time each stage took. */
const SLOW_STOP_MS = 10_000

export interface App {
  electron: ElectronApplication
  /** The first window. */
  page: Page
  /** The temp folder that holds this test's data, Claude home and logs. */
  root: string
  /** `CC_DATA`. */
  dataDir: string
  /** `CC_HOST_PIPE`: the suffix that names this test's control pipe. */
  pipe: string
  /** The environment the app (and so its helper) was started with. */
  env: NodeJS.ProcessEnv
  /** The helper's pid, from `hello`. */
  helperPid: number
  /** The helper's port (from `hello`) and token (from `helper.token` in the data folder, which `hello` does not carry). */
  helperPort: number
  helperToken: string
  /** Closes the app and leaves the helper running. */
  quit(): Promise<void>
  /** The text of this test's `CC_PTY_LOG`; empty while the file does not exist. */
  ptyLog(): string
  /** Closes the app, stops the helper and removes the temp folder. Rejects when a process is left behind. */
  stop(): Promise<void>
}

export interface LaunchOptions extends BuildOptions {
  store: StoreName | 'none'
  /** False for a launch whose helper does not start (T20.05, `CC_HOST_FAIL_START`): the window shows the helper page, and `helperPid`, `helperPort` and `helperToken` are empty. `stop()` looks for a helper that Try again started. Default true. */
  helper?: boolean
}

/** A `root` that is given belongs to the caller: `stop()` leaves it, so the next launch can start on the same data. */
export async function launchApp({ store, root, v1, pipe: sharedPipe, env: extra, helper: expectHelper = true }: LaunchOptions): Promise<App> {
  const { fixture, env, pipe, ptyLogPath, userDataDir } = buildLaunchEnv(store, process.env, { root, v1, pipe: sharedPipe, env: extra })
  const cleanUp = () => (root ? undefined : removeSandbox(fixture.root))
  const electron = await _electron.launch({ ...launchTarget(APP_ROOT, process.env, userDataDir), env: env as Record<string, string> })
  let helperPid = 0
  let below: number[] = []
  // On Windows the detached helper inherits Playwright's pipes to Electron, so `electron.close()` only settles once the helper is gone.
  // `quit()` therefore waits for the app process itself to exit, and `stop()` awaits `closing` after it has stopped the helper.
  let closing: Promise<void> | undefined
  const proc = electron.process()
  const quit = async () => {
    closing ??= electron.close().catch(() => undefined)
    if (proc.exitCode === null && proc.signalCode === null) {
      const started = Date.now()
      const exited = new Promise<boolean>((resolve) => proc.once('exit', () => resolve(true)))
      const timer = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), QUIT_WAIT_MS))
      if (!(await Promise.race([exited, timer]))) {
        // Only the app's main process is ended: the helper is a separate, detached process and must outlive it.
        const waited = Date.now() - started
        test.info().annotations.push({ type: 'quit-forced', description: String(waited) })
        console.warn(`quit-forced: the app did not exit ${waited} ms after close(); its main process was ended`)
        proc.kill()
        await exited
      }
    }
  }
  const settleClose = () => (closing ? Promise.race([closing, new Promise((resolve) => setTimeout(resolve, EXIT_WAIT_MS))]) : undefined)
  try {
    const page = await electron.firstWindow()
    // The pipe name is this test's own, so the helper that answers `hello` is the one this app started.
    const never = new Promise<never>(() => undefined)
    const hello = expectHelper ? await readHello(controlPath(fixture.dataDir, env), HELLO_WAIT_MS, never) : undefined
    helperPid = hello?.pid ?? 0
    const pipePath = controlPath(fixture.dataDir, env)
    return {
      electron,
      page,
      root: fixture.root,
      dataDir: fixture.dataDir,
      pipe,
      env,
      helperPid,
      helperPort: hello?.port ?? 0,
      helperToken: hello ? ((await readToken(fixture.dataDir)) ?? '') : '',
      quit,
      ptyLog: () => readPtyLog(ptyLogPath),
      stop: async () => {
        // One look at the process table costs a few seconds on Windows (2 to 23 s on a machine under heavy load), so it is taken once, just before the app goes.
        // A helper that already exited (the test closed the window) has nothing left to look under.
        const started = Date.now()
        const laps: string[] = []
        const lap = (stage: string, since: number) => laps.push(`${stage} ${((Date.now() - since) / 1000).toFixed(1)} s`)
        let mark = started
        if (!helperPid) helperPid = (await askHello(pipePath, 1000).catch(() => undefined))?.pid ?? 0
        if (helperPid && isAlive(helperPid)) below = await descendants(helperPid)
        lap('look at the processes', mark)
        mark = Date.now()
        await quit()
        lap('app exit', mark)
        mark = Date.now()
        const left = helperPid ? await stopHelper(pipePath, helperPid, below) : []
        lap('helper stop', mark)
        mark = Date.now()
        await settleClose()
        lap('close settle', mark)
        mark = Date.now()
        cleanUp()
        lap('folder removal', mark)
        // A stop that takes long is shown by stage, so a slow quit is told from a slow look or a slow clean-up (QA19.06-01).
        if (Date.now() - started > SLOW_STOP_MS) {
          test.info().annotations.push({ type: 'stop-slow', description: laps.join(', ') })
          console.warn(`stop-slow: ${laps.join(', ')}`)
        }
        if (left.length) throw new Error(`processes left after the test: ${left.join(', ')}`)
      },
    }
  } catch (e) {
    await quit()
    if (helperPid) await stopHelper(controlPath(fixture.dataDir, env), helperPid, below)
    await settleClose()
    cleanUp()
    throw e
  }
}

/** Asks the helper to stop and gives it HELPER_EXIT_WAIT_MS, and then each process it started EXIT_WAIT_MS, to exit; ends what is left, and returns what was still alive, each as `pid (name command line)`. */
async function stopHelper(pipe: string, helperPid: number, children: number[]): Promise<string[]> {
  await askStop(pipe, 1000).catch(() => undefined)
  const left: string[] = []
  if (!(await waitForExit(helperPid, HELPER_EXIT_WAIT_MS))) {
    left.push((await inspectProcess(helperPid))?.label ?? String(helperPid))
    process.kill(helperPid)
    await waitForExit(helperPid, EXIT_WAIT_MS)
  }
  // What the helper started (a terminal's pseudo-console host, its `claude`) goes a moment after the helper does: it gets the same time.
  const family = new Set([helperPid, ...children])
  for (const pid of children) {
    if (await waitForExit(pid, EXIT_WAIT_MS)) continue
    // Windows hands a freed pid to the next process that starts, and the look was taken seconds ago: a pid whose parent is not ours is another process's.
    const found = await inspectProcess(pid)
    if (!found || !family.has(found.parent)) continue
    left.push(found.label)
    try {
      process.kill(pid)
    } catch {
      // Gone since the look: it is reported above, not fatal here.
    }
  }
  return left
}
