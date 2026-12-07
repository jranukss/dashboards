/**
 * Chat sessions from the page (T15.07): one call per session route, and `useSessionStream`, which follows one session's
 * `chat` events (no UI). The calls never reject: they answer `{ ok: true, … }` or `{ ok: false, status?, error }` with
 * the server's own words. See `server/routes/sessions.ts` for what each route does.
 */
import { useEffect, useReducer } from 'react'
import type { ChatItem, ChatMessage, ChatPrompt } from '../../shared/chat.ts'
import type { SessionFields } from '../../shared/commands.ts'
import type { SessionLive } from '../../shared/live.ts'
import type { ClaudeSession } from '../../shared/model.ts'
import { cache } from './cache.ts'

/** A refusal keeps the server's `reason` (a folder that is gone, a CLI that is missing) `code` (`taken`: Claude already has the message) and `sessionId` (the conversation a general task already has) when it sent one. */
export type SessionCall<T = object> = ({ ok: true } & T) | { ok: false; status?: number; error: string; reason?: string; code?: string; sessionId?: string }

async function call<T>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, payload?: object): Promise<SessionCall<T>> {
  let res: Response
  try {
    // A delete carries this tab's stream id, so the server finalizes it when the tab goes (T02.06).
    const conn = cache.connId()
    const headers: Record<string, string> = method === 'DELETE' ? (conn ? { 'x-cc-conn': conn } : {}) : { 'content-type': 'application/json' }
    const init = method === 'GET' ? undefined : { method, headers, ...(method !== 'DELETE' && { body: JSON.stringify(payload ?? {}) }) }
    res = init ? await fetch(path, init) : await fetch(path)
  } catch {
    return { ok: false, error: "Command Center's server isn't reachable." }
  }
  const body = await res.json().catch(() => undefined)
  if (res.ok) return { ok: true, ...body } as SessionCall<T>
  return {
    ok: false,
    status: res.status,
    error: String(body?.error ?? `The server answered ${res.status}.`),
    ...(typeof body?.reason === 'string' && { reason: body.reason }),
    ...(typeof body?.code === 'string' && { code: body.code }),
    ...(typeof body?.sessionId === 'string' && { sessionId: body.sessionId }),
  }
}

const route = (id: string, tail = '') => `/api/sessions/${encodeURIComponent(id)}${tail}`

export interface NewSession {
  owner: { kind: 'task'; taskId: string } | { kind: 'project'; projectId: string } | { kind: 'general' }
  title?: string
  prompt?: string
  permissionMode?: ClaudeSession['permissionMode']
  model?: string
  view?: ClaudeSession['view']
}

/** `POST /api/sessions`: makes the session, and sends `prompt` as its first message when given. */
export const createSession = (session: NewSession) => call<{ sessionId: string; session: ClaudeSession }>('POST', '/api/sessions', session)

/** `GET /api/projects/:id/running-sessions`: how many Claude sessions archiving or deleting the project stops now. */
export const fetchRunningSessions = (projectId: string) => call<{ count: number }>('GET', `/api/projects/${encodeURIComponent(projectId)}/running-sessions`)

export const sendMessage = (sessionId: string, text: string) => call('POST', route(sessionId, '/send'), { text })

/** `interrupted` is false when no turn was running. */
export const interruptSession = (sessionId: string) => call<{ interrupted: boolean }>('POST', route(sessionId, '/interrupt'))

export const closeSession = (sessionId: string) => call('POST', route(sessionId, '/close'))

/** What `POST /api/sessions/:id/view` answers: the view it moved to, or that a turn runs or a request waits and Juan must confirm (`queued` messages would pause). */
export type SwitchAnswer = { view: ClaudeSession['view']; session: ClaudeSession } | { needsConfirm: true; reason: 'working' | 'waiting'; queued: number }

/** Moves the session between the chat and the terminal; `force` is Juan's Stop and switch. */
export const switchView = (sessionId: string, to: ClaudeSession['view'], force = false) => call<SwitchAnswer>('POST', route(sessionId, '/view'), { to, ...(force && { force }) })

