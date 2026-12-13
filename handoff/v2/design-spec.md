> **2026-12-13: look superseded.** Juan moved the whole app to Orca's look (Q-077 C, Q-090 A). Colours, type, radii, icons, CC component names and artboard links in this file are replaced by [orca-look/README.md](../orca-look/README.md). States, keyboard, copy and responsive rules here still apply.

# Design spec: v2 additions

v1's `../design-spec.md` still holds. Below is only what v2 adds.

## Tokens
- **Source:** `design/system/project/tokens.json` (compiled to `tokens.css`). New:
  - `chat-width` 800px: reading width of a session page.
  - `session-log-min` 6rem and `dock-min` 15rem (TR-044): the least height of the session log and of a docked card. `bundle.css` sets `dock-min` to 20rem under 480px, where the card's buttons wrap to two rows.
  - 21 `term-*` colours in both themes: `term-bg`, `term-fg`, `term-cursor`, `term-selection`, `term-selection-fg`, and the 16 ANSI colours `term-black` … `term-bright-white`.
- **xterm theme map** (read the CSS variables at runtime so a theme switch re-themes it: `getComputedStyle(root).getPropertyValue('--term-bg')`, and set `term.options.theme` on every `data-theme` change):

| xterm option | token |
| --- | --- |
| `background`, `cursorAccent` | `term-bg` |
| `foreground` | `term-fg` |
| `cursor` | `term-cursor` |
| `selectionBackground` | `term-selection` |
| `selectionForeground` | `term-selection-fg` |
| `black` … `white`, `brightBlack` … `brightWhite` | `term-black` … `term-bright-white` (ANSI 0 to 15 in order) |

- **Contrast (calculated 2026-11-19):** every ANSI colour is 4.5:1 or better on `term-bg` in both themes (lowest: light red 5.6, dark black 6.7); default text 18.6 light and 16.4 dark; cursor 6.4 and 7.3; selection text 10.3 and 7.0. Selection fill against the background is 1.8:1 light and 2.8:1 dark, so selected cells also switch to `term-selection-fg`. Set `minimumContrastRatio: 4.5` for colours Claude Code picks itself.
- **Terminal type:** Geist Mono (`--font-mono`, with `ui-monospace, Consolas` after it) 13px, `lineHeight: 1.2`, ligatures off. Call `document.fonts.load('13px "Geist Mono"')` and wait before `term.open()`, or xterm measures the fallback font. Use the canvas or WebGL renderer so fallback glyphs stay on the cell grid. Self-host the fonts.
- **Tray and app images** (not tokens: pictures with literal colours): see `screens/tray-and-quit.md` and `tray/`. Contrast of every mark is 3:1 or better.
- **Icons:** 5 new (37 in all): `lock` (permission requests, the permission pill), `file`, `arrowDown`, `question`, `pause` (the Paused tag and the paused line, TR-041).
- Raw values still to map while porting (v1 list) include the new CSS: 8px radii on menu items and pills, 9px on prompt icons, 12px sizes on code.

