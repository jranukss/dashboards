# Change requests to the product owner

All of these were sent on 2026-10-19 with SendMessage, and the product owner answered every one. Its answers are logged in `product/decisions.md` (2026-10-19). I checked `product/` afterwards, and README "Design gaps" and the CR-014 and CR-015 files were updated.

| CR | Title | Finding | Answer | Landed |
| --- | --- | --- | --- | --- |
| CR-001 | The terminal preference must not apply to desktop sessions | F-047 | accepted; added "Open in a terminal" wording | settings.md |
| CR-002 | Read-only drawer keeps Open in Claude for a running desktop conversation | F-048 | accepted | task-drawer.md |
| CR-003 | "Open a copy in Claude" for background and general sessions | F-049 | accepted | task-drawer.md |
| CR-004 | Banner Close for one-time notices; "Open Settings" | F-050 | accepted | Banner.md, install-claude-hooks.md |
| CR-005 | The persistent "needs an answer" toast blocks the queue | F-051 | needs Juan: Q-046 | open |
| CR-006 | Undo toasts and WCAG 2.2.1 | F-052 | needs Juan: Q-047 | open |
| CR-007 | LiveDot pulses forever (WCAG 2.2.2) | F-053 | needs Juan: Q-048 | open |
| CR-008 | Reorder without dragging (WCAG 2.5.7) | F-030 | needs Juan: Q-049 (option D added and recommended) | open |
| CR-009 | "Done · 7 days" label | F-054 | accepted | StatTile.md, home.md, BoardColumn.md |
| CR-010 | Copy fixes a to h | F-055 | accepted | archived-project.md, due-dates.md, DueRow.md, settings.md, dialogs.md |
| CR-011 | One Add task on an empty board | F-056 | accepted | project-board.md, BoardColumn.md, general-tasks.md |
| CR-012 | The in-app notification is the warning toast; Windows notification text | F-057 | accepted | answer-claude.md, Toast.md |
| CR-013 | Design gaps closed (list sent) | n/a | done | README.md |
| CR-014 | A stopped background run sits in Waiting for you while archived | F-058 | accepted | archived-project.md, archive-and-unarchive.md, task-drawer.md |
| CR-015 | "Delete task" label | F-059 | accepted | task-drawer.md |
| CR-016 | "Turn on notifications" label (Settings, TR-002) | F-089 | accepted | settings.md |

Nothing is marked "not sent".

## v2 (TR-036, 2026-11-19)
The product owner was not reachable from this run (SendMessage refused twice), so every CR below is **not sent**; the main thread can relay them. The design already follows `product/v2/copy.md`; each CR names the string or rule the design needs on top of it. IDs are CR-V2-nn so they never collide with the v1 CRs above.

| CR | Title | Files | Status |
| --- | --- | --- | --- |
| CR-V2-01 | Strings the design needs that copy.md lacks | product/v2/copy.md | sent by the main thread 2026-11-19; **accepted with changes** |
| CR-V2-02 | Pending cards dock above the composer; queued messages sit above it | product/v2/screens/session-view.md (parts 1 and 4, AC 2 and 3) | sent 2026-11-19; **accepted** (DQ-007 A, assumed) |
| CR-V2-03 | Counting and tagging waiting items: Home line, panel aside | product/screens/home.md, components/organisms/AttentionPanel.md | sent 2026-11-19; **accepted with changes**; tile count is Q-065 |
| CR-V2-04 | Entry points drawn: project tab "Claude sessions", sidebar "General conversations", New session opens at once | product/v2/flows/project-and-general-sessions.md | sent 2026-11-19; **accepted** |
| CR-V2-05 | Helper: Restart now uses the Stop confirm; nothing to confirm with none working; Stop restarts at once (no stopped page) | product/v2/flows/background-helper.md | sent 2026-11-19; **accepted with changes** |

