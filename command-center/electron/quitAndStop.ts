/**
 * Quit and stop Claude (T20.06, flows/background-helper.md section 4a, ADR-021): one command that stops every Claude process and the helper, then quits
 * the app with no fresh helper. The confirm is drawn by the page; this is what main does around it.
 *
 * Limits are Orca's (decisions.md 2026-11-20): the helper kills every tree at once and checks for up to 6.5 s that each `claude` is gone. When it says
 * not ok, does not answer in 6.5 s, or its pipe stays, main kills the helper's own tree and checks the helper and every recorded `claude` for another
 * 6.5 s. Anything alive then keeps the app open and the page shows C-HLP-29.
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { AppCommand } from '../shared/bridge.ts'
import { askHello, askQuitStop, ProbeError } from '../server/host/control.ts'
import type { Hello } from '../server/host/control.ts'
import { isAlive, killTree, processStartTime } from '../server/host/processes.ts'
import { QUIT_STOP_POLL_INTERVAL_MS, QUIT_STOP_POLL_WINDOW_MS, waitUntilGone } from '../server/host/quitStop.ts'
import type { GoneDeps, QuitReport, Tracked } from '../server/host/quitStop.ts'
import { STORE_FILE } from '../server/store/backend.ts'
import type { Supervisor } from './helper.ts'

/** The `claude` processes the store says Command Center started (pid and start time), read from the file: the helper clears them as it stops them, and may not answer. */
export async function recordedClaude(dataDir: string): Promise<Tracked[]> {
  try {
    const store = JSON.parse(await readFile(path.join(dataDir, STORE_FILE), 'utf8')) as { sessions?: Array<{ pid?: unknown; pidStartedAt?: unknown }> }
    return (store.sessions ?? []).flatMap((s) => (Number.isInteger(s.pid) && typeof s.pidStartedAt === 'number' ? [{ pid: s.pid as number, startedAt: s.pidStartedAt }] : []))
  } catch {
    // No store file, or one that cannot be read: the helper's own report is all there is.
    return []
  }
}

/** The helper's own clock for `hello.startedAt` and the system's start time of its process differ by a moment. */
const START_SLACK_MS = 2_000

export interface QuitAndStopDeps {
  /** The helper main uses now; undefined when none could be started. */
  helper: () => Hello | undefined
  pipe: string
  dataDir: string
  supervisor: Pick<Supervisor, 'hold' | 'stop'>
  /** Quits the app. */
  quit: () => void
  /** Asks the open window to do something (checked against the helper's origin by the caller). */
  tell: (command: AppCommand) => void
  /** Brings the window forward, creating it when there is none (macOS). Resolves once the page can receive commands. */
  showWindow: () => Promise<void>
  /** How many sessions the helper is working or waiting on; undefined when it cannot be read. */
  activity: () => Promise<number | undefined>
  ask?: (pipe: string, timeoutMs: number) => Promise<QuitReport>
  probe?: (pipe: string, timeoutMs?: number) => Promise<Hello>
  kill?: (pid: number) => Promise<boolean>
  startTime?: (pid: number) => Promise<number | undefined>
  recorded?: (dataDir: string) => Promise<Tracked[]>
  gone?: GoneDeps
  windowMs?: number
  intervalMs?: number
}

export interface QuitAndStop {
  /** Stops the helper and every Claude process, then quits. Resolves when the attempt is over: quit (the app ends), or failed (the page was told). Asked twice at once, it is one attempt. */
  quitAndStop(): Promise<void>
  /** The tray and the app menu: with no session working or waiting it quits at once and opens no window; otherwise the window comes forward with the confirm. */
  requestQuitAndStop(): Promise<void>
  /** The confirm was cancelled after a failed attempt: the crash watcher's normal rules resume. */
  cancel(): void
}

export function createQuitAndStop(deps: QuitAndStopDeps): QuitAndStop {
  const { pipe, dataDir, supervisor, windowMs = QUIT_STOP_POLL_WINDOW_MS, intervalMs = QUIT_STOP_POLL_INTERVAL_MS } = deps
  const ask = deps.ask ?? askQuitStop
  const probe = deps.probe ?? askHello
  const kill = deps.kill ?? ((pid: number) => killTree(pid))
  const startTime = deps.startTime ?? ((pid: number) => processStartTime(pid))
  const recorded = deps.recorded ?? recordedClaude
  const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
  const gone: GoneDeps = { windowMs, intervalMs, startTime, ...deps.gone }
  const alive = gone.alive ?? isAlive
  let inFlight: Promise<void> | undefined
  // Kept from the first attempt until the confirm is cancelled or the app quits: a retry meets the same held watcher.
  let release: (() => void) | undefined

  /** True once nothing listens on the control pipe any more, false when the helper is still there after `windowMs`. */
  async function pipeClosed(): Promise<boolean> {
    for (const deadline = Date.now() + windowMs; ; ) {
      try {
        await probe(pipe, 500)
      } catch (e) {
        if (e instanceof ProbeError && e.kind === 'absent') return true
      }
      if (Date.now() >= deadline) return false
      await sleep(intervalMs)
    }
  }

  async function attempt(): Promise<void> {
    release ??= supervisor.hold()
    const helper = deps.helper()
    const claude = await recorded(dataDir)
    const report = await ask(pipe, windowMs).catch(() => undefined)
    let stopped = report?.ok === true && (await pipeClosed())
    if (!stopped) {
      // Not ok, no answer, or a helper that stayed: the helper's own tree goes, then everything is looked at once more.
      const tracked = [...claude]
      const started = helper && alive(helper.pid) ? await startTime(helper.pid) : undefined
      // The helper's pid is still the helper when that process began before the helper said hello: a pid the system reused began after the helper was gone.
      if (helper && started !== undefined && started <= helper.startedAt + START_SLACK_MS) {
        await kill(helper.pid).catch(() => false)
        tracked.push({ pid: helper.pid, startedAt: started })
      }
      stopped = (await waitUntilGone(tracked, gone)).length === 0
    }
    if (!stopped) return deps.tell('quit-and-stop-failed')
    release = undefined
    supervisor.stop()
    deps.quit()
  }

  function quitAndStop(): Promise<void> {
    inFlight ??= attempt().finally(() => (inFlight = undefined))
    return inFlight
  }

  return {
    quitAndStop,
    async requestQuitAndStop() {
      if (inFlight) return inFlight
      // A helper that cannot be read is asked about in the window: the page counts the sessions itself.
      const active = deps.helper() ? await deps.activity() : 0
      if (active === 0) return quitAndStop()
      await deps.showWindow()
      deps.tell('confirm-quit-and-stop')
    },
    cancel() {
      release?.()
      release = undefined
    },
  }
}
