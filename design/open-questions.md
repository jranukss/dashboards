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

Renumbered 2026-11-19: these were first written as DQ-006 to DQ-009, numbers v1 had already used. Mapping: DQ-006 → DQ-010, DQ-007 → DQ-011, DQ-008 → DQ-012, DQ-009 → DQ-013. `plan/` and `product/v2/` may still say "DQ-006 (v2)" to "DQ-009 (v2)".
Assumed for tonight with the recommendation; Juan can change any of them. The product owner's Q-055 (= C, a third project tab), Q-056 (= A), Q-057 (= A), Q-062 (= B) and Q-063 (= B) are drawn as assumed.

### DQ-010 · Where does a Claude session live? [non-blocking, assumed A]
- Affects: handoff/v2/screens/session-page.md, the task drawer, Home rows, WCAG 1.4.10
- Why it matters: a session needs width for chat, cards and the terminal, and it must survive Juan moving around the app.
- Options:
  A. A full page, `/sessions/:id`. Room for the terminal; a link reopens it; Back and the breadcrumb work; the drawer stays for task details. Juan leaves the board to answer Claude.
  B. A wider drawer (about 880px) over the board. The board stays visible behind; a modal trap on a long-lived chat; the terminal barely fits 80 columns; Escape closing the drawer clashes with Claude Code's Escape.
  C. A pane beside the board. Board and chat together on a wide window; at 360px it has to become a page anyway, so two layouts to build and test.
- Recommendation: A, because the terminal and long chats need the width and a page has no modal trap.
- Mockup: canvas "App · Session · Chat, Claude working" (A).
- Status: open (assumed A)

