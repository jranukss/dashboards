/**
 * What an app session means for its task's status (v2 architecture §5.1, R-CL-20, R-CL-22, R-CL-23, R-CL-26, Q-004,
 * TQ-006 A). Pure, like `deriveStatus` for transcripts: the session manager hands in the facts and writes the answer
 * through `writeTransitions`, the same path the follower uses.
 */
import type { LiveEntry } from '../../../shared/live.ts'
import type { ClaudeSession, Task } from '../../../shared/model.ts'
import { asksSomething } from '../status.ts'
import type { DerivedStatus } from '../status.ts'
import type { Transition } from '../taskWrite.ts'

/** How a turn ended, as the normaliser read its result (or the process dying: an error with no text). */
export interface TurnEnd {
  isError: boolean
  interrupted: boolean
  text: string
  error?: string
}

/** The oldest request waiting for Juan: its question line, and whether it arrived with this change. */
export interface PendingRequest {
  line: string
  raised: boolean
}

const DEFAULT_ERROR = 'Claude stopped with an error.'

/** The Waiting line of a failed turn or a dead process (TQ-006 A). */
export function errorQuestion(reason: string | undefined): string {
  const why = (reason ?? '').trim().replace(/\.+$/, '')
  return !why || `${why}.` === DEFAULT_ERROR ? `${DEFAULT_ERROR} Respond to continue.` : `Claude stopped with an error: ${why}. Respond to continue.`
}

function derive(live: LiveEntry | undefined, pending: PendingRequest | undefined, result: TurnEnd | undefined): DerivedStatus | undefined {
  if (pending) return { status: 'waiting', question: pending.line }
  if (live?.state === 'working') return { status: 'progress', ...(live.activity ? { activity: live.activity } : {}) }
  // A stopped turn is Stop's to move (T18.01), not ours.
  if (!result || result.interrupted) return undefined
  if (result.isError) return { status: 'waiting', question: errorQuestion(result.error) }
  const text = result.text.trim()
  return asksSomething(text, false) ? { status: 'waiting', question: text } : { status: 'review', finalText: text }
}

/**
 * The change `session` makes to `task` now, or null when there is none: the task is not this session's, nothing
 * says what the status should be, Juan's move still sticks (it ends with activity after it, which `now` is), or the
 * task already shows it.
 */
export function taskTransition(session: ClaudeSession, live: LiveEntry | undefined, pending: PendingRequest | undefined, lastResult: TurnEnd | undefined, task: Task | undefined, now: number): Transition | null {
  const linked = task?.session
  if (!task || !linked || linked.kind !== 'app' || linked.appSessionId !== session.id || session.owner.kind !== 'task' || session.owner.taskId !== task.id) return null
  if (linked.stopped || linked.failed) return null
  const derived = derive(live, pending, lastResult)
  if (!derived) return null
  // Juan's move sticks until Claude shows activity after it; a Done task never moves without activity (Q-004, R-CL-26).
  const stickyUntil = linked.manualMoveAt ?? (task.status === 'done' ? task.doneAt : undefined)
  if (stickyUntil !== undefined && now <= stickyUntil) return null
  const moved = derived.status !== task.status
  const changes = moved || linked.manualMoveAt !== undefined || (derived.status === 'waiting' && derived.question !== linked.question) || (derived.status === 'review' && derived.finalText !== linked.finalText)
  if (!changes) return null
  return {
    taskId: task.id,
    appSessionId: session.id,
    cliSessionId: linked.cliSessionId,
    from: task.status,
    manualMoveAt: linked.manualMoveAt,
    derived,
    lastActivityAt: now,
    // One question per request: answering one of two pending requests changes the line but is not a new ask.
    ...(pending ? { asked: moved || pending.raised } : {}),
  }
}
