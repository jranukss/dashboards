/** The xterm theme from the `--term-*` tokens (handoff/v2/design-spec.md, "xterm theme map"; T17.02). It is read again on every theme change. */

export interface TerminalTheme {
  background: string
  foreground: string
  cursor: string
  cursorAccent: string
  selectionBackground: string
  selectionForeground: string
  black: string
  red: string
  green: string
  yellow: string
  blue: string
  magenta: string
  cyan: string
  white: string
  brightBlack: string
  brightRed: string
  brightGreen: string
  brightYellow: string
  brightBlue: string
  brightMagenta: string
  brightCyan: string
  brightWhite: string
}

const COLOURS = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'] as const

/** The theme `element` resolves its tokens to. */
export function readTheme(element: Element): TerminalTheme {
  const style = getComputedStyle(element)
  const token = (name: string) => style.getPropertyValue(`--term-${name}`).trim()
  const ansi = Object.fromEntries([
    ...COLOURS.map((name) => [name, token(name)]),
    ...COLOURS.map((name) => [`bright${name[0]!.toUpperCase()}${name.slice(1)}`, token(`bright-${name}`)]),
  ])
  return {
    background: token('bg'),
    foreground: token('fg'),
    cursor: token('cursor'),
    cursorAccent: token('bg'),
    selectionBackground: token('selection'),
    selectionForeground: token('selection-fg'),
    ...ansi,
  } as TerminalTheme
}

/** Calls `onChange` whenever `data-theme` on <html> changes, which is how both the Settings choice and the system colour scheme switch the page. Returns how to stop. */
export function watchTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  return () => observer.disconnect()
}