**CR-V2-01 · Strings the design needs that copy.md lacks** (Needs Juan? no)
- Composer: primary button while Claude works "Queue message"; hints "Enter queues your message · Stop interrupts Claude" and "Answer the request above first, or your message waits in the queue."
- Log line while a request waits: "Waiting for you".
- Question card heading: "Claude has a question" / "Claude has ‹N› questions". Notes: link "Tell Claude what to do instead" (permission) and "Tell Claude what to change" (plan); C-PERM-7 and C-PLAN-3 name only the field.
- Receipt for a request cancelled by a helper stop: "Cancelled when the background helper stopped. Claude asks again when it continues." (C-PERM-9 covers "no longer needs this" only.)
- Machine row button "Copy path" (C-HLP-3 has the link without a label).
- Sidebar item "General conversations" (you wrote "a General entry"; "General" alone sits next to "General tasks"). Project tab "Claude sessions" (Q-055 = C).

**CR-V2-02 · Dock pending cards above the composer** (Needs Juan? yes, DQ-007)
session-view.md puts pending cards at the end of the conversation with a "1 request waiting" jump control when Juan scrolled up, and queued messages at the end. The design docks pending cards above the composer, outside the scrolling log, so they are always on screen (AC 2 holds without a jump control) and never sit under a sticky element (WCAG 2.4.11). Queued messages sit in the same place, above the box, tagged "Queued" with Remove. The log's own control reads "New messages" (AC 1). If Juan prefers your layout (DQ-007 B), the design changes to cards inline at the end plus the jump control.

**CR-V2-03 · Counting and tagging waiting items** (Needs Juan? no)
With Q-057 = A, permissions, questions and plans all appear in Home's Waiting for you. The design tags each row "Permission" or "Question" (a plan counts as Permission) and reads "N waiting" instead of "N questions"; Home's header line reads "Claude is waiting for you in N sessions". Respond stays the only button and never approves anything. Please confirm or reword; this also sets the "header = panel = tile" count rule.

**CR-V2-04 · Entry points** (Needs Juan? no, follows Q-055 = C and Q-056 = A)
Project page: tabs Board · Context · Claude sessions (count = sessions waiting for you, named "waiting for you"); its list follows flows/project-and-general-sessions.md (order, 20 then Show older (N), empty C-SES-8, New session). Sidebar: "General conversations" item (chat icon) lists free-standing conversations with New conversation. New session and New conversation open an empty session at once (no dialog), as the flow says. A task session's header links to the project and to the task's drawer.

**CR-V2-05 · Helper** (Needs Juan? no)
Restart now (update banner) stops working sessions, so it opens the Stop confirm (C-HLP-6 to C-HLP-8); with none working or waiting it restarts at once with the C-HLP-9 toast. Stop background helper restarts the helper (T20.03), so there is no "stopped" page; the three whole-window states are C-HLP-12 to C-HLP-14. Those pages are served by Electron itself, so their buttons need a way to reach main (preload `version` and `pickFolder` are not enough): tech lead.

### Product owner's answers (2026-11-19, relayed by the main thread)
Logged in `product/decisions.md` (2026-11-19). The main thread assumed Q-055 = C, Q-056 = A, Q-057 = A, Q-058 to Q-061 = A, Q-062 = B, Q-063 = B, Q-064 = A and DQ-006 to DQ-009 = A, all pending Juan.

