/** The words around the terminal's keys, by platform (C-TERM-1, C-TERM-5; T17.02). */

export interface TerminalWords {
  /** The two combinations the bar shows, joined by ' or '. */
  leaveKey: string
  /** The screen's accessible description. The words are spelled out and never change with the layout. */
  keysDescription: string
  /** The line under the screen. */
  pasteHint: string
}

/** The bracket labels the keyboard layout prints on `BracketRight` and `BracketLeft`; `]` and `[` until the layout is known. */
export interface Brackets {
  right: string
  left: string
}

export const DEFAULT_BRACKETS: Brackets = { right: ']', left: '[' }

export function terminalWords(platform: string, { right, left }: Brackets = DEFAULT_BRACKETS): TerminalWords {
  if (platform === 'darwin') {
    return {
      leaveKey: `Cmd+${right} or Cmd+${left}`,
      keysDescription: 'Press Command plus right bracket or Command plus left bracket to leave.',
      pasteHint: 'Copy: Cmd C · Paste: Cmd V',
    }
  }
  return {
    leaveKey: `Ctrl+${right} or Ctrl+${left}`,
    keysDescription: 'Press Control plus right bracket or Control plus left bracket to leave.',
    pasteHint: 'Copy: select text, then Ctrl Shift C · Paste: Ctrl Shift V',
  }
}

interface LayoutNavigator {
  keyboard?: { getLayoutMap?: () => Promise<{ get(code: string): string | undefined }> }
}

/** One printable character from the layout for `code`, or the fallback. */
const label = (map: { get(code: string): string | undefined }, code: string, fallback: string) => {
  const key = map.get(code)
  return key && [...key].length === 1 && key.trim() ? key : fallback
}

/** The brackets as this keyboard layout labels them; the defaults when the browser cannot tell (no `navigator.keyboard`, or it refuses). */
export async function layoutBrackets(nav: LayoutNavigator = navigator as LayoutNavigator): Promise<Brackets> {
  try {
    const map = await nav.keyboard?.getLayoutMap?.()
    return map ? { right: label(map, 'BracketRight', DEFAULT_BRACKETS.right), left: label(map, 'BracketLeft', DEFAULT_BRACKETS.left) } : DEFAULT_BRACKETS
  } catch {
    return DEFAULT_BRACKETS
  }
}
