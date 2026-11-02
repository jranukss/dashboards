/** Details typed but not saved yet are kept per task, so a reload or Back does not lose them (task-drawer.md). */
const key = (taskId: string) => `cc:draft:${taskId}`

// Storage can be off or full (private windows, quota): a draft is a convenience, so every call is allowed to fail quietly.
export function readDraft(taskId: string): string | undefined {
  try {
    return window.localStorage.getItem(key(taskId)) ?? undefined
  } catch {
    return undefined
  }
}

export function writeDraft(taskId: string, text: string) {
  try {
    window.localStorage.setItem(key(taskId), text)
  } catch {
    // Not kept; the text is still in the field.
  }
}

export function clearDraft(taskId: string) {
  try {
    window.localStorage.removeItem(key(taskId))
  } catch {
    // Nothing to clear.
  }
}