export type PromptReply = { allow: 'once' | 'always' } | { deny: string } | { answers: Record<string, string | string[]>; response?: string } | { plan: 'acceptEdits' | 'default' }

export const answerPrompt = (sessionId: string, promptId: string, reply: PromptReply) => call('POST', route(sessionId, `/prompts/${encodeURIComponent(promptId)}`), { reply })

/** Changes the title, the permission mode or the model (`null` for the default model). `expectTitle` is the title a rename started from: another window's rename meanwhile answers 409. A task session's rename renames its task. */
export const patchSession = (sessionId: string, change: Partial<Pick<SessionFields, 'title' | 'permissionMode'>> & { model?: string | null; expectTitle?: string }) => call<{ session: ClaudeSession }>('PATCH', route(sessionId), change)

/** `DELETE /api/sessions/:id`: stops the session if it runs and moves it to a pending delete; `pendingDeleteId` is what Undo (`session.undoDelete`) and finalize take. */
export const deleteSession = (sessionId: string) => call<{ pendingDeleteId: string }>('DELETE', route(sessionId))

/** `GET /api/sessions/:id/models`: what the open session's Claude Code offers; none while the session is closed. */
export const fetchModels = (sessionId: string) => call<{ models: { value: string; label: string; desc: string }[] }>('GET', route(sessionId, '/models'))

export interface HistoryAnswer {
  items: ChatItem[]
  earlier?: number
  gone?: true
  /** Newest page only: the start time (epoch ms, not a count) of the last turn that had ended in the open session when the transcript was read; 0 when none had. Stream items of turns up to it are in `items` already (T16.21). */
  endedTurns?: number
}

/** `before` is the `earlier` of the page after it; without it, the newest page. */
export const fetchHistory = (sessionId: string, before?: number) => call<HistoryAnswer>('GET', route(sessionId, before === undefined ? '/history' : `/history?before=${before}`))

export interface SessionNow {
  live: SessionLive
  prompts: ChatPrompt[]
  /** The queued and paused messages, oldest first. */
  items: ChatItem[]
  /** While a turn runs: when it started and what it has shown, in place of the transcript's lines of the same turn (T16.19). */
  turn?: { startedAt: number; items: ChatItem[] }
}

export const fetchSessionNow = (sessionId: string) => call<SessionNow>('GET', route(sessionId, '/live'))

export const sendPausedMessage = (sessionId: string, messageId: string) => call('POST', route(sessionId, `/messages/${encodeURIComponent(messageId)}/send`))
export const editMessage = (sessionId: string, messageId: string, text: string) => call('PATCH', route(sessionId, `/messages/${encodeURIComponent(messageId)}`), { text })
export const removeMessage = (sessionId: string, messageId: string) => call('DELETE', route(sessionId, `/messages/${encodeURIComponent(messageId)}`))
/** Starts or renews the hold on a queued message (every 30 s while the edit box is open); answers 409 "Claude already has this message." when Claude took it first. */
export const holdMessage = (sessionId: string, messageId: string) => call<{ until: number }>('POST', route(sessionId, `/messages/${encodeURIComponent(messageId)}/hold`))
/** Cancel: ends the hold. */
export const releaseHold = (sessionId: string, messageId: string) => call('DELETE', route(sessionId, `/messages/${encodeURIComponent(messageId)}/hold`))
export const resumeSession = (sessionId: string) => call('POST', route(sessionId, '/resume'))
export const removeAllPaused = (sessionId: string) => call<{ removed: number }>('DELETE', route(sessionId, '/paused'))

const isHeld = (item: ChatItem) => item.kind === 'you' && !!(item.queued || item.paused)

type Lift = Extract<ChatItem, { kind: 'pauseLifted' }>

export interface SessionStream {
  /** What the stream showed, in order of first appearance: a later item with the same id replaces its row, a removed one drops it. */
  items: readonly ChatItem[]
  live: SessionLive | undefined
  prompts: readonly ChatPrompt[]
  /** When the turn running at the first read of `GET /live` started: the transcript's lines from then on are the stream's (T16.19). */
  turnStartedAt: number | undefined
  /** The last time Juan's turn made paused messages queue again, until `takeLift` (the page announces it once). */
  lift: Lift | undefined
  takeLift(): void
}

