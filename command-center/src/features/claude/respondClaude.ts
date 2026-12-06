/**
 * Respond (flows/answer-claude.md, R-CL-30, T18.01, T18.03): a session the app runs is answered on its page; a v1 background run in the drawer,
 * whose Respond continues it in chat once its process is gone.
 */
import { resumeRun } from '../../data/api.ts'
import type { Task } from '../../../shared/model.ts'
import { toast } from '../toasts/useToast.ts'

/** A v1 background conversation whose process is gone: it continues in chat, as an app session (T18.01). */
export const endedRun = (task: Task): boolean => task.session?.kind === 'background' && task.session.pid === undefined && !!task.session.cliSessionId

/** The session the app runs for this task, when it has one: Respond opens its page. */
export const appSessionOf = (task: Task): string | undefined => (task.session?.kind === 'app' ? task.session.appSessionId : undefined)

/** What Respond does for a task: a session the app runs is answered on its page, a v1 background run in the drawer. */
export function respondTo(task: Task, openTask: (id: string, options: { atReply: true }) => void, openApp: (sessionId: string) => void): void {
  const app = appSessionOf(task)
  if (app) openApp(app)
  else openTask(task.id, { atReply: true })
}

/** Gives a v1 conversation whose run ended its app session. Resolves to the session's id, or to undefined after a warning toast saying why not. */
export async function resumeInChat(taskId: string): Promise<string | undefined> {
  const result = await resumeRun(taskId)
  if (result.ok) return result.sessionId
  toast({ tone: 'warning', text: result.error })
  return undefined
}
