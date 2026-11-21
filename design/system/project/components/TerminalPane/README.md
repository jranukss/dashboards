# TerminalPane

The frame around the real `claude` terminal (xterm.js): a bar, the screen, a status line and a hint.

**Level:** Organism

**Use:** The Terminal view of a session. The app mounts xterm into `children`.

**Colours (tokens):** `term-bg`, `term-fg`, `term-cursor`, `term-selection` with `term-selection-fg`, and the 16 ANSI colours `term-black` … `term-bright-white`, defined for light and dark. Every ANSI colour reads at 4.5:1 or better on `term-bg` in both themes. xterm option map: `background` = term-bg, `foreground` = term-fg, `cursor` = term-cursor, `cursorAccent` = term-bg, `selectionBackground` = term-selection, `selectionForeground` = term-selection-fg, `black` … `brightWhite` = the matching tokens. Also set `minimumContrastRatio: 4.5` so colours Claude Code picks for itself stay readable. The terminal follows the app theme.

**Type:** Geist Mono (`--font-mono`) 13px, `lineHeight: 1.2` (box-drawing characters must meet). Load the font before `term.open()` (`document.fonts.load('13px "Geist Mono"')`) or the cell size is measured on the fallback font. Use the canvas or WebGL renderer, not the DOM renderer, so fallback glyphs stay on the cell grid.

**Keys out of the terminal, and between areas (WCAG 2.1.2; DQ-012, Juan 2026-11-19):** Claude Code needs Tab, Shift+Tab, Escape and many Ctrl keys, so they all go to it. **Ctrl+]** moves focus to the next area of the session page and **Ctrl+[** to the previous one (**Cmd** on a Mac), as Orca does. Out of the terminal they land on the header's Chat | Terminal switch (the terminal view has two areas: Header and Terminal; the same keys come back). The keys are written in the bar ("Ctrl+] or Ctrl+[ moves focus out of the terminal", C-TERM-1; pass `leaveKey="Cmd+] or Cmd+["` on a Mac) and in the screen's accessible description ("Press Control plus right bracket or Control plus left bracket to leave."), so they are advised before focus can be trapped. The app matches them by physical key (`event.code` BracketRight and BracketLeft, so they work on any keyboard layout) in xterm's custom key handler and does not pass them on. Ctrl+[ is the Escape byte in a terminal, so Claude Code's vim-mode Escape through Ctrl+[ no longer works there; the Escape key itself is unaffected.

**Copy and paste:** select with the mouse or Shift+arrows, then Ctrl Shift C; paste with Ctrl Shift V (Cmd C and Cmd V on a Mac, through the Edit menu). The **Copy selection** button is disabled until text is selected. The hint line says so.

**States (`state`):**
- `connecting`: "Starting Claude…" with a spinner.
- `live`.
- `exited`: "Claude Code exited. Start again continues this conversation." (C-TERM-2) with **Start again**.
- `reconnecting`: "Reconnecting to Claude…" (C-TERM-3). The screen keeps its output and takes no input.
- `failed`: the reason and **Try again**.
- Both themes; narrow (the bar wraps; the screen keeps at least 240px).

**You provide:** `state`, `children`, `leaveKey` (default "Ctrl+] or Ctrl+["; two combinations joined by " or "), `exitCode`, `reason`, `onRestart`, `onRetry`, `onCopy`, `copyDisabled`, `pasteHint`, `keysDescription`, `label`.

**Accessibility:** A `section` named "Claude terminal"; the screen is a `group` named "Terminal input and output" (C-TERM-4; read on every focus) and described by "Press Control plus right bracket or Control plus left bracket to leave." (C-TERM-5; read once, on request; `aria-describedby`). `keysDescription` replaces the description; by default it is worded from `leaveKey`, so `leaveKey="Cmd+] or Cmd+["` gives "Press Command plus right bracket or Command plus left bracket to leave." `label` names the section only (default "Claude terminal") Status lines are `role="status"` (`alert` for failed). xterm's `screenReaderMode` is expensive and off by default; **the Chat view of the same session is the accessible equivalent** for screen reader users (same session, same history, same cards), and the header switch is the first thing after the title. Focus ring: the frame takes the standard 2px ring when the screen has focus.
