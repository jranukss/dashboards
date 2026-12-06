const CURSOR_FORWARD = `${String.fromCharCode(27)}[1C`

/**
 * Whether terminal output shows the stub `claude`'s prompt (`> `). ConPTY draws the trailing space as a cursor-forward
 * sequence (`>` then ESC `[1C`) whenever its renderer has batched the line, which it does under load: a test that waits
 * for the literal `> ` then waits for ever.
 */
export const hasPrompt = (text: string): boolean => text.includes('> ') || text.includes(`>${CURSOR_FORWARD}`)
