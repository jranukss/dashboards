# Session page (chat and terminal)

- **Route:** `/sessions/:id` (assumed, DQ-010). The URL names the session; a link reopens it in its saved view.
- **Artboards (canvas page Redesign):** "App · Session · Chat, Claude working"; "Chat, waiting for a permission" and its dark twin; "Chat, Claude has questions"; "Session · Terminal"; "Terminal pane states and colours"; "Session · Chat · 360px"; "Session · Terminal · 360px". Component states: page "UI parts", "Session components" (light and dark).
- **Requirements:** `product/v2/screens/session-view.md` (AC 1 to 8), `flows/answer-claude.md`, `flows/switch-view.md`, `sessions.md`, TR-036 items 1 to 7; copy IDs C-CHAT, C-PERM, C-Q, C-PLAN, C-ASK, C-SW, C-TERM, C-SES.

## Components in order (chat view)
1. **AppShell** + Sidebar. The active item is the owner: the project (task and project sessions) or "General conversations".
2. **SessionHeader**: crumbs (project with colour dot, then Claude sessions tab for a project session, or Task link for a task session, or General), title (h1 with pen), View (Chat | Terminal), menu, then state badge, activity, folder (mono, ellipsis).
3. **SessionLog**, oldest first, kept to the most recent part with older turns loaded on scroll:
   - `SessionNote divider` (C-CHAT-4) above history read from a transcript;
   - `ChatMessage you` (right bubble, wraps, keeps line breaks);
   - `ChatMessage claude variant="plain"` with `Prose` and `CodeBlock`; `streaming` while text arrives;
   - `ActivityGroup` between messages (thinking is a collapsed row inside it);
   - `SessionNote result` after each turn (C-CHAT-3, duration only);
   - answered cards as one-line receipts;
   - `SessionNote error` and `stopped` rows;
   - last line: "Claude is working · ‹activity› ‹elapsed›" or "Waiting for you".
4. **Dock** (`.cc-session__dock`): pending PermissionCard or QuestionCard, oldest first, one card per request. Absent when nothing waits. Each card's heading and footer stay in view while its middle scrolls (TR-044; `design-spec.md` Layout, floors).
5. **Composer**: the paused line (Resume, Remove all), paused rows then queued rows (Edit in place), optional reason, box, pills, Stop and Send. Canvas: parts "Composer · paused and queued" (light and dark).

Terminal view replaces 3 to 5 with **TerminalPane** at full width (`.cc-session__term`).

## Data each part needs
| Part | Data |
| --- | --- |
| Header | title, owner (task, project, general) with names and links, state, activity line, folder path (full path in `title`), view, whether Claude works, project archived |
| Log | transcript items normalised to you / claude / activity / result / error; live stream; elapsed since the turn started; status sentences |
| Cards | request id, tool name, label, C-ASK line, command or path or diff (up to 220px), the rule Claude offers and where it is saved, the questions with options |
| Composer | draft text (kept per session during the app run), mode, model list and current model, queued messages, **paused messages** (text, failed-send reason, busy), the **row being edited** (kept per session during the app run), the C-CHAT-33 note, disabled reason |
| Terminal | WebSocket output and input, exit code, helper connection state |

## States and triggers
| State | Trigger | What shows |
| --- | --- | --- |
| Loading | opening an existing session | header at once; log shows skeleton lines until history arrives |
| New, empty | New session, New conversation | empty log, composer focused, title "New session" (C-SES-7) |
| Starting | process starting (under 10 s) | working line "Claude is working" |
| Working | a turn runs | streaming text, working line, Stop beside Queue message |
| Waiting | pending request | docked card(s) with heading and footer pinned; log line "Waiting for you"; composer hint; typed message queues |
| Idle | turn ended | result line; composer ready |
| Stopped | Stop, helper stop, archive | stopped row with its reason; composer ready |
| Error | send or stream failure | error row; Try again only if Claude never got the message |
| Paused | Stop, error, usage limit, failed send, crash, archive, Stop and switch | the paused line and rows above the box; Send, Edit, Remove, Resume, Remove all; lifts when a turn starts in the chat (rows turn Queued in place) |
| Editing a row | Edit on a paused or queued row | in-place box with Save and Cancel; Resume, Remove all and other Edit off with C-CHAT-30 |
| Too late | Edit on a queued message Claude just took | no box; C-CHAT-33 as `note` for 5 s and once in the status region; focus to the message box |
| Reconnecting | helper unreachable | Banner C-HLP-15; Send and card buttons disabled with C-CHAT-15; history stays |
| Read-only | archived project | history only; composer disabled with C-SES-11; no Stop, switch or card buttons |
| Transcript gone | no transcript | C-CHAT-18 |
| Switching | Chat to Terminal or back | composer disabled with C-CHAT-17; confirm first when a turn runs or a request waits |
| Terminal: connecting, live, exited, reconnecting, failed | process and helper state | see TerminalPane |

## Responsive
- 1100 and up: sidebar plus page; the chat column (800px) is centred in the page.
- 768 to 1099: same, no centring room needed.
- Under 768: top bar replaces the sidebar; header title wraps (ellipsis is not used on the title); View fills the width under 640; composer buttons fill the row under 480; docked card keeps 60% max height (520px at most) and scrolls its middle only.
- **Short windows (TR-044, BUG-111):** the log keeps 6rem and a card keeps 15rem (20rem under 480px). When the header, the log's floor, the card's floor and the composer do not fit, the page scrolls vertically (never sideways) and nothing is hidden. Canvas: "App · Session · docked card in a 1280 × 700 window" shows the pinned footer; "App · Session · Chat · 360px" shows the narrow card. No auto-scroll when a card arrives: the header badge says "Waiting for you" and Respond focuses the heading. DQ-020 (assumed A) asks whether Juan wants the header and composer to compact at 360 instead.
- 360px: no page-level sideways scroll; code, diffs, tables and the terminal scroll inside their own boxes.

## Keyboard path
Skip link, sidebar, header links, title, pen, View, menu, log, docked card (heading, command or diff, note link, Allow once, Always allow, Deny; or the questions, Send answers), composer (Resume, Remove all, each row's Send, Edit, Remove; the box, mode pill, model pill, Stop, Send). Respond from Home lands on the oldest pending card's heading. Ctrl+] and Ctrl+[ (Cmd on a Mac) move between the areas Header (View switch), Messages, Requests (only while a card waits) and Message box in the chat view, and Header and Terminal in the terminal view; both wrap, and they work from the terminal too (DQ-012, area list assumed in DQ-016; `design-spec.md` "Focus and keyboard"). Escape never leaves or stops anything.

## Announcements
One sentence per event into the log's status region: turn started ("Claude is working"), turn finished, a request ("Run npm test?" or "Claude has 2 questions for you"), stopped (the stopped row's text). Streaming text is not announced word by word; a finished Claude message is announced once.
