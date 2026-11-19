# TerminalPane

The frame around the real `claude` terminal (xterm.js): a bar, the screen, a status line and a hint.

**Level:** Organism

**Use:** The Terminal view of a session. The app mounts xterm into `children`.

**Colours (tokens):** `term-bg`, `term-fg`, `term-cursor`, `term-selection` with `term-selection-fg`, and the 16 ANSI colours `term-black` … `term-bright-white`, defined for light and dark. Every ANSI colour reads at 4.5:1 or better on `term-bg` in both themes. xterm option map: `background` = term-bg, `foreground` = term-fg, `cursor` = term-cursor, `cursorAccent` = term-bg, `selectionBackground` = term-selection, `selectionForeground` = term-selection-fg, `black` … `brightWhite` = the matching tokens. Also set `minimumContrastRatio: 4.5` so colours Claude Code picks for itself stay readable. The terminal follows the app theme.

**Type:** Geist Mono (`--font-mono`) 13px, `lineHeight: 1.2` (box-drawing characters must meet). Load the font before `term.open()` (`document.fonts.load('13px "Geist Mono"')`) or the cell size is measured on the fallback font. Use the canvas or WebGL renderer, not the DOM renderer, so fallback glyphs stay on the cell grid.

**Leaving the terminal (WCAG 2.1.2):** Claude Code needs Tab, Shift+Tab, Escape and many Ctrl keys, so they all go to it. **Ctrl Shift M** moves focus out, to the Chat | Terminal switch in the header. The key is written in the bar ("Ctrl Shift M moves focus out of the terminal", C-TERM-1) and in the screen's accessible name, so it is advised before focus can be trapped. The app intercepts it in xterm's custom key handler (it must not reach Claude). Pending DQ-011.

**Copy and paste:** select with the mouse or Shift+arrows, then Ctrl Shift C; paste with Ctrl Shift V (Cmd C and Cmd V on a Mac, through the Edit menu). The **Copy selection** button is disabled until text is selected. The hint line says so.

**States (`state`):**
- `connecting`: "Starting Claude…" with a spinner.
- `live`.
- `exited`: "Claude Code exited. Start again continues this conversation." (C-TERM-2) with **Start again**.
- `reconnecting`: "Reconnecting to Claude…" (C-TERM-3). The screen keeps its output and takes no input.
- `failed`: the reason and **Try again**.
- Both themes; narrow (the bar wraps; the screen keeps at least 240px).

**You provide:** `state`, `children`, `leaveKey`, `exitCode`, `reason`, `onRestart`, `onRetry`, `onCopy`, `copyDisabled`, `pasteHint`, `label`.

**Accessibility:** A `section` named "Claude terminal"; the screen is a `group` named "Terminal input and output. Press Ctrl plus Shift plus M to leave." Status lines are `role="status"` (`alert` for failed). xterm's `screenReaderMode` is expensive and off by default; **the Chat view of the same session is the accessible equivalent** for screen reader users (same session, same history, same cards), and the header switch is the first thing after the title. Focus ring: the frame takes the standard 2px ring when the screen has focus.