- **CR-V2-01: accepted with changes.** `product/v2/copy.md`: Queue message C-CHAT-14; hints C-CHAT-19, C-CHAT-20 (plural: "Answer the requests above first, …"); log lines C-CHAT-21 "Waiting for you", C-CHAT-22 "Claude is working · ‹activity› ‹elapsed›"; C-CHAT-23 "New messages"; question heading C-Q-0; note toggles C-PERM-11, C-PLAN-5 (**disclosure buttons with `aria-expanded`, not links**; Deny sends at once, with the note when one is typed); receipts C-PERM-12 plus **C-PERM-13 (helper restarted), C-PERM-14 (switched view), C-PERM-15 (archived)**; Copy path in C-HLP-3; C-SES-12 General conversations; C-SES-13 Claude sessions tab; C-SES-14 the "waiting for you · working" line; General empty state C-SES-15 "No general conversations yet. Start one to ask Claude something without making a task."; page line C-SES-16, caption C-SES-17, drawer line C-SES-18.
- **CR-V2-02: accepted** (DQ-007 A, assumed). `product/v2/screens/session-view.md` parts 1 and 4, AC 2, 3, 11, 12. Design change asked: the request announcement uses the card heading ("Claude has 2 questions"), not "Claude has 2 questions for you".
- **CR-V2-03: accepted with changes.** C-HOME-1 to C-HOME-4. Changes: a third tag **Stopped** for stopped or error rows (they sit in Waiting for you but are not requests); rows for sessions without a task show "‹project› · Claude session" or "General conversation" as the owner line. Count rule: header = panel, one per session. "= tile" is **not** accepted yet: v1 says the tile equals the sum of the project cards (tasks only). Opened **Q-065**, written with the tile counting tasks only. Please draw the AttentionPanel `kind` "stopped".
- **CR-V2-04: accepted.** `product/v2/flows/project-and-general-sessions.md`; v1 changes in `product/v2/changes-to-v1.md` (tabs, Sidebar).
- **CR-V2-05: accepted with changes.** Restart now's confirm keeps C-HLP-7 as its body but gets its own title and button: C-HLP-19 "Restart the background helper?", Cancel, **Restart helper** (buttons say what happens). The path from the Electron-served pages to main is passed to the tech lead in `plan/v2/requests.md`.
- **Not a CR, from the handoff:** the sidebar line "Background helper: ‹n› working" conflicts with "the helper is invisible in daily use". Opened **Q-066**, written as shown only while n > 0 (C-HLP-20). Respond's landing on the card heading is adopted in `product/v2/flows/answer-claude.md`.

## TR-037 (2026-11-19): CR-V2-06 to CR-V2-08

Status: **not sent** (SendMessage: "No agent named product-owner is reachable"). The main thread relays them. DQ numbers below are the renumbered ones.

**CR-V2-06 · Tray tooltip, menu and status row copy** (TR-037 item 1)
Requirement files: product/v2/copy.md (new C-HLP-21 to C-HLP-28), flows/background-helper.md. Strings (assign final IDs):
- C-HLP-21 tooltip, rest: "Command Center"
- C-HLP-22 tooltip, waiting: "Command Center · ‹n› waiting for you" (n=1: "1 waiting for you")
- C-HLP-23 tooltip, finished while the window was not seen: "Command Center · Claude finished"
- C-HLP-24 menu status row (disabled, first row, only when it has text; highest wins): "‹n› waiting for you" / "Claude finished" / "‹n› Claude sessions working" (n=1: "1 Claude session working"). Pending DQ-014 (Orca has none).
- C-HLP-25 "Open Command Center"; C-HLP-26 "Quit and stop Claude…"; C-HLP-27 "Quit"
- C-HLP-28 macOS tooltip on C-HLP-26: "Also stops every Claude session. Quit alone leaves them working."
Menu order: status row, separator, Open, separator, Quit and stop Claude…, Quit; same on both platforms. Windows: left click opens, right click menu; macOS: click shows the menu. Dock badge: the waiting count, nothing at 0, "99+" above 99.
Why: one term per concept ("waiting for you" as on Home); attention is in words as well as the dot (WCAG 1.4.1). Needs Juan? Only the status row (DQ-014, assumed).

