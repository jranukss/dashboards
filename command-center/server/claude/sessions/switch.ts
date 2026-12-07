/**
 * Switching a session between the chat and the terminal (T17.04, architecture §5.4, product/v2/flows/switch-view.md): one
 * Claude conversation, one process at a time. The old view's process is closed through its manager (which pauses the queued
 * messages), given 5 s to leave and then killed with its tree; only when the lock shows nobody holds the conversation does
 * the other view start with `resume`, and only then is `view` saved. The switch never writes "Stopped by you", never moves the
 * task and never changes its status: Juan is still in the session. A switch that stopped a turn or a request keeps a `SwitchMark`
 * on the session (T17.07), so the chat history does not show the CLI's interrupt marker as "Stopped by you" and shows the
 * cancelled requests as receipts.
 *
 * Nothing here calls the chat manager's `send`, `sendPaused` or `resume`, and the terminal path never does either, so a
 * turn typed in the terminal never lifts the pause (Q-074 A, assumed).
 */
import type { ClaudeSession, SwitchMark } from '../../../shared/model.ts'
import { hostEnv } from '../../host/paths.ts'
import type { HostEnv } from '../../host/paths.ts'
import type { Store } from '../../store/store.ts'
import type { PtyManager } from '../pty/manager.ts'
import type { ChatManager } from '../sdk/manager.ts'
import { killProcessTree } from '../sdk/spawn.ts'
import type { Refusal } from '../start.ts'
import type { SessionLock } from './lock.ts'
import { withMark } from './switchMarks.ts'

/** How long the old process gets to leave before its tree is killed. */
export const SWITCH_WAIT_MS = 5000
/** How long after the kill the old process may take to be reported gone. */
const KILL_WAIT_MS = 2000

export type View = ClaudeSession['view']

export type SwitchResult =
  | { ok: true; view: View }
  /** A turn runs or a request waits: nothing changed; ask Juan, then call again with `force`. `queued` messages would pause. */
  | { ok: false; needsConfirm: true; reason: 'working' | 'waiting'; queued: number }
  | Refusal

export interface SwitchDeps {
  store: Store
  lock: SessionLock
  chat: ChatManager
  terminals: PtyManager
  host?: HostEnv
  log?: (message: string) => void
  /** Replaced in tests. */
  killTree?: (pid: number, host: HostEnv) => Promise<boolean>
  waitMs?: number
}

export interface Switcher {
  /** Moves the session to `to`. A running turn or a waiting request needs `force` (Juan confirmed). */
  switchView(sessionId: string, to: View, options?: { force?: boolean }): Promise<SwitchResult>
  /** Resolves once no switch of the session is running or waiting; at once when none is. */
  settled(sessionId: string): Promise<void>
}

const NOT_HERE: Refusal = { ok: false, status: 404, error: 'That session is not here any more.' }
const ARCHIVED: Refusal = { ok: false, status: 409, error: 'This project is archived. Unarchive it to switch.' }

const failed = (reason: string): Refusal => ({ ok: false, status: 500, error: `Couldn't switch: ${reason}`, reason })

