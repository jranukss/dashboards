/**
 * How "Quit and stop Claude" checks that every process is gone (T20.06, flows/background-helper.md section 4a). The helper uses it after it
 * force-killed every Claude tree, and the app uses it again after it killed a helper that did not answer.
 *
 * Values from stablyai/orca (MIT), commit 44cf9c33, src/main/ipc/pty/ipc/pty-management.ts: the list is polled every 100 ms for up to 6.5 s.
 * Orca stays open when anything is still listed after that, and so does Command Center.
 */
import { isAlive, processStartTime, sameStart } from './processes.ts'

export const QUIT_STOP_POLL_WINDOW_MS = 6_500
export const QUIT_STOP_POLL_INTERVAL_MS = 100

/** A process Command Center started: a pid is not an identity (the system reuses them), the pid with its start time is. */
export interface Tracked {
  pid: number
  startedAt: number
}

/** What the helper answers to `stop` with `quitting: true`: `survivors` are the pids still running after the poll window. */
export interface QuitReport {
  ok: boolean
  survivors: number[]
}

export interface GoneDeps {
  alive?: (pid: number) => boolean
  startTime?: (pid: number) => Promise<number | undefined>
  sleep?: (ms: number) => Promise<void>
  now?: () => number
  windowMs?: number
  intervalMs?: number
}

/** The pids of `tracked` that are still the same running process once the poll window has passed; returns as soon as none is. */
export async function waitUntilGone(tracked: readonly Tracked[], { alive = isAlive, startTime = (pid) => processStartTime(pid), sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), now = Date.now, windowMs = QUIT_STOP_POLL_WINDOW_MS, intervalMs = QUIT_STOP_POLL_INTERVAL_MS }: GoneDeps = {}): Promise<number[]> {
  const deadline = now() + windowMs
  // Reading a start time takes a moment on Windows: it is read once per pid, and later rounds only ask whether the pid is still there.
  const confirmed = new Set<number>()
  let left = [...tracked]
  for (;;) {
    const still: Tracked[] = []
    for (const item of left) {
      if (!alive(item.pid)) continue
      if (!confirmed.has(item.pid)) {
        // A pid that now belongs to another program is not ours to wait for. A start time that cannot be read (a slow system) does not make a live process gone.
        const actual = await startTime(item.pid)
        if (actual !== undefined && !sameStart(item.startedAt, actual)) continue
        confirmed.add(item.pid)
      }
      still.push(item)
    }
    left = still
    if (!left.length || now() >= deadline) return left.map((item) => item.pid)
    await sleep(intervalMs)
  }
}
