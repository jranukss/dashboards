/** What Claude is given for a task, on the server and in the More options dialog that shows it for editing (R-CL-2, R-OS-24). */
import type { Task } from './model.ts'

/** The most characters of a prompt the Claude desktop link carries: the app takes about 14,000 (R-OS-24). */
export const PROMPT_LIMIT = 14_000

/** The title, a blank line and the details (R-CL-2); the title alone when there are none. */
export const taskPrompt = (task: Pick<Task, 'title' | 'details'>): string => (task.details.trim() ? `${task.title}\n\n${task.details.trim()}` : task.title)