### DQ-011 · Where do pending cards and queued messages sit? [non-blocking, assumed A]
- Affects: PermissionCard, QuestionCard, Composer, SessionLog, product/v2/screens/session-view.md (CR-V2-02)
- Why it matters: Juan must not miss a request, and a card must never hide the text he is reading.
- Options:
  A. Docked above the composer, outside the scrolling log (queued messages too). Always visible, never under anything; takes up to 60% of the window height while a tall question card is open.
  B. At the end of the conversation, with a "1 request waiting" jump control when he scrolled up (the product owner's draft). Reads like a chat; needs the jump control and can scroll out of sight.
- Recommendation: A, because it needs no jump control and always shows the request.
- Mockup: "App · Session · Chat, waiting for a permission" and "Chat, Claude has questions" (A).
- Status: open (assumed A)

### DQ-012 · Which key leaves the terminal? [answered]
- Affects: TerminalPane, WCAG 2.1.2, handoff/v2/design-spec.md
- Why it matters: Claude Code uses Tab, Shift+Tab, Escape and many Ctrl keys, so the terminal keeps all of them; one documented key must move focus out.
- Options:
  A. Ctrl Shift M (the same idea as VS Code's Ctrl M). Not used by Claude Code or Windows Terminal.
  B. F6. One key; some laptops need Fn, and a future Claude Code could use it.
  C. Press Escape twice. No chord; Claude Code already uses double Escape to rewind.
- Recommendation: A.
- Answer: **Ctrl+] (next area) and Ctrl+[ (previous area), Cmd on a Mac, like Orca** (Juan, 2026-11-19, relayed by the main thread; TR-037). Replaces Ctrl Shift M. They also move between the areas of the session page (DQ-016).
- Mockup: "App · Terminal pane states and colours" section 7, and the bar on "App · Session · Terminal".
- Status: closed

### DQ-013 · Does the terminal follow the light and dark theme? [non-blocking, assumed A]
- Affects: tokens `term-*`, TerminalPane
- Why it matters: Claude Code picks some colours for itself; on a light terminal a colour meant for dark can be hard to read.
- Options:
  A. Follow the app theme, with all 16 ANSI colours at 4.5:1 on its background and xterm `minimumContrastRatio` 4.5.
  B. Always dark, even in the light theme. Safest for Claude Code's own colours; a dark block in a light page.
- Recommendation: A; the tech lead checks Claude Code's own theme setting in the terminal spike.
- Mockup: "App · Terminal pane states and colours" (both).
- Status: open (assumed A)

## TR-037 (2026-11-19): tray, quit and terminal areas
Assumed with the recommendation; Juan can change any of them. Orca's way is option A where Orca has one.

### DQ-014 · Does the tray menu start with a status line? [non-blocking, assumed B]
- Affects: tray menu (handoff/v2/screens/tray-and-quit.md), C-HLP-24, WCAG 1.4.1
- Why it matters: the attention dot is the only change in the icon; macOS shows no tooltip until hover and Windows hides the icon in the overflow. A line in words says what the dot means before Juan decides to open the app.
- Options:
  A. Orca's way: no status line. Open, Quit and stop Claude, Quit only. Shortest; the meaning of the dot lives in the tooltip alone.
  B. A disabled first line only when it has something to say: "2 waiting for you", "Claude finished" or "3 Claude sessions working". One more string set; the words are there for keyboard and screen-reader users too.
- Recommendation: B, because colour or a dot must not be the only signal and the menu is where Juan decides whether to quit.
- Mockup: "App · Tray and quit" section 2 (B shown; A is the same menu without the first row).
- Status: open (assumed B)

### DQ-015 · Does Quit and stop Claude ask when nothing is running? [non-blocking, assumed A]
- Affects: the confirm (tray, app menu, Settings → Machine), C-HLP-18, flows/background-helper.md
- Why it matters: with no session working or waiting there is nothing to lose, so a dialog is a needless stop; but Orca always asks.
- Options:
  A. Ask only when a session is working or waiting; otherwise quit at once. Same rule as Stop background helper.
  B. Always ask, as Orca does. Body for none: "No Claude sessions are working. Command Center quits and stops the background helper."
- Recommendation: A, for one rule across both stop commands.
- Mockup: "App · Tray and quit" section 4 (third dialog is B).
- Status: open (assumed A)

### DQ-016 · Which areas do Ctrl+] and Ctrl+[ move between? [non-blocking, assumed A]
- Affects: session page keyboard model (Chat and Terminal views), TerminalPane, WCAG 2.1.2, 2.4.3
- Why it matters: Juan chose the keys, not their reach. Orca's keys cycle panes; here the session page has a header, a log, requests, a composer and a terminal.
- Options:
  A. Chat view: Header (View switch), Messages, Requests (only while a card waits), Message box. Terminal view: Header, Terminal. Both keys wrap, and work anywhere on the page.
  B. Terminal view only: Header and Terminal. The chat view keeps Tab alone.
  C. Like A, plus the sidebar as the first area. One more stop in the cycle; leaves the page.
- Recommendation: A, because the composer and the log are the places Juan jumps between most, and the keys behave the same in both views.
- Mockup: "App · Terminal pane states and colours" section 7.
- Status: open (assumed A)

### DQ-017 · What picture is the tray icon? [non-blocking, assumed A]
- Affects: the 8 tray images (handoff/v2/tray), later the app icon
- Why it matters: Command Center has no logo ("the product name is set in type"), and Orca simply shrinks its app icon. A tray icon needs a mark that reads at 16 px.
- Options:
  A. A rounded tile with a prompt chevron and cursor bar (">_"). Reads at 16 px on both taskbars; it can grow into the app icon.
  B. The "CC" monogram from the sidebar. Matches the sidebar, but two letters blur at 16 px.
  C. Orca's way: reuse an app icon. None exists yet, so one must be designed first.
- Recommendation: A.
- Mockup: "App · Tray and quit" section 1, and design/tray/preview.png.
- Status: open (assumed A)

### DQ-018 · Does the "goes after your next message, or press Resume" line show on an archived project? [non-blocking, assumed A]
- Affects: Composer paused line, session-view.md archived row, WCAG 3.3.2 (instructions that cannot be followed)
- Why it matters: an archived project keeps its paused rows, but with no Send, Resume or message box. The line's promise would not hold.
- Options:
  A. Hide the line; show only the rows (tag Paused) under the archived reason.
  B. Show the line without Resume and Remove all.
  C. Show a different line: "Unarchive the project to send these."
- Recommendation: A, because the archived reason above the box already says what to do, and a new sentence needs product copy.
- Mockup: "Composer · paused and queued" item 8.
- Status: open (assumed A)

### DQ-019 · How much of a long paused or queued message shows in its row? [non-blocking, assumed A]
- Affects: Composer rows, session-view.md "How it shows" ("long text wraps")
- Why it matters: a message of many paragraphs makes the stack above the box very tall and pushes the log away.
- Options:
  A. Show 4 lines, cut with an ellipsis; Edit opens the whole text. The full text is still in the page for screen readers.
  B. Show all of it; the stack can become tall.
  C. Show 4 lines with a "Show more" button on each long row. One more control.
- Recommendation: A, because the row identifies the message and Edit already reads all of it.
- Mockup: "Composer · paused and queued" item 2 (the second row).
- Status: open (assumed A)

## TR-044 (2026-11-25): docked cards on small windows

### DQ-020 · At 360 px wide, with a card waiting, may the page scroll? [non-blocking, assumed A]
- Affects: screens/session-page.md "Short windows", design-spec.md Layout floors, T16.22
- Why it matters: at 360 px the header is about 200 px tall and the message box about 200 px, so a card that keeps its heading, a few lines and its buttons (320 px) plus a 6rem strip of the conversation cannot fit a 700 px window. Something has to give; I measured about 230 px too much. The window can be 360 px wide (minimum width in the app).
- Options:
  A. The page scrolls up and down; nothing is hidden or cut (assumed). The card and the message box stay whole; the header and the start of the conversation scroll off the top.
  B. Compact while a card waits and the window is under 480 px: the header drops its folder line and activity line, the message box drops its two pills (they come back after the answer). About 100 px saved; the page still scrolls under about 800 px. More states to build and test.
  C. Hide the conversation while a card waits on a narrow window (only header, card, message box). About 110 px saved. Juan loses the context Claude just wrote.
- Recommendation: A, because 360 px is the least width and rarely the real one, nothing needs hiding, and B and C still scroll on a short window.
- Mockup: "App · Session · Chat · 360px" (card as built; the page is taller than the window); "App · Session · docked card in a 1280 × 700 window" for the normal case.
- Status: open (assumed A)

### DQ-021 · When a card arrives on a window too small to show it, does the page scroll to it? [non-blocking, assumed A]
- Affects: screens/session-page.md, SessionLog status, T16.22
- Why it matters: on a short window the card sits below the fold. The header badge says "Waiting for you" and a screen reader hears the C-ASK line, but a sighted Juan may not see the card.
- Options:
  A. No automatic scroll (assumed). Matches "focus is not moved while Juan types"; Respond from Home and the notification land on the heading.
  B. Scroll the page to the card when it arrives, unless Juan is typing in the message box or has scrolled the page in the last 5 seconds.
  C. Always scroll to the card.
- Recommendation: A, because a page that moves under Juan is worse than a badge he can see, and B needs a timer rule that is easy to get wrong.
- Mockup: none (behaviour only).
- Status: open (assumed A)

## 2026-12-13 · Orca look (Q-077 C, Q-090 A)
All three answered by Juan on 2026-12-13 (DQ-022 A, DQ-023 A, DQ-024 B). None reopens a settled decision.

### DQ-022 · How is the Settings page laid out now that it has nine sections? [non-blocking]
- Affects: handoff/orca-look/settings.md, screens/settings.md, TR-049 (Settings → Accounts), T21.06
- Why it matters: v1 Settings is one column of five cards. The Orca look adds Accounts, Chat, Voice (about 10 rows) and Appearance's Chat UI group (7 rows). Q-090 A keeps our layouts, but Settings has an Orca counterpart with a different shape.
- Options:
  A. Orca's way: a left list of sections and one pane at a time (Machine, Claude, Accounts, Chat, Voice, Appearance), search box on top; under 768 px the list opens as a sheet. "Auto-continue settings…" from a chat opens the right pane and highlights the row. Short panes, easy to deep-link; one more click to see another section.
  B. Keep our single scrolling page with a "On this page" list at the top (and the same sections in the same order). Nothing changes for Juan's habit; the page gets long (about 35 rows) and a deep link scrolls instead of switching.
- Recommendation: A. It is how Orca does it (Juan's rule), and Voice and Accounts need room.
- Mockup: none; Orca's `SettingsSidebar` is the reference (handoff/orca-look/settings.md §1).
- Answer: A (Juan, 2026-12-13).
- Status: closed

### DQ-023 · Does choosing Full access ask first? [non-blocking]
- Affects: handoff/orca-look/settings.md §6, composer permission picker, CP-48, v2/sessions.md rule 26
- Why it matters: Q-079 B reversed TQ-016 A (never offer "skip all permissions"). Orca picks Full access with no confirmation; the pill turns warning-coloured. With it, Claude edits files and runs commands in that session without asking.
- Options:
  A. Orca's way: no confirmation. The picker shows Full access with its description "Never asks before edits or commands", and the pill stays warning-coloured with a shield icon while it is on. Fastest.
  B. Confirm each time Juan picks it in a session ("Full access: Claude won't ask before editing files or running commands in this session. Use Full access? [Use Full access] [Keep ‹current mode›]"). One extra press, per session.
  C. Confirm only the first time ever, then never.
- Recommendation: A, because Juan chose Orca's way twice (Q-079 B, Q-093 A) and the pill is always visible. B is the safer one if he would not want a mis-click to turn it on.
- Mockup: none.
- Answer: A (Juan, 2026-12-13): no confirmation, warning-coloured pill.
- Status: closed

### DQ-024 · Native window frame or Orca's own title bar? [non-blocking]
- Affects: handoff/orca-look/design-spec.md §5, Electron shell (T14.02), tray and quit, the 360 px floor
- Why it matters: Orca draws its own 36 px header row with the window buttons inside the app. Taking it makes the app look closest to Orca. It needs a custom title bar on Windows and macOS (drag regions, window buttons, double-click maximise) and has to work at 360 px.
- Options:
  A. Keep the native frame; the page and sidebar take Orca's look inside it. Zero platform work; the top strip of the window looks like the OS, not like Orca.
  B. Copy Orca's title bar. Most faithful; platform work in the Electron shell and a new set of window-control tests.
- Recommendation: A for now. The look decision is about the app's surfaces; B can come later without touching the screens.
- Mockup: none.
- Answer: B (Juan, 2026-12-13): copy Orca's own title bar. Spec: handoff/orca-look/title-bar.md.
- Status: closed
