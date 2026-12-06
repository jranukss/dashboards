/**
 * Respond and Open in Claude (flows/answer-claude.md, R-CL-30 to R-CL-32, CR-001, CR-003, T18.01). A desktop conversation
 * is shown in the desktop app, whatever Settings says; a v1 background run that is still alive is opened as a copy there, or in a terminal when
 * Settings says so, and the server falls back to a terminal when the app does not answer; a v1 run that ended continues in chat.
 */
import { openSession, resumeRun } from '../../data/api.ts'
import type { Task } from '../../../shared/model.ts'
import { toast } from '../toasts/useToast.ts'

export const FELL_BACK_TOAST = "Opened in a terminal because Claude desktop didn't respond"

/** What the Open in Claude button of this task says (CR-003). */
export function openLabel(task: Task, openIn: 'desktop' | 'terminal'): string {
  if (task.session?.kind === 'desktop') return 'Open in Claude'
  return openIn === 'terminal' ? 'Open in a terminal' : 'Open a copy in Claude'
}

/** Opens the task's session where its kind and Settings say. A failure is a warning toast. */
export async function openInClaude(task: Task, openIn: 'desktop' | 'terminal'): Promise<boolean> {
  const target = task.session?.kind === 'desktop' ? 'conversation' : openIn === 'terminal' ? 'terminal' : 'copy'
  const result = await openSession(task.id, target)
  if (!result.ok) toast({ tone: 'warning', text: result.error })
  else if (result.fellBack) toast({ tone: 'info', text: FELL_BACK_TOAST })
  return result.ok
}

/** A v1 background conversation whose process is gone: it continues in chat, as an app session (T18.01). */
export const endedRun = (task: Task): boolean => task.session?.kind === 'background' && task.session.pid === undefined && !!task.session.cliSessionId

/** The session the app runs for this task, when it has one: Respond opens its page. */
export const appSessionOf = (task: Task): string | undefined => (task.session?.kind === 'app' ? task.session.appSessionId : undefined)

/**
 * What Respond does for a task: a session the app runs is answered on its page, a desktop conversation in the desktop app, a v1 background run in
 * the drawer, whose Respond continues it in chat.
 */
export function respondTo(task: Task, openIn: 'desktop' | 'terminal', openTask: (id: string, options: { atReply: true }) => void, openApp: (sessionId: string) => void): void {
  const app = appSessionOf(task)
  if (app) openApp(app)
  else if (task.session?.kind === 'desktop') void openInClaude(task, openIn)
  else openTask(task.id, { atReply: true })
}

/** Gives a v1 conversation whose run ended its app session. Resolves to the session's id, or to undefined after a warning toast saying why not. */
export async function resumeInChat(taskId: string): Promise<string | undefined> {
  const result = await resumeRun(taskId)
  if (result.ok) return result.sessionId
  toast({ tone: 'warning', text: result.error })
  return undefined
}
