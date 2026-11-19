/**
 * A session that is running in a terminal right now is brought to the front instead of opened a second time (R-OS-41): found
 * in Claude's live registry, then its terminal window focused. False, for any reason, means "open it the usual way".
 */
import type { HostEnv } from '../host/paths.ts'
import { focusSessionWindow } from '../host/windowFocus.ts'
import { liveEntry, readRegistry } from './registry.ts'

export interface FocusLiveOptions {
  /** Claude CLI's home, where `sessions/` holds the live registry. */
  home: string
  host: HostEnv
  /** Focuses the window above a pid; tests replace it. */
  focus?: (pid: number) => Promise<boolean>
}

export async function focusLive(sessionId: string, { home, host, focus = (pid) => focusSessionWindow(pid, { host }) }: FocusLiveOptions): Promise<boolean> {
  try {
    const entry = liveEntry(await readRegistry(home), sessionId)
    return entry ? await focus(entry.pid) : false
  } catch {
    return false
  }
}
