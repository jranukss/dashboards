/**
 * Launches the built app (out/) under Playwright on fixture data (T14.03). Every launch has its own
 * temp folder, control pipe and PTY log, so tests never meet the real data or a running helper.
 * `stop()` closes the app, stops the test's helper (its pid comes from `hello`) and fails when any
 * process below it is left.
 */
import { _electron } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import path from 'node:path'
import { readHello } from '../../electron/helper.ts'
import { controlPath } from '../../server/host/control.ts'
import { removeSandbox } from '../fixtures/sandbox.ts'
import type { StoreName } from '../fixtures/stores.ts'
import { buildLaunchEnv, descendants, isAlive, readPtyLog, waitForExit } from './launchEnv.ts'
import type { BuildOptions } from './launchEnv.ts'

const APP_ROOT = path.resolve(import.meta.dirname, '..', '..')
const HELLO_WAIT_MS = 20_000
/** How long the helper and what it started get to exit once the app is closed. */
export const EXIT_WAIT_MS = 5_000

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
  /** The helper's pid, from `hello`. */
  helperPid: number
  /** The text of this test's `CC_PTY_LOG`; empty while the file does not exist. */
  ptyLog(): string
  /** Closes the app, stops the helper and removes the temp folder. Rejects when a process is left behind. */
  stop(): Promise<void>
}

export interface LaunchOptions extends BuildOptions {
  store: StoreName | 'none'
}

/** A `root` that is given belongs to the caller: `stop()` leaves it, so the next launch can start on the same data. */
export async function launchApp({ store, root, v1 }: LaunchOptions): Promise<App> {
  const { fixture, env, pipe, ptyLogPath, userDataDir } = buildLaunchEnv(store, process.env, { root, v1 })
  const cleanUp = () => (root ? undefined : removeSandbox(fixture.root))
  const electron = await _electron.launch({ args: [`--user-data-dir=${userDataDir}`, APP_ROOT], cwd: APP_ROOT, env: env as Record<string, string> })
  let helperPid = 0
  let below: number[] = []
  try {
    const page = await electron.firstWindow()
    // The pipe name is this test's own, so the helper that answers `hello` is the one this app started.
    const never = new Promise<never>(() => undefined)
    const hello = await readHello(controlPath(fixture.dataDir, env), HELLO_WAIT_MS, never)
    helperPid = hello.pid
    return {
      electron,
      page,
      root: fixture.root,
      dataDir: fixture.dataDir,
      pipe,
      helperPid,
      ptyLog: () => readPtyLog(ptyLogPath),
      stop: async () => {
        // One look at the process table costs a few seconds on Windows, so it is taken once, just before the app goes.
        // A helper that already exited (the test closed the window) has nothing left to look under.
        if (isAlive(helperPid)) below = await descendants(helperPid)
        await electron.close().catch(() => undefined)
        const left = await stopHelper(helperPid, below)
        cleanUp()
        if (left.length) throw new Error(`processes left after the test: ${left.join(', ')}`)
      },
    }
  } catch (e) {
    await electron.close().catch(() => undefined)
    if (helperPid) await stopHelper(helperPid, below)
    cleanUp()
    throw e
  }
}

/** Gives the helper EXIT_WAIT_MS to exit, ends it (and what it started) when it does not, and returns the pids that were still alive. */
async function stopHelper(helperPid: number, children: number[]): Promise<number[]> {
  const left: number[] = []
  if (!(await waitForExit(helperPid, EXIT_WAIT_MS))) {
    left.push(helperPid)
    process.kill(helperPid)
    await waitForExit(helperPid, EXIT_WAIT_MS)
  }
  for (const pid of children) {
    if (!isAlive(pid)) continue
    left.push(pid)
    process.kill(pid)
  }
  return left
}
