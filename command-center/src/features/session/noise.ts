/**
 * The noise rule (product/v2/sessions.md rule 19): no toast and no OS notification for a session Juan is looking at, meaning its page is the
 * current route in the window that has focus. The session's status still changes; only the interruption is left out.
 */
export function lookingAtSession(sessionId: string | undefined, pathname: string, hasFocus: boolean): boolean {
  return hasFocus && sessionId !== undefined && pathname === `/sessions/${encodeURIComponent(sessionId)}`
}

/** `lookingAtSession` for the page in front of Juan right now. */
export const lookingAtNow = (sessionId: string | undefined): boolean => lookingAtSession(sessionId, window.location.pathname, document.hasFocus())
