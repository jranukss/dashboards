/**
 * Live session details: what Claude is doing right now. Never stored (architecture §3); the server
 * keeps them in a `LiveMap` and sends them as `live` messages on the event stream.
 */

export type LiveState = 'working' | 'waiting' | 'finished'

export interface LiveEntry {
  state: LiveState
  /** What Claude is doing now, e.g. "Editing calc.py". */
  activity?: string
  /** When the session started, epoch ms. */
  startedAt: number
  /** When its transcript last changed, epoch ms. */
  lastActivityAt: number
  /** Set while Claude writes a reply to a general task (Q-022). */
  replying?: true
  /** The task's project is archived: followed, but nothing is announced (Q-039). */
  quiet?: true
}

/**
 * One `live` message: the task's entry, or `state: 'none'` when it is no longer followed. `snapshot` marks the
 * messages a tab gets when it connects: what is already going on, which must not pulse (Q-051).
 */
export type LiveMessage = ({ taskId: string; snapshot?: true } & LiveEntry) | { taskId: string; state: 'none' }

/** What a chat session is doing now (`chat` events, `GET /api/sessions/:id/live`): a task's entry shape, or `none` when no turn runs. */
export type SessionLive = LiveEntry | { state: 'none' }

/** Who a session without a task belongs to. */
export type SessionOwner = { kind: 'project'; projectId: string } | { kind: 'general' }

/**
 * An `event` message worth a toast or a notification: raised once per question and once per finish (R-CL-24, R-CL-25).
 * A session that runs a task names the task; a project or general session names itself and its owner (Q-057 A, assumed).
 */
export type SessionEvent =
  | { kind: 'question'; taskId: string; askedAt: number }
  | { kind: 'finished'; taskId: string; at: number }
  | { kind: 'question'; taskId?: undefined; sessionId: string; owner: SessionOwner; askedAt: number }
  | { kind: 'finished'; taskId?: undefined; sessionId: string; owner: SessionOwner; at: number }

/** The `replied` message: Claude's reply in a general task's conversation was saved (R-CL-41). */
export interface Replied {
  taskId: string
  at: number
}
