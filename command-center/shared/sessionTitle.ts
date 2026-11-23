/** The most characters of a session's title that come from Juan's first message, before the "…". */
export const SESSION_TITLE_CHARS = 60

/**
 * The title a project session or general conversation takes from its first message (product/v2/sessions.md rule 29): the first
 * line with text, up to 60 characters, cut at a word with "…". Undefined when the message has no text.
 */
export function sessionTitle(message: string): string | undefined {
  const line = message
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .find(Boolean)
  if (!line) return undefined
  if (line.length <= SESSION_TITLE_CHARS) return line
  const room = line.slice(0, SESSION_TITLE_CHARS + 1)
  const at = room.lastIndexOf(' ')
  return `${at > 0 ? room.slice(0, at) : line.slice(0, SESSION_TITLE_CHARS)}…`
}