interface State {
  items: readonly ChatItem[]
  live: SessionLive | undefined
  prompts: readonly ChatPrompt[]
  turnStartedAt: number | undefined
  lift: Lift | undefined
}

type Action = { type: 'reset' } | { type: 'chat'; message: ChatMessage } | { type: 'now'; now: SessionNow } | { type: 'take' }

const EMPTY: State = { items: [], live: undefined, prompts: [], turnStartedAt: undefined, lift: undefined }

function applyItems(rows: readonly ChatItem[], incoming: readonly ChatItem[]): { items: readonly ChatItem[]; lift: Lift | undefined } {
  const next = [...rows]
  let lift: Lift | undefined
  for (const item of incoming) {
    const at = next.findIndex((row) => row.id === item.id)
    if (item.kind === 'pauseLifted') lift = item
    else if (item.kind === 'removed') {
      if (at >= 0) next.splice(at, 1)
    } else if (at >= 0) {
      // A queued or paused message that Claude took joins the conversation where its turn starts, not where Juan typed it.
      const taken = item.kind === 'you' && isHeld(next[at]!) && !isHeld(item)
      if (taken) {
        next.splice(at, 1)
        next.push(item)
      } else next[at] = item
    } else next.push(item)
  }
  return { items: next, lift }
}

function reduce(state: State, action: Action): State {
  switch (action.type) {
    case 'reset':
      return EMPTY
    case 'take':
      return state.lift ? { ...state, lift: undefined } : state
    case 'chat': {
      const { items, lift } = action.message.items?.length ? applyItems(state.items, action.message.items) : { items: state.items, lift: undefined }
      return { items, live: action.message.live ?? state.live, prompts: action.message.prompts ?? state.prompts, turnStartedAt: state.turnStartedAt, lift: lift ?? state.lift }
    }
    case 'now': {
      // A queued or paused row the server no longer holds was sent or removed while the stream was away.
      const held = new Set(action.now.items.map((item) => item.id))
      const kept = state.items.filter((row) => row.kind !== 'you' || !(row.queued || row.paused) || held.has(row.id))
      // The turn that was running stays the stream's after it ends: the transcript's lines of it are not shown again.
      const items = applyItems(kept, [...action.now.items, ...(action.now.turn?.items ?? [])]).items
      return { ...state, items, live: action.now.live, prompts: action.now.prompts, turnStartedAt: state.turnStartedAt ?? action.now.turn?.startedAt }
    }
  }
}

const isChatMessage = (message: Record<string, unknown>): message is Record<string, unknown> & ChatMessage => typeof message.sessionId === 'string'

/**
 * Follows the `chat` events of one session. It reads `GET /live` when it starts and again whenever the event stream
 * comes back after being lost, so the queued and paused rows, the pending requests and the live state are right even
 * after items were missed; the earlier turns come from `fetchHistory`. A new `round` starts over with an empty stream (the chat came back from the terminal, T17.04).
 */
export function useSessionStream(sessionId: string | undefined, round = 0): SessionStream {
  const [state, dispatch] = useReducer(reduce, EMPTY)

  useEffect(() => {
    dispatch({ type: 'reset' })
    if (!sessionId) return
    let current = true
    const fill = async () => {
      const got = await fetchSessionNow(sessionId)
      if (current && got.ok) dispatch({ type: 'now', now: got })
    }
    const stopChat = cache.onChat((message) => {
      if (isChatMessage(message) && message.sessionId === sessionId) dispatch({ type: 'chat', message })
    })
    let before = cache.connection()
    const stopConnection = cache.subscribe(() => {
      const now = cache.connection()
      if (before === 'unreachable' && now === 'connected') void fill()
      before = now
    })
    void fill()
    return () => {
      current = false
      stopChat()
      stopConnection()
    }
  }, [sessionId, round])

  return { items: state.items, live: state.live, prompts: state.prompts, turnStartedAt: state.turnStartedAt, lift: state.lift, takeLift: () => dispatch({ type: 'take' }) }
}
