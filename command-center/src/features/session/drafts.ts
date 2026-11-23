/** What Juan typed in a session's message box and has not sent, kept for the app run (not localStorage) so closing and reopening the page keeps it. */
const drafts = new Map<string, string>()

export const readDraft = (sessionId: string): string => drafts.get(sessionId) ?? ''

export function writeDraft(sessionId: string, text: string) {
  if (text) drafts.set(sessionId, text)
  else drafts.delete(sessionId)
}

/** Forgets every draft. For tests. */
export const resetDrafts = () => drafts.clear()
