/**
 * What a terminal session does to its task's status (T17.03, architecture §5.2 "Status from hooks"): Claude's hook events
 * name the session, and the same `taskTransition` and `writeTransitions` the chat uses move the card, so the events, toasts
 * and notifications are the same. `UserPromptSubmit` is working, a permission `Notification` is waiting with the C-ASK-4
 * line, `Stop` reads the transcript tail and applies v1's R-CL-23 rule, and the process ending marks the session stopped
 * (its task keeps its status). Without hooks installed the transcript is polled every 3 s while the terminal runs. A
 * `SessionStart` that names this session through `CC_APP_SESSION` with a new id (`/clear`, `/resume`) moves the session to
 * that conversation.
 */
import type { LiveEntry, SessionEvent } from '../../../shared/live.ts'
import type { ClaudeSession } from '../../../shared/model.ts'
import type { Store } from '../../store/store.ts'
import type { HookPayload } from '../hooks/events.ts'
import type { LiveMap } from '../live.ts'
import { sanitise } from '../sdk/prompts.ts'
import { asksSomething } from '../status.ts'
import { taskTransition } from '../sessions/taskStatus.ts'
import type { PendingRequest, TurnEnd } from '../sessions/taskStatus.ts'
import { findTranscript, readTranscriptTail } from '../transcript.ts'
import { writeTransitions } from '../taskWrite.ts'
import type { PtyManager } from './manager.ts'

/** Without hooks, how often an open terminal's transcript is read. */
export const POLL_MS = 3000
/** `Stop` can arrive before the final message is on disk: how often and how long it is looked for. */
const STOP_RETRY_MS = 300
const STOP_RETRIES = 6
const LABEL_CAP = 80
/** A file's modified time can trail the clock by a few milliseconds. */
const CLOCK_SKEW_MS = 2000
const WAITING_ACTIVITY = 'Waiting for your answer'
/** The `SessionStart` sources that begin another conversation in the same pane. */
const FOLLOWED_SOURCES = ['clear', 'resume']

export interface TerminalStatusDeps {
  store: Store
  live: LiveMap
  /** The Claude homes, where transcripts are: a session's can be under System default's or under its account's (T21.04). Read each time. */
  homes: () => readonly string[]
  /** The terminal manager, once it exists. */
  terminals: () => PtyManager | undefined
  /** Whether Command Center's hooks are installed: without them the transcript is polled. */
  hooksInstalled: () => boolean
  publishEvent?: (event: SessionEvent) => void
  now?: () => number
  pollMs?: number
  wait?: (ms: number) => Promise<void>
  log?: (message: string) => void
}

export interface TerminalStatus {
  /** A hook event arrived; it matters only when it names a session open in a terminal. */
  hook(payload: HookPayload): Promise<void>
  /** A terminal began running for the session. */
  started(sessionId: string): void
  /** The terminal of the session ended. */
  ended(sessionId: string): void
  /** Stops every poll. */
  stop(): void
}

interface Watched {
  openedAt: number
  turnStartedAt?: number
  /** The transcript's modified time at the last poll that acted: an unchanged file says nothing new. */
  polledAt?: number
  timer?: NodeJS.Timeout
}

/** What a change says about the session, for its record and for its task. */
interface Change {
  live?: LiveEntry
  pending?: PendingRequest
  result?: TurnEnd
  /** When Claude acted; the task's sticky rules compare against it. */
  at: number
}

