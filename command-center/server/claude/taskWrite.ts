/**
 * The one way a Claude session changes its task (R-CL-20, R-CL-22, R-CL-26, Q-004, Q-039): the follower writes what a
 * transcript means, and the chat session manager writes what its session does (T15.06). A transition moves the task to
 * the top of its new lane with a history line, keeps the session's question and final text, and returns the events
 * that tell Juan (R-CL-24, R-CL-25).
 */
import type { SessionEvent } from '../../shared/live.ts'
import type { Status, Store as StoreData, Task } from '../../shared/model.ts'
import { topOf } from '../../shared/order.ts'
import { STATUS_LABEL } from '../../shared/status.ts'
import type { Store } from '../store/store.ts'
import type { DerivedStatus } from './status.ts'

/** A change found for one task; it is written only if the task is still as it was seen. */
export interface Transition {
  taskId: string
  /** The session the change was read from: the write applies only while the task still holds it. */
  cliSessionId?: string
  appSessionId?: string
  from: Status
  manualMoveAt?: number
  derived: DerivedStatus
  lastActivityAt: number
  /**
   * Whether this write raises its `question` or `finished` event. Left out, an event is raised when the lane changes or
   * when a new question or final message arrives in the same lane (a transcript has no other way to say "new").
   */
  asked?: boolean
  finished?: boolean
}

export const isArchived = (data: Readonly<StoreData>, task: Task) => task.projectId !== undefined && data.projects.find((p) => p.id === task.projectId)?.closedAt !== undefined

/** Writes the transitions that still apply in one change, and returns the events they raise. */
export function writeTransitions(store: Store, transitions: Transition[], at: number): SessionEvent[] {
  const events: SessionEvent[] = []
  store.apply((draft) => {
    for (const tr of transitions) {
      const task = draft.tasks.find((t) => t.id === tr.taskId)
      const session = task?.session
      // Juan moved it, stopped it or deleted it since the change was read: the next look decides again.
      if (!task || !session || session.cliSessionId !== tr.cliSessionId || session.appSessionId !== tr.appSessionId || session.stopped || session.failed || task.status !== tr.from || session.manualMoveAt !== tr.manualMoveAt) continue
      const { derived } = tr
      const moved = derived.status !== task.status
      const asked = tr.asked ?? (derived.status === 'waiting' && (moved || derived.question !== session.question))
      const finished = tr.finished ?? (derived.status === 'review' && (moved || derived.finalText !== session.finalText))
      if (moved) {
        task.order = topOf(draft.tasks.filter((t) => t.projectId === task.projectId && t.status === derived.status && t !== task).map((t) => t.order))
        task.status = derived.status
        task.history.push({ at, status: derived.status, text: `Moved to ${STATUS_LABEL[derived.status]} by Claude` })
        delete task.doneAt
      }
      task.updatedAt = at
      delete session.manualMoveAt
      delete session.repliedAt
      session.lastActivityAt = tr.lastActivityAt
      if (derived.status === 'waiting') {
        session.question = derived.question
        if (asked) session.askedAt = at
      } else {
        delete session.question
        delete session.askedAt
      }
      if (derived.status === 'review') session.finalText = derived.finalText
      else delete session.finalText
      // Archived projects are followed quietly (Q-039).
      if (isArchived(draft, task)) continue
      if (asked) events.push({ kind: 'question', taskId: task.id, askedAt: at })
      if (finished) events.push({ kind: 'finished', taskId: task.id, at })
    }
  })
  return events
}
