import type { Task } from './model.ts'

/**
 * The background runs whose process is alive according to the records (T07.09): a recorded pid, not stopped. The server stops
 * exactly these when a project is archived or deleted and the dialogs count exactly these, so a dialog never promises more or
 * fewer stops than happen. A pid that is gone is cleared when the server starts, so it is never in this list.
 */
export const liveRuns = (tasks: readonly Task[]): Task[] => tasks.filter((t) => t.session?.kind === 'background' && t.session.pid !== undefined && !t.session.stopped)

/**
 * A run that failed before Claude did anything leaves its task Pending with a session that is no conversation: Start in Claude begins
 * again (T07.07). Every place that asks whether a task has a conversation asks through `hasSession`.
 */
export const failedStart = (task: Task): boolean => task.session?.failed !== undefined && task.status === 'pending'

/** The task has a Claude session that can be followed, opened or answered. */
export const hasSession = (task: Task): boolean => task.session !== undefined && !failedStart(task)

/** Whether the live banner shows for this task: Claude is working on it, in the desktop app or in a background process Stop can end. */
export function isWorking(task: Task, readOnly: boolean): boolean {
  const { session } = task
  if (!session || readOnly || session.stopped || session.failed || session.launch || task.status !== 'progress') return false
  return session.kind === 'desktop' || session.pid !== undefined
}
