/** What a free-standing general conversation shows on the session pages (T16.12), and a general task's conversation in the drawer (T18.02). */
import type { ClaudeSession } from '../../../shared/model.ts'

/** C-SES-10: the fixed tag that replaces the permission pill. */
export const READ_ONLY = { label: 'Read-only', description: "Claude can read files and search the web. It can't change anything." }

/** C-SES-12: the owner crumb of a general conversation. */
export const GENERAL_CRUMB = 'General conversations'

/** The ids of the tasks whose conversation is a read-only chat session: a general task's, which stays with it when it moves into a project (TQ-004). */
export const conversationTaskIds = (sessions: readonly ClaudeSession[]): ReadonlySet<string> =>
  new Set(sessions.flatMap((s) => (s.readOnly && s.owner.kind === 'task' ? [s.owner.taskId] : [])))

/** C-SES-18: the line on the drawer's row for a general task's conversation. */
export const CONVERSATION_LINE = "Claude can read files and search the web. It can't change anything."

/** C-CHAT-18 for a saved v1 conversation: its messages show read-only and a new message starts a fresh one. */
export const TRANSCRIPT_GONE = "Can't continue this conversation: its transcript is gone."

/** The title and details as the first message Juan can edit before sending. */
export const firstMessage = (task: { title: string; details: string }) => (task.details.trim() ? `${task.title}\n\n${task.details.trim()}` : task.title)

export const GENERAL_NO_FOLDER = "Open folder isn't available for general conversations yet."
