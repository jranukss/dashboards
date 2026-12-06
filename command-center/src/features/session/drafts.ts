/** What Juan typed in a session's message box and has not sent, kept for the app run (not localStorage) so closing and reopening the page keeps it. */
const drafts = new Map<string, string>()

export const readDraft = (sessionId: string): string => drafts.get(sessionId) ?? ''

export function writeDraft(sessionId: string, text: string) {
  if (text) drafts.set(sessionId, text)
  else drafts.delete(sessionId)
}

/** The paused or queued message Juan has open for editing in a session, with the text he typed and has not saved: one per session, kept like a draft (T16.17). */
const edits = new Map<string, { id: string; text: string }>()

export const readEdit = (sessionId: string) => edits.get(sessionId)

export function writeEdit(sessionId: string, edit: { id: string; text: string } | undefined) {
  if (edit) edits.set(sessionId, edit)
  else edits.delete(sessionId)
}

/** Forgets every draft and open edit. For tests. */
export const resetDrafts = () => {
  drafts.clear()
  edits.clear()
}
