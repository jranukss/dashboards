/**
 * Archiving or deleting an owner stops the Claude sessions it owns (T15.08, product/v2/sessions.md rules 21 to 24): the ones
 * working or waiting are interrupted and closed, their requests cancelled, and the task they drive goes to Waiting for you
 * marked stopped, as v1 did for background runs (Q-008, Q-038). Idle sessions are left alone, and Claude's own conversation
 * files are never touched: a stopped session resumes on Juan's next message (R-DATA-2).
 */
import { topOf } from '../../../shared/order.ts'
import type { ClaudeSession, PendingDelete, Store as StoreData, Task } from '../../../shared/model.ts'
import { isRunning, runningSessions } from '../../../shared/sessions.ts'
import type { ProjectHooks } from '../../store/commands/index.ts'
import type { Store } from '../../store/store.ts'
import { STOPPED_TEXT } from '../runs.ts'
import type { StoppedBy } from '../runs.ts'
import type { ChatManager } from '../sdk/manager.ts'

export interface OwnerStopDeps {
  store: Store
  manager: Promise<ChatManager>
  log: (message: string) => void
}

export interface OwnerStop {
  /** After the project was archived or deleted. Resolves with the reason of each session that could not be stopped. */
  forProject(projectId: string, by: 'archive' | 'delete'): Promise<string[]>
  /** After the task was deleted: its session is in the pending delete. */
  forTask(taskId: string): Promise<string[]>
}

const pendingOf = (data: Readonly<StoreData>, kind: PendingDelete['kind'], recordId: string) => data.pendingDeletes.find((d) => d.kind === kind && d.recordId === recordId)

/** Every list a task can be in: the board's, a pending project delete's, a pending task delete's. */
const tasksHeld = (draft: StoreData): Task[] => [...draft.tasks, ...draft.pendingDeletes.flatMap((d) => [...(d.tasks ?? []), ...(d.record ? [d.record] : [])])]
const sessionsHeld = (draft: StoreData): ClaudeSession[] => [...draft.sessions, ...draft.pendingDeletes.flatMap((d) => d.sessions ?? [])]

/** The task of a stopped session goes to Waiting for you, at the top of the lane, with the reason in its history and on its session (T18.01). */
export function markTaskStopped(draft: StoreData, task: Task, by: StoppedBy, at: number) {
  if (!task.session) return
  if (task.status !== 'waiting') {
    if (draft.tasks.includes(task)) task.order = topOf(draft.tasks.filter((t) => t.projectId === task.projectId && t.status === 'waiting' && t !== task).map((t) => t.order))
    task.status = 'waiting'
  }
  task.history.push({ at, status: 'waiting', text: STOPPED_TEXT[by] })
  delete task.doneAt
  delete task.session.manualMoveAt
  delete task.session.question
  delete task.session.askedAt
  task.session.stopped = { by, at }
  task.updatedAt = at
}

/** The sessions are stopped and recorded where they are held: the board, or a pending delete that Undo restores them from. Each session says why (`stopped`), and its task goes to Waiting for you with the reason. */
export function markStopped(store: Store, stopped: readonly string[], by: StoppedBy) {
  const at = Date.now()
  store.apply((draft) => {
    for (const id of stopped) {
      const session = sessionsHeld(draft).find((s) => s.id === id)
      if (session) {
        // The pending request's line is kept, so the receipt for it can be drawn after the question is gone (C-PERM-13).
        const request = session.state === 'waiting' ? session.question : undefined
        session.state = 'stopped'
        delete session.question
        delete session.asking
        // A deleted task's session is stopped as the task is deleted ('you' on the task's own record).
        session.stopped = { by: by === 'you' ? 'delete' : by, at, ...(request ? { request } : {}) }
        session.updatedAt = at
      }
      const task = tasksHeld(draft).find((t) => t.session?.kind === 'app' && t.session.appSessionId === id)
      if (task) markTaskStopped(draft, task, by, at)
    }
  })
}

export function createOwnerStop({ store, manager, log }: OwnerStopDeps): OwnerStop {
  async function stop(targets: readonly ClaudeSession[], by: StoppedBy): Promise<string[]> {
    const chat = await manager
    const failures: string[] = []
    const stopped: string[] = []
    await Promise.all(
      targets.map(async (session) => {
        try {
          await chat.close(session.id, by === 'archive' ? { reason: 'archive' } : undefined)
          stopped.push(session.id)
        } catch (error) {
          const reason = error instanceof Error && error.message ? error.message : 'unknown error'
          log(`Could not stop session ${session.id}: ${reason}`)
          failures.push(reason)
        }
      }),
    )
    markStopped(store, stopped, by)
    return failures
  }

  return {
    forProject(projectId, by) {
      const data = store.get()
      if (by === 'archive') return stop(runningSessions(data.sessions, data.tasks, projectId), by)
      return stop((pendingOf(data, 'project', projectId)?.sessions ?? []).filter(isRunning), by)
    },
    forTask(taskId) {
      return stop((pendingOf(store.get(), 'task', taskId)?.sessions ?? []).filter(isRunning), 'you')
    },
  }
}

/** The hooks that stop the owners' app sessions, next to the ones `base` runs for v1's background runs. */
export function withSessions(base: ProjectHooks, owner: OwnerStop): ProjectHooks {
  const both = async (...stops: (Promise<string[]> | void)[]) => (await Promise.all(stops)).flatMap((failures) => failures ?? [])
  return {
    onArchive: (projectId) => both(base.onArchive(projectId), owner.forProject(projectId, 'archive')),
    onDelete: (projectId) => both(base.onDelete(projectId), owner.forProject(projectId, 'delete')),
    onDeleteTask: (taskId) => both(base.onDeleteTask?.(taskId), owner.forTask(taskId)),
  }
}
