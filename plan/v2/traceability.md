# v2 traceability and REQUIREMENTS.md changes

`REQUIREMENTS.md` describes v1 and stays as it is until v1's T13.05 is done. When v2 starts (first v2 ticket claimed), the tech lead applies the changes below to `REQUIREMENTS.md` in one commit, logs it in `plan/decisions.md`, and keeps IDs stable (removed ones are marked "Removed (date, reason)"). Juan answered TQ-009 to TQ-016 on 2026-11-18 (TQ-017, TQ-018 applied with the recommendation); the rows below follow those answers.

## Changed requirements

| ID | v1 | v2 change | Source | Tickets |
| --- | --- | --- | --- | --- |
| R-RUN-1 | local web app, API in the same Node process, `npm start` | an Electron desktop app (electron-vite, React); the API runs in the background helper (the app's executable as Node, ADR-020); daily use is the installed app; the browser build is the test harness only (TQ-010 = A) | Juan 2026-11-18; ADR-013, ADR-020 | T14.02, T14.03, T20.01, T19.04 |
| R-RUN-2 | 127.0.0.1 guard | unchanged for the helper's HTTP server, and applied to the terminal WebSocket upgrade; adds: renderer sandboxed with contextIsolation, no Node in the page, navigation locked, the one IPC call (`pickFolder`) checked against our origin, the control pipe per user | ADR-013, ADR-020 | T14.02, T14.05, T17.01, T20.01 |
| R-RUN-3 | Windows first, macOS LATER | Windows and macOS are MUST (Windows installer, Mac `.dmg`); Linux stays LATER | Juan 2026-11-18 | T14.08, T19.01, T19.02 |
| R-RUN-4 | Node version check | applies to the browser harness only; the app ships its own runtime | ADR-013 | T14.02 |
| R-RUN-5 | processes started | adds node-pty for `claude` and the helper process; removes the opener for deep links, `wt.exe`, cmd and the PowerShell folder picker in the app (TQ-009 = A, TQ-014 = A) | ADR-015, ADR-018 | T17.01, T18.03, T18.04 |
| R-OS-2 | desktop app data folder | Removed (TQ-009 = A: no desktop records read) | ADR-018 | T18.03 |
| R-OS-3 | find `claude` | adds: on macOS main reads the login shell's `PATH` once at start and passes it to the helper | ADR-017 | T14.08 |
| R-OS-20, R-OS-21, R-OS-23 | OS opener | unchanged, in the helper (`rundll32`, `open`); links from the page go through Electron `shell.openExternal` | ADR-013 | T14.02, T14.05 |
| R-OS-24 | `claude://code/new` | Removed (TQ-009 = A) | ADR-018 | T18.03 |
| R-OS-30 to R-OS-34, R-OS-41 | external terminal, window focus | Removed (TQ-014 = A: in-app terminal) | ADR-018 | T18.04 |
| R-OS-42 | children it can stop | changed: Claude processes are owned by the background helper and keep running when the app quits (TQ-012 = B); stopping the helper stops every owned tree; an orphan sweep runs at helper start | ADR-014, ADR-020 | T15.02, T20.02, T20.03 |
| R-DATA-1 | `data/` beside the app | the app's user-data folder, `CC_DATA` override, one-time copy of v1's data, v1 untouched (TQ-011 = A); only the helper writes it | ADR-013 | T14.04 |
| R-DATA-2 | never write Claude's files (hooks exception) | unchanged; the hook command now runs the app executable as Node | ADR-009, T14.06 | T14.06 |
| R-PROJ-4 | native folder dialog (PowerShell) | Electron `dialog.showOpenDialog` on both OSes, through the preload's `pickFolder` | ADR-013 | T14.05 |
| R-CL-1, R-CL-2 | Start in Claude, task as prompt | starts an in-app session (chat by default) | Juan 2026-11-18 | T16.04 |
| R-CL-3 | desktop default, background from More options | in-app session; More options chooses Chat, Terminal or Don't open (TQ-009 = A, TQ-013 = A) | Juan; ADR-018 | T16.04, T18.01 |
| R-CL-4, R-CL-5, R-CL-11 | desktop launch wording, no timeout, desktop linking | Removed (TQ-009 = A) | ADR-018 | T18.03 |
| R-CL-10, R-CL-12 | link by chosen session id, stored on the task | sessions are records (schema v5); the task points at its session | ADR-016 | T15.01 |
| R-CL-15 | sessions not linked to a task (LATER) | partly in v2: project sessions on the project's Claude sessions tab and free-standing general conversations (Q-055 C, Q-056 A assumed); turning a session into a task stays out (Q-060 A assumed) | Juan 2026-11-18; product/v2 (TR-035) | T16.05, T16.12, T16.13 |
| R-CL-20, R-CL-21, R-CL-22 | follow sessions from Claude's files every 3 s | in-app sessions follow the SDK stream (chat) or hooks (terminal); the file follower stays for sessions the app does not own | ADR-014, ADR-015 | T15.06, T17.03 |
| R-CL-23 | `[NEEDS INPUT]` marker or `?` | pending permission, question or plan card = Waiting, with the per-tool question line C-ASK-*; end-of-turn `?` rule kept (product owner, TR-035 item 3); the marker only for old runs | ADR-014; product/v2/sessions.md rules 6, 7 | T15.05, T15.06, T18.01 |
| R-CL-25 | notify when waiting or finished | unchanged, plus permission and plan requests and sessions without a task (Q-057 A assumed); never for the session Juan is looking at in the focused window | product/v2/sessions.md rules 18, 19 | T15.06, T16.03, T16.23, T18.05 (stored switch gates notifications in the app, BUG-095), T20.10 |
| R-CL-27 | hooks | unchanged events; used for terminal status | ADR-015 | T14.06, T17.03 |
| R-CL-30 | Open conversation / Respond | opens the session page `/sessions/:id`; Respond focuses the oldest docked card's heading | Juan; product/v2/flows/answer-claude.md | T16.03, T16.14 |
| R-CL-31 | Open in Claude (desktop or terminal) | Removed (TQ-009 = A, TQ-014 = A); replaced by the chat and terminal views | ADR-018 | T18.03, T18.04 |
| R-CL-33 | conversation from the transcript in the drawer | the chat view's history (same reader) | ADR-014 | T15.07, T16.02, T16.19 |
| R-CL-34 | stop a background run | Stop interrupts the turn ("Stopped by you", Waiting for you); **closing a view never stops Claude**; quitting the app does not (TQ-012 = B); archive and delete stop working or waiting sessions; Stop and switch records no "Stopped by you". Corrected 2026-11-19: the earlier "closing stops the process" contradicted product rule 12 | ADR-014; product/v2/sessions.md rules 12, 13, 21, 23 | T15.04, T15.08, T16.02, T17.04, T18.01 |
| R-CL-40 | explicit permission mode for background runs | every session has an explicit mode (Ask, Accept edits, Auto, Plan; no bypass: TQ-016 = A); default = the project's (Accept edits, or Auto when turned on, renamed "Start Claude in Auto mode") | ADR-014; product/v2/sessions.md rule 26 | T15.04, T16.04, T16.06, T18.05 |
| R-CL-41 | general conversations read-only | unchanged rule, run as chat sessions | ADR-014 | T15.04, T18.02 |
| R-CL-42 | strip parent markers | plus API-key variables (TQ-017 = A) | ADR-014 | T15.02 |
| R-CL-43 | deep links are fragile, fall back | Removed (TQ-009 = A) | ADR-018 | T18.03 |
| R-Q-2 | Playwright: drag, Move menu, Add task, background loop | adds the app runner (`npm run e2e:app`) and chat flows on the fake SDK | ADR-011, architecture §7 | T14.03, T15.03 |
| R-Q-3 | never test on real data | also covers the Electron process and the SDK (fake SDK) | architecture §7 | T14.03, T15.03 |

## New requirements (IDs to add)

| ID | Level | Requirement | Tickets |
| --- | --- | --- | --- |
| R-APP-1 | MUST | One app instance per machine; a second launch focuses the first window | T14.02 |
| R-APP-2 | MUST | Windows installer (NSIS, per-user, unsigned, stops the helper before replacing files) and macOS arm64 `.dmg` (ad-hoc signed, built on the Mac; TQ-015 = A); no auto-update | T14.07, T20.03, T19.01, T19.02 |
| R-APP-3 | MUST | macOS application menu so standard editing shortcuts work | T14.08 |
| R-APP-4 | MUST | Claude sessions keep running after the app quits, owned by one background helper per user that the app starts or adopts; reopening the app shows them where they are (TQ-012 = B) | T20.01, T20.04 |
| R-APP-5 | MUST | The helper leaves no orphan processes: a crash is recovered (restart while the app is open, at most 3 in 60 s) and orphans are stopped at its next start | T20.02 |
| R-APP-6 | MUST | The helper can be stopped from Settings → Machine and by the installers; a different app version never silently uses an old helper; with no window and no Claude process it exits after 10 minutes | T20.01, T20.03 |
| R-CL-50 | MUST | Chat view runs the Agent SDK on the user's installed `claude` (`pathToClaudeCodeExecutable`), with the user's own login and settings; the SDK's bundled binary is not shipped | T15.02, T15.04 |
| R-CL-51 | MUST | Permission requests and Claude's questions are held until answered, shown as cards, answered with allow once, always allow (when offered), deny with a note, or question answers including free text | T15.05, T15.09, T16.03 |
| R-CL-52 | MUST | Terminal view runs the real `claude` CLI in a pseudo-terminal in the background helper, streamed to the app over a guarded WebSocket, keeps 1 MB of output for reconnecting, and follows status through hooks | T17.01, T17.02, T17.03 |
| R-CL-53 | MUST | A session switches between chat and terminal on the same Claude session id; only one process owns a session at a time | T15.04, T17.04 |
| R-CL-54 | MUST | Sessions can be opened from a task, a project or a general conversation | T15.01, T16.04, T16.05 |
| R-CL-55 | MUST | Settings → Machine shows the installed Claude Code version and warns when it is older than the app needs | T15.02 |
| R-CL-56 | SHOULD | Idle chat processes close after 10 minutes and resume on the next message | T15.04 |
| R-CL-57 | MUST | Messages sent while Claude works are queued and delivered in order; Stop interrupts a turn; after Stop, an error, a usage limit, a failed send, a crash or an archive the queue pauses (Juan's Q-069 C, 2026-11-20) | T15.04, T15.06, T15.10, T15.07, T16.02, T16.15, T16.16, T16.17 |
| R-APP-7 | MUST | When the helper cannot start, keeps stopping or cannot be told apart, the window shows a page served by the app itself with Try again and Copy log path | T20.01, T20.02, T20.05 |
| R-APP-8 | MUST | Quit and stop Claude: one command (tray, app menu, Settings → Machine) that stops every Claude session and the helper and quits, after a confirm when sessions work or wait; if a process will not stop within 10 s the app stays open with an error (Q-063 = B, Juan 2026-11-19; TR-037) | T20.06, T20.08 |
| R-APP-9 | MUST | While the app runs it has a tray (Windows) or menu bar (macOS) icon with Open, Quit and stop Claude, Quit; it shows attention while anything waits on Juan (Home's header count) or a turn finished unseen; macOS Dock badge; closing the window quits on Windows and keeps the app on macOS (TQ-019 = C, TQ-022 = B, Juan 2026-11-19; ADR-021) | T14.07, T20.08, T20.09, T20.10 |
| R-APP-10 | MUST | On the session page Ctrl+] / Ctrl+[ (Cmd on macOS) move focus to the next / previous area, including out of the terminal, so the terminal is never a keyboard trap (DQ-012, Juan 2026-11-19; areas DQ-016 A assumed; WCAG 2.1.2) | T16.02, T16.03, T17.02, T17.04 |

## Screens, flows and components (from `product/v2/` and `handoff/v2/`, answered 2026-11-19)

Juan answered Q-055 to Q-066, DQ-010 to DQ-013 (the designer's v2 questions, numbered DQ-006 to DQ-009 before 2026-11-19), TQ-019 to TQ-022 on 2026-11-19. Still assumed pending Juan: DQ-014 B, DQ-016 A, DQ-017 A, DQ-018 A, DQ-019 A, DQ-020 A, DQ-021 A (`open-questions.md`). DQ-015 decided by Juan 2026-11-25 (Orca's way: Quit and stop Claude always asks; T20.06, T20.08).

### Design-system components (`handoff/v2/components.md`)
| Component | Level | Ticket |
| --- | --- | --- |
| tokens `chat-width`, 21 `term-*`; icons `lock`, `file`, `arrowDown`, `question` | tokens | T16.01 |
| Choice, SessionBadge, Prose, CodeBlock | atoms, molecule | T16.01 |
| ActivityGroup, SessionNote, SessionRow; ChatMessage `plain` and `streaming` (changed) | molecules | T16.07 |
| PermissionCard (incl. plan), QuestionCard | organisms | T16.08; docked head, scrolling middle and foot (TR-044, 855a25a) T16.22 |
| Composer, SessionHeader, SessionLog | organisms | T16.09; Composer paused and queued rows (TR-041, 5963884) T16.15; SessionLog floor and New messages placement (TR-044, 855a25a) T16.22 |
| Menu (changed: radio items, `desc`, `placement="up"`, focus pattern; v1 Move menu re-checked; v2 only, TQ-020) | molecule | T16.10 |
| TerminalPane (changed by TR-037: `leaveKey` default "Ctrl+] or Ctrl+["; name C-TERM-4 plus description C-TERM-5, TR-038), StartupNotice; AttentionPanel `kind` and `countLabel` (changed) | organisms | T16.11 |
| Banner (no API change; new uses: update banner, reconnecting text; no one-time notice, Q-062 A) | organism | T20.02, T20.03 |
| Tray icon, attention icon: 8 files in `handoff/v2/tray/` (Windows `.ico`, macOS template and light/dark attention PNGs; not React components; DQ-017 A assumed) | assets | T14.07 (ship), T20.08, T20.09 |
| Dialog: Quit and stop Claude confirm (alertdialog, danger "Stop and quit"; no API change) | organism | T20.06 |
| Banner: no one-time helper notice (removed, Q-062 A) | organism | none (T20.07 AC 3 checks it is absent) |
| Segmented (View: Chat · Terminal; no API change) | molecule | T16.09, T17.04 |
| TaskCard (no API change; C-ASK lines, stopped reasons) | molecule | T15.06, T16.03 |
| MachineRow (designer's open item 14) | not built: Settings rows stay markup as in v1 | T20.02 |

### Screens (`handoff/v2/screens/`, `product/v2/screens/session-view.md`)
| Screen or part | Ticket |
| --- | --- |
| Session page `/sessions/:id`: header, log, composer, states (DQ-010 A) | T16.02 |
| Moving between areas: Ctrl+] / Ctrl+[ (DQ-012; areas DQ-016 A assumed; session-view.md AC 13 to AC 16) | T16.02 (module, chat areas), T16.03 (Requests), T17.02 (Terminal), T17.04 (after a switch) |
| Docked cards and receipts (DQ-011 A) | T16.03 |
| Paused messages (Q-067 D, Q-068 A, Q-069 C, Q-070 A, Q-071 B, Q-072 A, Q-073 B, Juan; TR-040 A and A; Q-074 A and Q-075 A assumed; session-view.md AC 17 to AC 41; C-CHAT-2, C-CHAT-24 to C-CHAT-34, C-SW-6) | T15.10 (manager: pause, lift, Remove all, idle exit), T15.07 (routes, `removed` and `pauseLifted` items), T15.11 (queued edit hold, 2-minute lapse), T16.15 (Composer rows, TR-041 designed 5963884), T16.16 (Send, Remove, Resume, Remove all, lift announcement), T16.17 (Edit on paused and queued rows); T17.04 (Stop and switch pauses, C-SW-6, terminal turns do not lift) |
| Prompt text Juan approves (BUG-087 to BUG-090; CR15.09-01, CR15.09-02) | T15.09 (done), T15.12 (invisible-only answers refused, first line capped), T16.03 (shows the input as given) |
| Code review carry-overs (CR15.06-01 to -03, CR20.01-01 to -03) | T15.07 (CR15.06-01, close ends app sessions), T15.10 (CR15.06-02, -03), T20.02 (CR20.01-01, pid reuse), T20.03 (CR20.01-02, pipe permissions; ADR-020), T17.01 (CR20.01-03, token in the header) |
| Composer pills | T16.06 |
| Title editing, Delete session (Q-061 A) | T16.13 |
| Terminal view (DQ-012 = Ctrl+] / Ctrl+[, DQ-013 A, TQ-021 A; Juan 2026-11-19) | T17.02, T17.04 |
| Chat \| Terminal switch and its confirm | T17.04 |
| Project tab "Claude sessions" (Q-055 C) | T16.05 |
| General conversations page and sidebar item (Q-056 A) | T16.12 |
| General task drawer: one session row (C-SES-18) | T18.02 |
| Home: Waiting rows with tags, owner lines, header and panel counts (Q-057 A, Q-065 A) | T16.14 |
| Task card and drawer: Open conversation / Respond into the session; no desktop or terminal actions | T16.04, T18.03, T18.04 |
| More options (Prompt, Permissions, Model, Opens in; Q-058 A) | T16.04 |
| Settings → Machine: Claude Code version | T15.02 |
| Settings → Machine: data folder copy line | T14.04 |
| Settings → Machine: helper row, Copy path, Stop background helper and confirm | T20.02, T20.03 |
| Settings → Machine: Quit and stop Claude button (between Stop background helper and Copy path) and its confirm C-HLP-18, failure C-HLP-29 | T20.06 (T18.05 regression) |
| Settings: no Opening things, Notifications On/Off, C-SET-5; Context: "Start Claude in Auto mode" | T18.05 |
| Update banner and Restart now confirm | T20.03 |
| Reconnecting banner (C-HLP-15) | T20.02 |
| Whole-window helper pages (C-HLP-12 to C-HLP-14) | T20.05 |
| Sidebar helper line (Q-066 C) | T20.07 |
| Tray and quit (`handoff/v2/screens/tray-and-quit.md`, artboard "App · Tray and quit"): icon, menu Open, Quit and stop Claude…, Quit (C-HLP-21, C-HLP-25 to C-HLP-28); closing the window quits on Windows, keeps running on macOS (TQ-019 C, TQ-022 B); background-helper.md AC 18, AC 19, AC 23, AC 25 | T20.08 |
| Tray attention icon, tooltip C-HLP-22/23, status row C-HLP-24 (DQ-014 B assumed), macOS Dock badge; waiting = Home's header count; background-helper.md AC 20 to AC 22, AC 24 | T20.09 (count from T16.14) |
| macOS notifications while the app runs windowless (C-NOTE-1 to C-NOTE-4; background-helper.md AC 3) | T20.10 |
| Quit and stop Claude from every entry point (background-helper.md §4a, AC 15 to AC 17, AC 26) | T20.06, T20.08 |
| Archive and delete dialogs' sessions line (Q-059 A) | T15.08 |

### Flows (`product/v2/flows/`)
| Flow | Tickets |
| --- | --- |
| start-in-claude.md (one click, More options, Don't open, Add task, command bar) | T16.04, T18.01 |
| answer-claude.md (permission, question, plan; Respond; toasts and notifications) | T15.05, T15.06, T16.03, T16.14 |
| project-and-general-sessions.md (project tab, general conversations, rename, delete) | T16.05, T16.12, T16.13, T16.18, T18.02 |
| switch-view.md | T17.04 |
| background-helper.md (quit and reopen, Machine row, Stop, failures, updates, Quit and stop Claude, tray) | T20.01 to T20.10 |
| sessions.md rules 21 to 23 (archive, delete) | T15.08 |
| sessions.md rule 2 (follow `/clear` in the terminal, Should) | T17.03 AC 8 |

### Not built in v2 (with the decision)
| Item | Decision |
| --- | --- |
| Session to task (R-CL-15 rest) | Won't for v2 (Q-060 A, assumed) |
| Alerts after the app quits (on Windows that includes closing the window) | none, as in Orca (TQ-022 = B, ADR-021); macOS windowless: T20.10 |
| One-time "Claude keeps working" notice | not built (Q-062 A, Juan 2026-11-19) |
| Launch at login | not built (ADR-021: after a reboot the helper and sessions are gone) |
| xterm screen-reader mode | off; the chat view is the accessible alternative (TQ-021 = A, Juan 2026-11-19) |
| Skeleton states drawn for lists and log | specified, not drawn (designer's open item 15); built from v1 Skeleton |

## Unchanged v1 areas
Projects (R-PROJ-*, except R-PROJ-4's dialog), tasks and boards (R-TASK-*, drag is a hard requirement and every v2 ticket re-checks it), Weekly sync (R-NB-*), calendar (R-MEET-1), command bar (R-CMD-1), accessibility (R-Q-5) and verify (R-Q-6) carry over unchanged; their v1 tests run in every v2 ticket's `npm run verify`.

## E21 · Claude accounts per project, with usage limits (2026-12-13)
New requirement lines (text in `epics/E21-claude-accounts/README.md`; written into `REQUIREMENTS.md` by the tech lead when T21.01 starts). R-OS-1 is amended: "the Claude homes" = System default plus each account home.

| Requirement | Tickets |
| --- | --- |
| R-ACC-1 System default untouched, fixed | T21.01, T21.03 (AC 8), T21.06, T21.09, T21.10 |
| R-ACC-2 one home per account, routed by `CLAUDE_CONFIG_DIR` | T21.01, T21.03, T21.05 |
| R-ACC-3 account per project, global default | T21.01, T21.06, T21.07 |
| R-ACC-4 session bound to its account; removed falls back | T21.01, T21.03, T21.08 |
| R-ACC-5 hooks in every home; events mapped through the record | T21.04 |
| R-ACC-6 reads across homes (R-OS-1 amended) | T21.02, T21.04 |
| R-ACC-7 no duplicates; no removal while working or waiting | T21.05, T21.06 |
| R-ACC-8 signed out blocks; no silent move | T21.03, T21.07, T21.08 |
| R-ACC-9 a credential read only for the usage request, in memory (TQ-035 = C) | T21.01, T21.05, T21.12, T21.09 |
| R-ACC-10 usage per account the Orca way (endpoint, cadence, proxy) | T21.12, T21.13, T21.09, T21.10 |
| R-ACC-11 unavailable or stale usage shown as such | T21.12, T21.13 |
| Juan's real-account acceptance before the release | T21.10 (Windows), T21.09 (macOS); then T19.01, T19.03 |