export function createTerminalStatus(deps: TerminalStatusDeps): TerminalStatus {
  const { store, live, homes, hooksInstalled, publishEvent, now = Date.now, pollMs = POLL_MS, wait = (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)), log = () => {} } = deps
  const watched = new Map<string, Watched>()
  /** One event at a time per session: a `Stop` that is waiting for the transcript must not be overtaken. */
  const queues = new Map<string, Promise<void>>()

  const sessionOf = (id: string) => store.get().sessions.find((s) => s.id === id)
  const taskIdOf = (session: ClaudeSession) => (session.owner.kind === 'task' ? session.owner.taskId : undefined)

  function patch(sessionId: string, fields: Partial<ClaudeSession>) {
    const current = sessionOf(sessionId) as unknown as Record<string, unknown> | undefined
    if (!current || Object.entries(fields).every(([key, value]) => current[key] === value)) return
    store.apply((draft) => {
      const session = draft.sessions.find((s) => s.id === sessionId)
      if (!session) return
      const record = session as unknown as Record<string, unknown>
      for (const [key, value] of Object.entries(fields)) {
        if (value === undefined) delete record[key]
        else record[key] = value
      }
      session.updatedAt = now()
    })
  }

  /** A session without a task has no card to move: it raises its own events, with its owner (Q-057 A). */
  function announce(session: ClaudeSession, kind: 'question' | 'finished') {
    const { owner } = session
    if (owner.kind === 'task') return
    if (owner.kind === 'project' && store.get().projects.find((p) => p.id === owner.projectId)?.closedAt !== undefined) return
    const at = now()
    publishEvent?.(kind === 'question' ? { kind, sessionId: session.id, owner, askedAt: at } : { kind, sessionId: session.id, owner, at })
  }

  /** Moves the session's task to the lane the change means, and tells Juan what that raises. */
  function moveTask(session: ClaudeSession, change: Change) {
    const taskId = taskIdOf(session)
    if (!taskId) return
    const task = store.get().tasks.find((t) => t.id === taskId)
    const transition = taskTransition(session, change.live, change.pending, change.result, task, change.at)
    if (transition) for (const event of writeTransitions(store, [transition], now())) publishEvent?.(event)
  }

  function setLive(session: ClaudeSession, entry: LiveEntry | undefined) {
    const taskId = taskIdOf(session)
    if (taskId) live.set(taskId, entry)
  }

  function working(session: ClaudeSession, startedAt: number, at: number, activity?: string) {
    const entry: LiveEntry = { state: 'working', startedAt, lastActivityAt: at, ...(activity ? { activity } : {}) }
    patch(session.id, { state: 'working', lastActivityAt: at, question: undefined, asking: undefined, error: undefined })
    setLive(session, entry)
    moveTask(session, { live: entry, at })
  }

  function waiting(session: ClaudeSession, line: string, startedAt: number, at: number) {
    const before = sessionOf(session.id)
    patch(session.id, { state: 'waiting', question: line, asking: 'permission', lastActivityAt: at })
    setLive(session, { state: 'waiting', startedAt, lastActivityAt: at, activity: WAITING_ACTIVITY })
    moveTask(session, { pending: { line, raised: true }, at })
    if (before?.state !== 'waiting' || before.question !== line) announce(session, 'question')
  }

  /** The turn ended with `text` (R-CL-23): a question waits for Juan, anything else is for review. */
  function turnEnded(session: ClaudeSession, text: string, at: number) {
    const asks = asksSomething(text, false)
    const before = sessionOf(session.id)
    const same = asks ? before?.state === 'waiting' && before.question === text : before?.state === 'idle' && before.finalText === text
    patch(session.id, asks ? { state: 'waiting', question: text, asking: 'question', finalText: undefined, lastActivityAt: at } : { state: 'idle', question: undefined, asking: undefined, finalText: text, lastActivityAt: at })
    setLive(session, undefined)
    moveTask(session, { result: { isError: false, interrupted: false, text }, at })
    if (!same) announce(session, asks ? 'question' : 'finished')
  }

  // ---- hooks ----

  /** The transcript's final text of the turn that `Stop` ended, once Claude has written it. */
  async function finalText(claudeSessionId: string, since: number | undefined): Promise<{ text: string; at: number } | undefined> {
    for (let attempt = 0; attempt <= STOP_RETRIES; attempt++) {
      if (attempt) await wait(STOP_RETRY_MS)
      try {
        const file = await findTranscript(claudeSessionId, homes())
        const info = file ? await readTranscriptTail(file) : undefined
        if (info?.endedTurn && (since === undefined || info.lastActivityAt >= since - CLOCK_SKEW_MS)) return { text: info.lastText ?? '', at: info.lastActivityAt }
      } catch (error) {
        log(`Command Center could not read the transcript of terminal session ${claudeSessionId.slice(0, 8)}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    return undefined
  }

  async function handle(sessionId: string, payload: HookPayload) {
    const session = sessionOf(sessionId)
    const watch = watched.get(sessionId)
    if (!session || !watch) return
    const at = now()
    if (payload.event === 'UserPromptSubmit') {
      watch.turnStartedAt = at
      working(session, at, at)
    } else if (payload.event === 'Notification' && payload.notificationType === 'permission_prompt') {
      const label = sanitise(payload.tool ?? '').trim().slice(0, LABEL_CAP)
      waiting(session, `Use ${label || 'a tool'}?`, watch.turnStartedAt ?? at, at)
    } else if (payload.event === 'Stop') {
      const done = await finalText(session.claudeSessionId, watch.turnStartedAt)
      const current = sessionOf(sessionId)
      if (!current || !watched.has(sessionId)) return
      if (done) turnEnded(current, done.text, done.at)
      else {
        // A turn Juan interrupted ends with no final message: the task stays where it is (T18.01 moves a stopped turn).
        patch(sessionId, { state: 'idle', question: undefined, asking: undefined })
        setLive(current, undefined)
      }
      watch.turnStartedAt = undefined
    }
  }

  function follow(payload: HookPayload) {
    const session = payload.appSession ? sessionOf(payload.appSession) : undefined
    if (!session || !watched.has(session.id) || session.claudeSessionId === payload.sessionId) return
    log(deps.terminals()?.follow(session.id, payload.sessionId) ? `Terminal session ${session.id.slice(0, 8)} follows another Claude conversation` : `Terminal session ${session.id.slice(0, 8)} could not follow another Claude conversation`)
  }

  function enqueue(sessionId: string, run: () => Promise<void>): Promise<void> {
    const next = (queues.get(sessionId) ?? Promise.resolve()).then(run).catch((error: unknown) => log(`Terminal status of session ${sessionId.slice(0, 8)}: ${error instanceof Error ? error.message : String(error)}`))
    queues.set(sessionId, next)
    return next.finally(() => {
      if (queues.get(sessionId) === next) queues.delete(sessionId)
    })
  }

  // ---- the transcript poll, when hooks are not installed ----

  async function poll(sessionId: string) {
    const watch = watched.get(sessionId)
    const session = sessionOf(sessionId)
    if (!watch || !session || hooksInstalled()) return
    const file = await findTranscript(session.claudeSessionId, homes())
    if (!file) return
    const info = await readTranscriptTail(file)
    // What the transcript held before this terminal opened is not this terminal's doing.
    if (info.lastActivityAt < watch.openedAt - CLOCK_SKEW_MS || info.lastActivityAt === watch.polledAt || !watched.has(sessionId)) return
    watch.polledAt = info.lastActivityAt
    if (info.endedTurn) turnEnded(session, info.lastText ?? '', info.lastActivityAt)
    else working(session, watch.turnStartedAt ?? info.lastActivityAt, info.lastActivityAt, info.activity)
  }

  return {
    hook(payload) {
      if (payload.event === 'SessionStart') {
        if (payload.source && FOLLOWED_SOURCES.includes(payload.source)) follow(payload)
        return Promise.resolve()
      }
      const session = store.get().sessions.find((s) => s.claudeSessionId === payload.sessionId && watched.has(s.id))
      return session ? enqueue(session.id, () => handle(session.id, payload)) : Promise.resolve()
    },

    started(sessionId) {
      const watch: Watched = { openedAt: now() }
      watched.set(sessionId, watch)
      watch.timer = setInterval(() => void enqueue(sessionId, () => poll(sessionId)), pollMs)
      watch.timer.unref()
    },

    ended(sessionId) {
      const watch = watched.get(sessionId)
      if (!watch) return
      clearInterval(watch.timer)
      watched.delete(sessionId)
      const session = sessionOf(sessionId)
      if (!session) return
      // The task keeps its status: only the session's own state says its terminal is gone.
      patch(sessionId, { state: 'stopped', question: undefined, asking: undefined })
      setLive(session, undefined)
    },

    stop() {
      for (const watch of watched.values()) clearInterval(watch.timer)
    },
  }
}