**CR-V2-07 · Quit and stop Claude confirm (C-HLP-18 revised; Q-063 = B)**
Requirement files: product/v2/copy.md C-HLP-18, flows/background-helper.md section 4 and its AC. Proposed: title "Quit and stop Claude?"; body "‹n› Claude sessions stop now, then Command Center quits. Their conversations are kept, and each one continues when you send it a message." (n=1: "1 Claude session stops now, then Command Center quits. Its conversation is kept, and it continues when you send it a message.") plus the C-HLP-7 requests line when requests wait; buttons Cancel and "Stop and quit"; alertdialog, focus on Cancel. With no session working or waiting: no dialog, it quits (DQ-015, assumed; Orca's always-ask body: "No Claude sessions are working. Command Center quits and stops the background helper."). From the tray the window comes forward first (created on macOS if closed) and shows the dialog. Also a button "Quit and stop Claude" in Settings → Machine. Why: says what happens to the app and to Claude. Needs Juan? DQ-015.

**CR-V2-08 · Terminal hint and areas (C-TERM-1)**
Requirement files: product/v2/copy.md C-TERM-1, screens/session-view.md keyboard. Proposed C-TERM-1: "Ctrl+] or Ctrl+[ moves focus out of the terminal" (macOS "Cmd+] or Cmd+["). The same keys move between the areas of the session page (DQ-016, assumed): chat view Header (View switch), Messages, Requests (only while a card waits), Message box; terminal view Header, Terminal. Ctrl+] next, Ctrl+[ previous, both wrap. Accessible name: "Terminal input and output. Press Control plus right bracket or Control plus left bracket to leave." Escape unchanged; Ctrl+[ no longer reaches Claude Code as Escape. Why: WCAG 2.1.2. Needs Juan? No (keys: DQ-012 answered); areas DQ-016.

Also for the product owner: v2 design question numbers changed: DQ-006 → DQ-010, DQ-007 → DQ-011, DQ-008 → DQ-012, DQ-009 → DQ-013. The one-time notice (C-HLP-17, flows/background-helper.md section 1 and AC 9, Banner row in changes-to-v1.md) is removed from the design; those three files are the product owner's to change.

### Product owner's answers to CR-V2-06 to CR-V2-08 (2026-11-19, relayed by the main thread)
- **CR-V2-06: Accepted with changes.** IDs C-HLP-21 to C-HLP-28 as proposed. The waiting number (tooltip, menu row, Dock badge) is Home's header count (C-HOME-1), not "the set the Machine row and sidebar count" (those count working sessions too); the working row uses the C-HLP-2 count. macOS app menu keeps the system's "Quit Command Center" (Apple HIG); Settings button "Quit and stop Claude" without "…". Attention rule confirmed as drawn; finished turns set the dot only, never a count. Status row assumed DQ-014 B. Files: product/v2/copy.md, product/v2/flows/background-helper.md section 5.
- **CR-V2-07: Accepted with changes.** C-HLP-18 as proposed. Added C-HLP-29 "Couldn't stop everything. Try again." (dialog stays, app does not quit), live count in the body, Cancel focus return. No dialog when nothing runs (DQ-015 A, assumed). Files: product/v2/copy.md, product/v2/flows/background-helper.md section 4a, product/v2/changes-to-v1.md.
- **CR-V2-08: Accepted with changes.** C-TERM-1 as proposed (macOS "Cmd+] or Cmd+["). Accessible name split: name C-TERM-4 "Terminal input and output", instructions as description C-TERM-5 (macOS "Command plus…"); please set the TerminalPane that way. Areas as proposed (DQ-016 A, assumed), plus: an area with nothing focusable is skipped; no effect under a dialog; Requests lands on the oldest card's heading. File: product/v2/screens/session-view.md "Moving between areas".
- Notice removal and DQ renumbering applied in product/ (decisions.md 2026-11-19).

## TR-041 and TR-038 (2026-11-21)
**CR-V2-09 · Edit box name matches its visible label (C-CHAT-28) (F-122)**
Requirement files: product/v2/copy.md C-CHAT-28; screens/session-view.md "Screen readers".
Finding: visible caption "Editing message", box name "Edit paused message" / "Edit queued message"; the name lacks the visible words (WCAG 2.5.3).
Proposed change: both "Editing paused message" / "Editing queued message"; the hint stays the description.
Needs Juan? no.
Status: **not sent** (product-owner not reachable, 2026-11-21); the main thread relays it. The design ships with the current wording; one-line change in Composer.
TR-038 and TR-041 themselves needed no change to product/: all their strings are the product owner's.

## TR-044 (2026-11-25)
**CR-V2-10 · Docked card keeps its heading and buttons in view; the conversation keeps a floor (F-135)**
Requirement files: product/v2/screens/session-view.md "Parts, in order of importance" item 1 and AC 12 (new AC 12a).
Finding: item 1 says the dock "scrolls inside when taller" but not what scrolls. As built the whole card scrolls, so Send answers and its reason sit below the fold; with a card docked the conversation shrank to 0 to 32 px (1280 x 700, two questions) and the page overflowed at 360 px.
Proposed change: (1) item 1, after "scrolls inside when taller": "Only the middle of a card scrolls: its heading and its footer (the rule and the buttons, or Send answers and its reason) stay in view. The conversation never shrinks below about three lines (6rem). On a window too short for both, the page scrolls up and down, never sideways, instead of hiding the card or the message box." (2) Keep AC 12 and add AC 12a: "Given a permission card with a long diff on a 1280 x 700 window, then the conversation is at least 96 px tall, the card's heading and Allow once are both visible, and the page does not scroll; given 360 x 700 with the same card, then the page may scroll up and down, the card's buttons are never cut off, and nothing scrolls sideways."
Why: heuristics 1 and 5, WCAG 2.4.11 and 1.4.10; rulings in handoff/v2 design-spec "Docked cards" and "Floors".
Needs Juan? No for the wording; the 360 px trade-off is DQ-020 (assumed A).
Status: **not sent** (product-owner not reachable, 2026-11-25); the main thread relays it.

**CR-V2-09 resend (still not sent).** F-122: the edit box's accessible name ("Edit paused message") does not contain its visible caption ("Editing message"), WCAG 2.5.3. Proposed in the first message: both "Editing paused message" / "Editing queued message". That does not fix it either (the name must contain the caption text "Editing message"). Better, one of: (a) keep the names and change the visible caption to "Edit paused message" / "Edit queued message" (C-CHAT-28 "label"), or (b) keep the caption and name the box "Editing message: paused" / "Editing message: queued". Recommendation (a): the caption then equals the name and the tag already says the kind, so nothing is read twice. The design ships with the current wording; either is a one-line change in Composer.

## 2026-12-13 · Orca look (Q-077 C, Q-090 A). All three: not sent (product owner not reachable, SendMessage "No agent named 'product-owner' is reachable"); main thread to relay.

### CR-V2-11 · Point the look references in `product/` at the Orca handoff
Requirement files: product/README.md, screens/*.md, components/**/*.md (every line that names the CC design system or the redesign mockups), v2/changes-to-v1.md last row.
Finding: the last row of `v2/changes-to-v1.md` already says look references become references to "the designer's Orca-based handoff when it exists". It exists now: `handoff/orca-look/`.
Proposed change: replace "designer's Orca-based handoff when it exists" with "handoff/orca-look/ (README, design-spec, component-map, screen-map)"; no other requirement changes.
Why: one place to look; closes the pending reference.
Needs Juan? no
Answer: pending

### CR-V2-12 · List the Settings rows each chat-parity item owns
Requirement files: product/chat-parity/usage-mcp-session.md, composer.md, queue-viewport-media.md, transcript.md
Finding: Orca's Settings → Chat → Behavior also holds inline visuals, link previews, spellcheck/autocorrect and follow-up (queue) behaviour (`settings/chat/`, en.json `usageLimitContinue…`, `inlineVisuals…`, `linkPreviews…`, `composerSpellcheck…`, `followUpBehaviorCopy`). Only auto-continue (CP-75) names a setting. I designed only that row.
Proposed change: for each CP item that has a setting in Orca, add one line "Setting: ‹title›, default ‹on/off›, in Settings → Chat → Behavior" (or "none").
Why: the Chat pane is built from this list; unlisted rows would be missed or invented.
Needs Juan? no, unless a default is a real choice (then it becomes a question)
Answer: pending

### CR-V2-13 · CP-46: voice cleanup, vocabulary and words are not in scope
Requirement files: product/chat-parity/composer.md (CP-46), inventory.md
Finding: Orca's Settings → Voice also has Voice cleanup (rewrites the transcript through a model, consent dialog), Vocabulary and Words (`settings/voice/VoiceCleanupSettings.tsx`, `VoiceWordsSettings.tsx`, `VoiceVocabularySetting.tsx`). CP-46 does not list them; AC 4 covers audio, not text.
Proposed change: add to CP-46 Deltas "Not in scope: voice cleanup, vocabulary, words." and AC 5 listing the rows Settings → Voice shows (Dictation mode and shortcut; Input microphone and test; speech model download, language, stop after silence, keep loaded, use GPU; the OpenAI-compatible service).
Why: keeps to Q-085 A and Q-091 A; no transcript text goes to a model without a decision.
Needs Juan? no (if rejected, it becomes a question)
Answer: pending
