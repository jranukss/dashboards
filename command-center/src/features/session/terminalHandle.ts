/** What the terminal view needs of xterm.js (T17.02), kept apart from `xtermHost.ts` so the view does not load xterm until it opens one. */
import type { TerminalTheme } from './terminalTheme.ts'

export const FONT_SIZE = 13

export interface TerminalHandle {
  readonly cols: number
  readonly rows: number
  /** Mounts the terminal in `host`. Call it once the font is loaded: xterm measures a cell when it opens. */
  open(host: HTMLElement): void
  write(data: string): void
  /** Clears the screen and the scrollback, for output that is about to be replayed. */
  reset(): void
  focus(): void
  /** Resizes to the host (the resize listener hears it). */
  fit(): void
  setTheme(theme: TerminalTheme): void
  /** The selected text; empty when nothing is selected. */
  selection(): string
  /** `handler` answers whether the terminal may encode the key; false keeps it from Claude Code. */
  onKey(handler: (event: KeyboardEvent) => boolean): void
  onInput(listener: (data: string) => void): void
  onResize(listener: (size: { cols: number; rows: number }) => void): void
  onSelection(listener: () => void): void
  dispose(): void
}

/** Makes a terminal wearing `theme`. */
export type CreateTerminal = (theme: TerminalTheme) => Promise<TerminalHandle>
