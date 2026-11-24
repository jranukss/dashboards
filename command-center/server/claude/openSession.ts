/**
 * Opening a task's Claude session outside the page (R-CL-30 to R-CL-32, R-CL-43, CR-001, CR-003). A desktop session opens in the
 * desktop app with its own link and is never resumed as a process; a background session opens as a copy in the app, or is
 * resumed with `claude --resume <id>` in a terminal in its folder, and falls back to that terminal when the app cannot be
 * opened; one already running in a terminal is brought to the front instead (R-OS-41). Only ids from the store reach a link or a command, never text from the page.
 */
import type { Task } from '../../shared/model.ts'
import { open } from '../host/opener.ts'
import { claudeBin } from '../host/locate.ts'
import { claudeHome, hostEnv } from '../host/paths.ts'
import type { HostEnv } from '../host/paths.ts'
import { openTerminal } from '../host/terminal.ts'
import type { Store } from '../store/store.ts'
import { NO_CLI } from './runs.ts'
import { handlerRegistered } from './deeplinks.ts'
import { commandFor } from './conversationOpen.ts'
import { focusLive } from './focusLive.ts'

export type OpenTarget = 'conversation' | 'copy' | 'terminal'
export type OpenOutcome = { ok: true; fellBack?: 'terminal' } | { ok: false; status: 404 | 409 | 422 | 500; error: string }

export const NO_FOLDER = "Can't resume this session: Command Center doesn't know which folder it ran in."
export const NO_SESSION = 'This task has no Claude session to open.'
export const NOT_STARTED = "Claude desktop hasn't started this session yet."

/** What a link or a command may carry as a session id. */
const SAFE_ID = /^[A-Za-z0-9_-]{1,100}$/

export interface OpenSessionOptions {
  store: Store
  host?: HostEnv
  /** Whether a `claude:` handler is registered; tests replace it. */
  handler?: (host: HostEnv) => Promise<boolean>
  /** Claude CLI's home, where the live registry is. */
  home?: string
  /** Focuses the terminal window above a pid (R-OS-41); tests replace it. */
  focus?: (pid: number) => Promise<boolean>
}

const refuse = (status: 409 | 422 | 500, error: string): OpenOutcome => ({ ok: false, status, error })

export function createSessionOpener({ store, host = hostEnv(), handler = handlerRegistered, home = claudeHome(host).path, focus }: OpenSessionOptions) {
  async function inDesktop(session: NonNullable<Task['session']>): Promise<OpenOutcome> {
    const id = session.desktopSessionId ?? session.cliSessionId
    if (!id || !SAFE_ID.test(id)) return refuse(409, NOT_STARTED)
    // The app's own link for its conversation; a session it never recorded is imported as a copy.
    const url = session.desktopSessionId ? `claude://claude.ai/epitaxy/${id}` : `claude://resume?session=${id}`
    if (!(await handler(host))) return refuse(422, "Couldn't open Claude: Claude desktop isn't installed on this machine")
    const opened = await open(url, { host })
    return opened.ok ? { ok: true } : refuse(422, opened.reason)
  }

  async function inTerminal(session: NonNullable<Task['session']>, id: string): Promise<{ ok: true } | { ok: false; reason: string }> {
    const bin = claudeBin(host)
    if (!bin.found) return { ok: false, reason: NO_CLI }
    const opened = await openTerminal(session.folder, commandFor(bin.path, id, host), store.get().settings.terminal, { host })
    return opened.ok ? { ok: true } : { ok: false, reason: opened.reason }
  }

  return async function openSession(taskId: string, target: OpenTarget): Promise<OpenOutcome> {
    const task = store.get().tasks.find((t) => t.id === taskId)
    if (!task) return { ok: false, status: 404, error: 'That task is not here any more.' }
    const { session } = task
    if (!session || session.launch) return refuse(409, NO_SESSION)
    // Settings never turns a desktop conversation into a terminal (CR-001).
    if (session.kind === 'desktop') return inDesktop(session)
    const id = session.cliSessionId
    if (!session.folder) return refuse(409, NO_FOLDER)
    if (!id || !SAFE_ID.test(id)) return refuse(409, NO_SESSION)
    // Running in a terminal right now: bring that window to the front instead of a second copy (R-OS-41).
    if (await focusLive(id, { home, host, focus })) return { ok: true }
    if (target !== 'terminal' && (await handler(host))) {
      const opened = await open(`claude://resume?session=${id}`, { host })
      if (opened.ok) return { ok: true }
    }
    const terminal = await inTerminal(session, id)
    if (!terminal.ok) return refuse(500, terminal.reason)
    return target === 'terminal' ? { ok: true } : { ok: true, fellBack: 'terminal' }
  }
}

export type SessionOpener = ReturnType<typeof createSessionOpener>
