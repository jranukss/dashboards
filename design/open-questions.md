# Design questions for Juan

All five were answered by Juan on 2026-10-19 (see decisions.md). DQ-001 to DQ-004 are the same decisions as the product owner's Q-049, Q-046, Q-047 and Q-048.

### DQ-001 · How does a mouse user reorder a card without dragging? [blocking]
- Same decision as: Q-049 (product/open-questions.md)
- Affects: TaskCard, Board, flows/move-task.md, WCAG 2.5.7
- Designer's view: option D. Clicking the grip opens a Move menu (Move to top, Move up, Move down, Move to bottom, Move to ‹status›). Enter on the grip opens it too; Space still picks the card up.
- Recommendation: D.
- Answer: D (2026-10-19). There is no drawer Position fallback.
- Mockup: canvas "Project · Board" (one card's menu open) and UI parts › Molecules.
- Status: closed

### DQ-002 · How does the persistent "Claude needs an answer" toast share the queue? [blocking]
- Same decision as: Q-046
- Designer's view: A (it steps aside for short toasts; questions merge into "Claude needs answers in 3 tasks").
- Answer: A.
- Status: closed

### DQ-003 · Do toasts with Undo time out? [blocking]
- Same decision as: Q-047
- Designer's view: A (they stay until closed or replaced; Ctrl+Z undoes while one shows).
- Answer: A.
- Status: closed

### DQ-004 · Does a live dot pulse the whole time, or only when its state starts? [blocking]
- Same decision as: Q-048
- Designer's view: A (3 pulses, about 5 s, then a steady dot with a static ring).
- Answer: A. The pulse is 1.6 s so three pulses (4.8 s) stay inside WCAG 2.2.2's 5 s.
- Status: closed

### DQ-005 · How is a task's title edited in the drawer? [non-blocking]
- Affects: screens/task-drawer.md (Title and Details), components Drawer (`titleAction`), WCAG 4.1.2
- Why it matters: the requirement says the title is editable and that focus moves to the title when the drawer opens. If the heading is itself an always-on text field, opening the drawer drops the cursor into an edit box. Screen readers then announce "edit text", and a stray keypress renames the task.
- Options:
  A. The title is a heading, with a small "Edit title" pen next to it. The pen swaps the heading for a text field: leaving the field saves, Escape reverts. Clean labelling and no accidental edits; one extra click to rename.
  B. The title is always a text field styled as a heading. One click to rename, but the focus and labelling problems above, and it looks editable even on archived projects.
- Recommendation: A, because the drawer opens dozens of times a day to read and rarely to rename.
- Mockup: canvas "Task drawer" (main artboard, and "Task drawer states" #3).
- Answer: A.
- Status: closed

## v2 (TR-036, 2026-11-19)
Assumed for tonight with the recommendation; Juan can change any of them. The product owner's Q-055 (= C, a third project tab), Q-056 (= A), Q-057 (= A), Q-062 (= B) and Q-063 (= B) are drawn as assumed.

### DQ-006 · Where does a Claude session live? [non-blocking, assumed A]
- Affects: handoff/v2/screens/session-page.md, the task drawer, Home rows, WCAG 1.4.10
- Why it matters: a session needs width for chat, cards and the terminal, and it must survive Juan moving around the app.
- Options:
  A. A full page, `/sessions/:id`. Room for the terminal; a link reopens it; Back and the breadcrumb work; the drawer stays for task details. Juan leaves the board to answer Claude.
  B. A wider drawer (about 880px) over the board. The board stays visible behind; a modal trap on a long-lived chat; the terminal barely fits 80 columns; Escape closing the drawer clashes with Claude Code's Escape.
  C. A pane beside the board. Board and chat together on a wide window; at 360px it has to become a page anyway, so two layouts to build and test.
- Recommendation: A, because the terminal and long chats need the width and a page has no modal trap.
- Mockup: canvas "App · Session · Chat, Claude working" (A).
- Status: open (assumed A)

### DQ-007 · Where do pending cards and queued messages sit? [non-blocking, assumed A]
- Affects: PermissionCard, QuestionCard, Composer, SessionLog, product/v2/screens/session-view.md (CR-V2-02)
- Why it matters: Juan must not miss a request, and a card must never hide the text he is reading.
- Options:
  A. Docked above the composer, outside the scrolling log (queued messages too). Always visible, never under anything; takes up to 60% of the window height while a tall question card is open.
  B. At the end of the conversation, with a "1 request waiting" jump control when he scrolled up (the product owner's draft). Reads like a chat; needs the jump control and can scroll out of sight.
- Recommendation: A, because it needs no jump control and always shows the request.
- Mockup: "App · Session · Chat, waiting for a permission" and "Chat, Claude has questions" (A).
- Status: open (assumed A)

### DQ-008 · Which key leaves the terminal? [non-blocking, assumed A]
- Affects: TerminalPane, WCAG 2.1.2, handoff/v2/design-spec.md
- Why it matters: Claude Code uses Tab, Shift+Tab, Escape and many Ctrl keys, so the terminal keeps all of them; one documented key must move focus out.
- Options:
  A. Ctrl Shift M (the same idea as VS Code's Ctrl M). Not used by Claude Code or Windows Terminal.
  B. F6. One key; some laptops need Fn, and a future Claude Code could use it.
  C. Press Escape twice. No chord; Claude Code already uses double Escape to rewind.
- Recommendation: A.
- Mockup: "App · Session · Terminal" (the bar and the screen's name show the key).
- Status: open (assumed A)

### DQ-009 · Does the terminal follow the light and dark theme? [non-blocking, assumed A]
- Affects: tokens `term-*`, TerminalPane
- Why it matters: Claude Code picks some colours for itself; on a light terminal a colour meant for dark can be hard to read.
- Options:
  A. Follow the app theme, with all 16 ANSI colours at 4.5:1 on its background and xterm `minimumContrastRatio` 4.5.
  B. Always dark, even in the light theme. Safest for Claude Code's own colours; a dark block in a light page.
- Recommendation: A; the tech lead checks Claude Code's own theme setting in the terminal spike.
- Mockup: "App · Terminal pane states and colours" (both).
- Status: open (assumed A)
