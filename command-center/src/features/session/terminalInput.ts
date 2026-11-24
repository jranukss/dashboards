/** The helper refuses a frame of more than 64 KB of keystrokes (T17.05); a big paste is sent in pieces well under that (3 bytes a UTF-16 unit at most). */
const PIECE = 16_000

/** `text` in pieces of at most PIECE UTF-16 units, never splitting a surrogate pair. */
export function splitInput(text: string): string[] {
  const pieces: string[] = []
  for (let from = 0; from < text.length; ) {
    let to = Math.min(from + PIECE, text.length)
    const last = text.charCodeAt(to - 1)
    if (to < text.length && last >= 0xd800 && last <= 0xdbff) to -= 1
    pieces.push(text.slice(from, to))
    from = to
  }
  return pieces
}
