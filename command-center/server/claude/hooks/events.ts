/**
 * What Command Center knows of Claude Code's hook events (R-CL-27, ADR-009): the six fields the script
 * sends, the sessions it has seen, the latest event of each for the status rules, the first event of a
 * session as its start for linking, and the last 200 events as a record without any payload text
 * (R-OS-51). It holds nothing on disk; the follower and the endpoint share one feed.
 */
import type { HookStart } from '../linker.ts'
import type { HookEvent } from '../status.ts'

export const MAX_EVENTS = 200
/** Sessions remembered, oldest first out: one for every Claude session on the machine since the server started. */
const MAX_SESSIONS = 500
/** The longest event name or notification type kept; real ones are under 30 characters. */
const MAX_NAME = 64
const MAX_TOOL = 80
const MAX_APP_SESSION = 128

/** The fields the hook script picks from Claude's payload, and the only ones the endpoint reads. */
export interface HookPayload {
  event: string
  sessionId: string
  cwd?: string
  transcriptPath?: string
  notificationType?: string
  source?: string
  /** The tool a permission prompt names, picked by the script from the message (the message itself is never sent). */
  tool?: string
  /** `CC_APP_SESSION`: the app session whose terminal Claude runs in (T17.03). */
  appSession?: string
}

/** One entry of the in-memory record: names and times only, never conversation text. */
export interface StoredEvent {
  event: string
  /** The first 8 characters of the session id. */
  session: string
  at: number
}

export interface HookFeed {
  /** The time the feed began, for telling a session that ran before it from one that stayed silent. */
  since: number
  /** Keeps one event. `first` is true when the session was never seen. */
  take(payload: HookPayload, at: number): { first: boolean }
  /** The events that began a session with a known folder, newest last. */
  starts(): readonly HookStart[]
  /** The event that decides the session's status, or undefined when none came. */
  latest(sessionId: string): HookEvent | undefined
  recent(): readonly StoredEvent[]
}

const isText = (v: unknown): v is string => typeof v === 'string'
const optional = (v: unknown) => (isText(v) ? v : undefined)

/** The six picked fields of a request body, or undefined when `hook_event_name` or `session_id` is not text. Every other key is ignored. */
export function readHookPayload(body: unknown): HookPayload | undefined {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return undefined
  const b = body as Record<string, unknown>
  if (!isText(b.hook_event_name) || !isText(b.session_id) || !b.hook_event_name || !b.session_id) return undefined
  const notificationType = optional(b.notification_type)?.slice(0, MAX_NAME)
  const [cwd, transcriptPath, source] = [optional(b.cwd), optional(b.transcript_path), optional(b.source)]
  const tool = optional(b.tool)?.slice(0, MAX_TOOL)
  const appSession = optional(b.cc_app_session)?.slice(0, MAX_APP_SESSION)
  return {
    event: b.hook_event_name.slice(0, MAX_NAME),
    sessionId: b.session_id,
    ...(cwd !== undefined && { cwd }),
    ...(transcriptPath !== undefined && { transcriptPath }),
    ...(notificationType !== undefined && { notificationType }),
    ...(source !== undefined && { source }),
    ...(tool && { tool }),
    ...(appSession && { appSession }),
  }
}

/** The short form of a session id that is safe to log. */
export const shortId = (sessionId: string) => sessionId.slice(0, 8)

export function createHookFeed(since: number = Date.now()): HookFeed {
  const sessions = new Map<string, HookEvent>()
  const starts: HookStart[] = []
  const recent: StoredEvent[] = []
  return {
    since,
    take({ event, sessionId, cwd, notificationType }, at) {
      const first = !sessions.has(sessionId)
      const known = sessions.get(sessionId)
      // A Notification that is not a permission prompt says nothing about the status, so it never replaces a prompt that is still open.
      const keep = event === 'Notification' && notificationType !== 'permission_prompt' && known
      if (!keep) sessions.set(sessionId, { event, at, ...(notificationType && { notificationType }) })
      if (first) {
        if (sessions.size > MAX_SESSIONS) sessions.delete(sessions.keys().next().value!)
        if (cwd) starts.push({ sessionId, cwd, at })
        if (starts.length > MAX_EVENTS) starts.shift()
      }
      recent.push({ event, session: shortId(sessionId), at })
      if (recent.length > MAX_EVENTS) recent.shift()
      return { first }
    },
    starts: () => starts,
    latest: (sessionId) => sessions.get(sessionId),
    recent: () => recent,
  }
}
