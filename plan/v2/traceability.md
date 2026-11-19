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
| R-CL-15 | sessions not linked to a task (LATER) | partly in v2: project sessions not tied to a task (pending TR-035 item 2) | Juan 2026-11-18 | T16.05 |
| R-CL-20, R-CL-21, R-CL-22 | follow sessions from Claude's files every 3 s | in-app sessions follow the SDK stream (chat) or hooks (terminal); the file follower stays for sessions the app does not own | ADR-014, ADR-015 | T15.06, T17.03 |
| R-CL-23 | `[NEEDS INPUT]` marker or `?` | pending permission or question card = Waiting; end-of-turn `?` rule kept (pending TR-035 item 3); the marker only for old runs | ADR-014 | T15.05, T15.06, T18.01 |
| R-CL-25 | notify when waiting or finished | unchanged, plus permission requests | T15.06 | T15.06, T16.03 |
| R-CL-27 | hooks | unchanged events; used for terminal status | ADR-015 | T14.06, T17.03 |
| R-CL-30 | Open conversation / Respond | opens the in-app session (on the pending card) | Juan | T16.03 |
| R-CL-31 | Open in Claude (desktop or terminal) | Removed (TQ-009 = A, TQ-014 = A); replaced by the chat and terminal views | ADR-018 | T18.03, T18.04 |
| R-CL-33 | conversation from the transcript in the drawer | the chat view's history (same reader) | ADR-014 | T15.07, T16.02 |
| R-CL-34 | stop a background run | Stop interrupts the turn; closing stops the process; quitting the app does not (TQ-012 = B) | ADR-014 | T15.04, T18.01 |
| R-CL-40 | explicit permission mode for background runs | every session has an explicit mode (Ask, Accept edits, Auto, Plan; no bypass: TQ-016 = A) | ADR-014 | T15.04, T16.06 |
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
| R-CL-51 | MUST | Permission requests and Claude's questions are held until answered, shown as cards, answered with allow once, always allow (when offered), deny with a note, or question answers including free text | T15.05, T16.03 |
| R-CL-52 | MUST | Terminal view runs the real `claude` CLI in a pseudo-terminal in the background helper, streamed to the app over a guarded WebSocket, keeps 1 MB of output for reconnecting, and follows status through hooks | T17.01, T17.02, T17.03 |
| R-CL-53 | MUST | A session switches between chat and terminal on the same Claude session id; only one process owns a session at a time | T15.04, T17.04 |
| R-CL-54 | MUST | Sessions can be opened from a task, a project or a general conversation | T15.01, T16.04, T16.05 |
| R-CL-55 | MUST | Settings → Machine shows the installed Claude Code version and warns when it is older than the app needs | T15.02 |
| R-CL-56 | SHOULD | Idle chat processes close after 10 minutes and resume on the next message | T15.04 |
| R-CL-57 | MUST | Messages sent while Claude works are queued and delivered in order; Stop interrupts a turn | T15.04, T16.02 |

## Screens, flows and components
New and changed screens, flows and components come from TR-035 and TR-036 (not answered). When they land, this file gets a table per `handoff/traceability.md` row, the same way as v1's `plan/traceability.md`. Expected: chat view, permission card, question card, composer, session header, terminal pane, project sessions list, general conversations entry (new); start-task-with-claude, answer-claude, general-task-conversation (changed flows); Settings → Machine and Claude (changed); task drawer and TaskCard actions (changed).

## Unchanged v1 areas
Projects (R-PROJ-*, except R-PROJ-4's dialog), tasks and boards (R-TASK-*, drag is a hard requirement and every v2 ticket re-checks it), Weekly sync (R-NB-*), calendar (R-MEET-1), command bar (R-CMD-1), accessibility (R-Q-5) and verify (R-Q-6) carry over unchanged; their v1 tests run in every v2 ticket's `npm run verify`.