export function createSwitcher(deps: SwitchDeps): Switcher {
  const { store, lock, chat, terminals, log = () => {} } = deps
  const host = deps.host ?? hostEnv()
  const kill = deps.killTree ?? killProcessTree
  const waitMs = deps.waitMs ?? SWITCH_WAIT_MS
  /** One switch at a time per session: a second click or window waits for the first to finish. */
  const chains = new Map<string, Promise<unknown>>()

  const sessionOf = (id: string) => store.get().sessions.find((s) => s.id === id)

  function archived(session: ClaudeSession): boolean {
    const data = store.get()
    const { owner } = session
    const projectId = owner.kind === 'project' ? owner.projectId : owner.kind === 'task' ? data.tasks.find((t) => t.id === owner.taskId)?.projectId : undefined
    return data.projects.find((p) => p.id === projectId)?.closedAt !== undefined
  }

  function patch(sessionId: string, fields: Partial<ClaudeSession>) {
    store.apply((draft) => {
      const session = draft.sessions.find((s) => s.id === sessionId)
      if (!session) return
      const record = session as unknown as Record<string, unknown>
      for (const [key, value] of Object.entries(fields)) {
        if (value === undefined) delete record[key]
        else record[key] = value
      }
      session.updatedAt = Date.now()
    })
  }

  /** What the old view is doing now: a turn, or a request waiting. The queue only exists in the chat. */
  function activity(session: ClaudeSession): { reason: 'working' | 'waiting'; queued: number } | undefined {
    if (chat.isOpen(session.id)) {
      const waiting = chat.prompts(session.id).length > 0
      if (!waiting && chat.liveOf(session.id) === undefined) return undefined
      return { reason: waiting ? 'waiting' : 'working', queued: chat.items(session.id).filter((item) => item.kind === 'you' && item.queued).length }
    }
    // A terminal's turn is known from its hooks: the record says working or waiting while it runs.
    if (terminals.isOpen(session.id) && (session.state === 'working' || session.state === 'waiting')) return { reason: session.state, queued: 0 }
    return undefined
  }

  /** Whether `done` settles within `ms`; a rejection counts as settled, the lock tells whether it worked. */
  async function settlesWithin(done: Promise<unknown>, ms: number): Promise<boolean> {
    let timer: NodeJS.Timeout
    const timeout = new Promise<boolean>((resolve) => (timer = setTimeout(() => resolve(false), ms)))
    const settled = done.then(
      () => true,
      (error: unknown) => {
        log(`Closing the old view of a session failed: ${error instanceof Error ? error.message : String(error)}`)
        return true
      },
    )
    return Promise.race([settled, timeout]).finally(() => clearTimeout(timer))
  }

  /** Closes the process of the view being left. Resolves with why it could not, or nothing when the lock is free of it. */
  async function closeOld(session: ClaudeSession, from: View, pending: 'working' | 'waiting' | undefined): Promise<string | undefined> {
    const pid = session.pid
    const closing = (async () => {
      if (from === 'terminal') return terminals.close(session.id)
      // A turn is interrupted first; a waiting request is cancelled by the close, with its C-PERM-14 receipt.
      if (pending === 'working') await chat.interrupt(session.id)
      return chat.close(session.id, { reason: 'switch' })
    })()
    if (!(await settlesWithin(closing, waitMs))) {
      log(`The ${from} of session ${session.id} did not leave in ${waitMs} ms: killing its tree`)
      if (pid !== undefined) await kill(pid, host).catch(() => false)
      await settlesWithin(closing, KILL_WAIT_MS)
    }
    const holder = lock.holder(sessionOf(session.id)?.claudeSessionId ?? session.claudeSessionId)
    return holder === from ? `the ${from} did not stop` : undefined
  }

  function markOf(at: number, from: View, to: View, cancelled: NonNullable<SwitchMark['cancelled']>): SwitchMark {
    return { at, until: Date.now(), from, to, ...(cancelled.length > 0 && { cancelled }) }
  }

  async function run(sessionId: string, to: View, force: boolean): Promise<SwitchResult> {
    const session = sessionOf(sessionId)
    if (!session) return NOT_HERE
    if (archived(session)) return ARCHIVED
    if (session.view === to) return { ok: true, view: to }
    const from = session.view
    const busy = activity(session)
    if (busy && !force) return { ok: false, needsConfirm: true, ...busy }

    // A mark only when something was stopped: the requests are read before the close takes them (they only wait in the chat).
    const at = Date.now()
    const cancelled = busy && from === 'chat' ? chat.prompts(sessionId).map((p) => ({ promptKind: p.kind, line: p.line, at: p.at })) : []
    const stuck = await closeOld(session, from, busy?.reason)
    const marked = busy ? { switches: withMark(sessionOf(sessionId)?.switches, markOf(at, from, to, cancelled)) } : {}
    const started = stuck === undefined ? await open(sessionId, to) : failed(stuck)
    if (!started.ok) {
      // The old process is gone: the session stays in the view it was in, idle, and the next message continues there.
      patch(sessionId, { state: 'idle', question: undefined, asking: undefined, ...marked })
      return started
    }
    // The old view's exit marks the session stopped; the switch is not a stop.
    patch(sessionId, { view: to, state: 'idle', question: undefined, asking: undefined, error: undefined, ...marked })
    return { ok: true, view: to }
  }

  /** Starts the other view, resuming the same conversation. The terminal starts at its default size; the pane resizes it as it attaches. */
  async function open(sessionId: string, to: View): Promise<{ ok: true } | Refusal> {
    const opened = to === 'terminal' ? await terminals.open(sessionId, 80, 24) : await chat.open(sessionId)
    return opened.ok ? opened : failed(opened.reason ?? opened.error)
  }

  return {
    switchView(sessionId, to, options) {
      const before = chains.get(sessionId) ?? Promise.resolve()
      const next = before.then(() => run(sessionId, to, options?.force === true))
      const tail = next.catch(() => undefined)
      chains.set(sessionId, tail)
      void tail.then(() => chains.get(sessionId) === tail && chains.delete(sessionId))
      return next
    },
    async settled(sessionId) {
      // A switch queued while we waited has replaced the chain's tail: wait for that one too.
      for (let tail = chains.get(sessionId); tail; tail = chains.get(sessionId)) await tail
    },
  }
}
