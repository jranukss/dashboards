import type { Task } from './model.ts'

/**
 * The background runs whose process is alive according to the records (T07.09): a recorded pid, not stopped. The server stops
 * exactly these when a project is archived or deleted and the dialogs count exactly these, so a dialog never promises more or
 * fewer stops than happen. A pid that is gone is cleared when the server starts, so it is never in this list.
 */
export const liveRuns = (tasks: readonly Task[]): Task[] => tasks.filter((t) => t.session?.kind === 'background' && t.session.pid !== undefined && !t.session.stopped)