## Layout
- **Session page** (1440): AppShell (sidebar 264) plus main. `.cc-session` fills the window height: `SessionHeader`, then `.cc-session__body`: `SessionLog` (the only scrolling part, `flex: 1`), then `.cc-session__col` (max `chat-width`, centred) holding `.cc-session__dock` (pending cards) and the `Composer`. The log's inner column is also `chat-width`, so text, cards and box share one edge. Terminal view: `.cc-session__term` takes the body at full width.
- **Height:** `calc(100vh - 72px)` desktop, `calc(100vh - 56px - 52px)` under 768px (the top bar and page padding), minimum 520px. The artboards pin it with inline height.
- **Docked cards (TR-044, ruled 2026-11-25):** the dock is at most `min(60vh, 520px)` high. A card is three blocks, head, middle and foot; only the middle scrolls, so the heading and the footer (the rule and the buttons, or Send answers and its reason) are always in view. The foot is a flex item, not a sticky overlay, so a focused control is never hidden (WCAG 2.4.11) and no scroll padding is needed. With more than one card the dock itself scrolls (`overflow-y: auto`) once every card is at its floor.
- **Floors and who gives way (TR-044, BUG-111):** header and composer never shrink. The log keeps `session-log-min` (6rem, about three lines). A docked card keeps `dock-min` (15rem; 20rem under 480px, where the foot alone is up to 11rem). The dock gives way first (the log's flex basis is 0 and the column shrinks); the log then holds its floor. When the window is too short for the floors, the content overflows `.cc-session` and the page scrolls up and down (never sideways); the card and the message box are never cut off or hidden. Measured in Chromium with the tokens as shipped: at 1280 x 700 a command, edit, plan or two-question card keeps the log at 96 px and the page does not scroll; 800 x 600 needs about 55 px of page scroll; 360 x 700 needs about 230 px (DQ-020). The page cannot hold to 360 x 700, because the header alone is about 200 px and the composer about 200 px there; the earlier assumption (no page scroll at 360 x 700) is not reachable without hiding parts.
- **Breakpoints:** as v1. Below 640px the header's View switch and menu drop under the title and View fills the width; below 480px composer buttons fill the row and session rows stack (badge under the text). 360px works with no sideways scrolling except inside code blocks, diffs, tables and the terminal.
- **Project page:** three tabs (Board, Context, Claude sessions) as the existing link-tabs `Tabs`; the third shows a count only for sessions waiting for you.

## Motion
| Thing | Duration | Reduced motion |
| --- | --- | --- |
| "Claude is working" dot, a waiting dot | three 1.6s pulses only when the state starts while the page is open, then steady (Q-048, Q-051) | steady |
| Running step mark | steady `LiveDot`, no animation | same |
| Streaming text | appears in place; no caret, no typing effect | same |
| Elapsed time next to the working line | text update every 10 s, never announced | same |
| Button and terminal-status spinner | 0.8s linear (essential activity indicator) | 2.4s |
| Menu, cards | no transition | same |
| Tray attention dot | the image swaps at once; it never blinks or bounces | same |
Nothing moves for more than 5 seconds except the spinner of a button that is loading (WCAG 2.2.2).

## Focus and keyboard
- **Page open:** focus goes to the session `h1` (tabIndex -1); opened through Respond it goes to the heading of the oldest pending card (first button next); a new session opens with focus in the composer.
- **Tab order:** location links, title, edit pen, View switch (one stop, arrows), menu, the log (focusable scroller), docked cards (heading, content, note link, Allow once, Always allow, Deny, or the questions then Send answers), composer (box, permission pill, model pill, Stop, Send). Matches the visual order top to bottom.
- **Log:** focusable (`tabIndex 0`, named "Session messages"); arrows, Page Up and Page Down scroll. Never `aria-live` while streaming; announcements come from the status region (one short sentence per event: turn started, turn finished, a request arrived, stopped).
- **Cards:** never take focus on arrival if the composer or another field has focus; the status region announces them. Arrival while nothing is focused in the page moves nothing either.
- **Composer:** Enter sends (or queues), Shift+Enter new line, IME-safe. After sending, focus stays in the box.
- **Menus** (header, pills): Enter, Space or Arrow Down on the button opens and focuses the checked or first item; arrows, Home, End move; Escape or choosing returns focus to the button; Tab closes.
- **Terminal:** Tab, Shift+Tab, Escape and every Ctrl key go to Claude Code, except **Ctrl+]** and **Ctrl+[** (**Cmd** on a Mac), which move between the areas below (DQ-012, Juan 2026-11-19: Orca's keys, replacing Ctrl+Shift+M). Match them by physical key (`event.code` `BracketRight` and `BracketLeft`, no Shift, no Alt) in xterm's custom key handler and return false so Claude never sees them. Ctrl+[ is the Escape byte, so Claude Code's vim-mode Escape through Ctrl+[ no longer works in the app's terminal; the Escape key is unaffected. The keys are shown in the pane's bar ("Ctrl+] or Ctrl+[ moves focus out of the terminal", Cmd on a Mac) and in the screen's accessible description ("Press Control plus right bracket or Control plus left bracket to leave."; the name is "Terminal input and output"). Copy: Ctrl Shift C, paste Ctrl Shift V; on a Mac the Edit menu's Cmd C and Cmd V. A Copy selection button covers pointer use. The Chat view is the screen-reader alternative.
- **Areas on the session page** (assumed, DQ-016; Ctrl+] next, Ctrl+[ previous, both wrap; they work anywhere on the page except while a dialog is open):
  - Chat view: 1 Header (focus lands on the View switch), 2 Messages (the log), 3 Requests (the oldest docked card's heading; skipped when none waits), 4 Message box (the composer's text box).
  - Terminal view: 1 Header (the View switch), 2 Terminal. Either key toggles.
  - The receiving area shows the standard focus ring and is announced by its own name. Tab order is unchanged; the keys add shortcuts, not a different order. Settings and the rest of the app have no areas.
  - In the composer the keys do nothing to the text (no characters are inserted); during IME composition they are ignored.
- **Switch confirm** (when a turn runs or a request waits): alertdialog, focus on Cancel; Escape cancels.
- **Pointer alternatives (2.5.7):** nothing in this set needs a drag.

## Copy
- Every string comes from `product/v2/copy.md` (IDs in the screen files). The extra strings the design needs are in CR-V2-01 and are marked "proposed" where used.
- Terms: Claude's work is a **session** in the interface (header, lists, tab "Claude sessions"); the exchange is the **conversation** ("Open conversation", "Earlier in this conversation", "Stopped by you. Send a message to continue."). State words: Working, Waiting for you, Idle, Stopped. A task keeps its five statuses.
- Reasons that disable a control are written beside it (composer reasons C-CHAT-15, -16, C-SES-11; Start in More options "Write a prompt to start.").
- Tool wording on the board and in receipts is the C-ASK question line ("Run `npm test`?", "Edit calc.py?"), not "Allow Bash?".
