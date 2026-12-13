# Command Center v2: product requirements

v2 moves Command Center into a desktop app and runs Claude Code inside it: a chat view by default and a terminal view on the same session, opened from a task, a project or a general conversation, with permission, question and plan cards. A background helper keeps sessions running after the app quits. There is no Claude desktop hand-off and no external terminal.

This folder holds only what v2 adds or changes. Everything else in `product/` (projects, boards and drag, Home, Due dates, Weekly sync, the command bar, Settings' other sections) carries over unchanged. Where v2 changes a v1 file, `changes-to-v1.md` says how; until v2 starts, those v1 files stay as the v1 record.

Written 2026-11-18 as the answer to the tech lead's TR-035 (`plan/v2/requests.md`). The layout and look come from the ux-designer's answer to TR-036.

## Settled for v2 (Juan, 2026-11-18; never reopen)
- Electron desktop app; the browser build is only the test harness (TQ-010 A). Data in the app's own folder, with a one-time copy of v1's data; v1 untouched (TQ-011 A).
- Claude Code runs in the app: chat view (default) and terminal view, switchable on the same session, from a task, a project or a general conversation.
- Claude desktop hand-off removed; linked tasks keep their history and continue in the app (TQ-009 A).
- Sessions keep running after the app quits, in a background helper (TQ-012 B).
- "In the background" is an in-app session that is not opened (TQ-013 A).
- External terminal removed (TQ-014 A).
- Apple Silicon `.dmg` (TQ-015 A).
- Permission modes Ask, Accept edits, Auto, Plan (TQ-016 A); **Full access** added to the chat's permission picker on 2026-12-13 (Q-079 B, Juan), which reverses TQ-016 A's "never skip all permissions" (only in that picker, Q-093 A; `../chat-parity/composer.md` CP-48).
- Always Juan's own Claude login (TQ-017 A). v2 branch from v1 after T13.05 (TQ-018 A).
- A tray icon like Orca's while the app runs, with an attention image when a session waits (TQ-019 = C, 2026-11-19). Windows: closing the window quits the app; macOS: the app stays in the menu bar and the Dock (TQ-022 = B). No one-time "Claude keeps working" notice (Q-062 = A). **Quit and stop Claude** with a confirm (Q-063 = B). Ctrl+] / Ctrl+[ (Cmd on macOS) move between the session page's areas and out of the terminal (DQ-012). Juan, 2026-11-19.
- Every v1 settled decision still holds unless a line above replaces it (drag must never regress; one next action per card; five statuses; no owner; projects are folders).

## Files
| File | What it covers | Status |
| --- | --- | --- |
| `sessions.md` | What a session is, ownership, status rules, closing and stopping, noise, archive and delete, defaults, states | reviewed; Q-055 to Q-061 assumed (main thread, 2026-11-19), pending Juan |
| `flows/start-in-claude.md` | Start in Claude, More options, Don't open, other triggers | reviewed (Q-058 assumed) |
| `flows/answer-claude.md` | Permission, question and plan cards; Respond; toasts and notifications | reviewed (Q-057 affects step 2) |
| `flows/project-and-general-sessions.md` | Project sessions, their tab, general conversations | reviewed (Q-055 C, Q-056 A, Q-057 A assumed; CR-V2-04) |
| `flows/switch-view.md` | Chat ⇄ terminal and its confirm | reviewed |
| `flows/background-helper.md` | Close, quit and reopen per platform, Settings → Machine row, Stop, failures, updates, Quit and stop Claude, the tray icon | reviewed (TR-037, CR-V2-06, CR-V2-07; DQ-014, DQ-015, DQ-017 assumed) |
| `screens/session-view.md` | Product rules for the session page: chat, docked cards, composer, header, terminal pane, area keys | reviewed (Q-064, DQ-010, DQ-011, DQ-013, DQ-016 assumed; DQ-012 answered; CR-V2-02, CR-V2-08) |
| `copy.md` | Every string, with IDs | reviewed |
| `changes-to-v1.md` | Which v1 product files change, and how | reviewed |

## Inventory (v2 items)
| Item | Kind | File | Status |
| --- | --- | --- | --- |
| Start in Claude (one click) | flow | flows/start-in-claude.md | reviewed |
| More options dialog (v2 fields) | dialog | flows/start-in-claude.md | reviewed; model default assumed, pending Q-058 |
| Don't open | flow | flows/start-in-claude.md | reviewed |
| Answer a permission request | flow | flows/answer-claude.md | reviewed |
| Answer a question card | flow | flows/answer-claude.md | reviewed |
| Approve a plan | flow | flows/answer-claude.md | reviewed (not in TR-036; sent to the designer) |
| Project session and its Claude sessions tab | flow, screen part | flows/project-and-general-sessions.md | reviewed (Q-055 C assumed) |
| General conversation and General conversations page | flow, screen | flows/project-and-general-sessions.md | reviewed (Q-056 A assumed) |
| Sessions without a task on Home (rows, tags, counts) | rule | sessions.md rule 3, flows/answer-claude.md, copy.md C-HOME-* | reviewed (Q-057 A assumed); Waiting tile assumed, pending Q-065 |
| Sidebar helper status line | screen part | flows/background-helper.md | assumed, pending Q-066 |
| Switch chat ⇄ terminal and its confirm | flow, dialog | flows/switch-view.md | reviewed |
| Session page (chat, docked cards, composer, header, terminal) | screen | screens/session-view.md | reviewed; Q-064, DQ-010, DQ-011, DQ-013 assumed |
| Moving between session-page areas (Ctrl+] / Ctrl+[) | keyboard | screens/session-view.md | reviewed; areas assumed, pending DQ-016 |
| Paused messages (Claude never took them: Send, Edit, Remove, Resume, Remove all; lifted by Juan's next turn) | screen part | screens/session-view.md, copy.md C-CHAT-24 to C-CHAT-34 | reviewed (TR-039, TR-040); Q-067 to Q-073 answered by Juan; Q-074 assumed |
| Editing a queued message (Edit, the hold) | screen part | screens/session-view.md, copy.md C-CHAT-2, C-CHAT-28, C-CHAT-33 | reviewed (Q-071 B, Juan); leaving the page with the edit open assumed, pending Q-075 |
| Close the window, Quit, reopen (per platform) | flow | flows/background-helper.md | reviewed (TQ-022 = B) |
| Tray icon: picture, attention, tooltip, menu, Dock badge | native UI | flows/background-helper.md section 5, copy.md C-HLP-21 to C-HLP-28 | reviewed; status row pending DQ-014, picture pending DQ-017 |
| Settings → Machine helper row and Stop confirm | screen part, dialog | flows/background-helper.md | reviewed |
| Helper failure states (full window, reconnecting banner) | screen states | flows/background-helper.md | reviewed |
| Update banner and Restart now confirm | banner, dialog | flows/background-helper.md | reviewed (CR-V2-05) |
| One-time "keeps working" notice | banner | none | removed (Q-062 = A, Juan 2026-11-19) |
| Quit and stop Claude and its confirm | command, dialog | flows/background-helper.md section 4a, copy.md C-HLP-18, C-HLP-26, C-HLP-29 | reviewed (Q-063 = B); no confirm when nothing runs, pending DQ-015 |
| Archive with sessions running | rule | sessions.md rule 21 | assumed, pending Q-059 |
| Session to task | rule | flows/project-and-general-sessions.md | Won't for v2, assumed, pending Q-060 |
| Delete a session | action | flows/project-and-general-sessions.md | assumed, pending Q-061 |
| Toasts and notifications (v2 strings) | copy | copy.md | reviewed |
| v1 files changed by v2 | list | changes-to-v1.md | reviewed |

## Consistency rules added for v2
- One name per thing: **Auto** everywhere (the v1 "Allow commands" label is renamed); **Start in Claude**, **Open conversation**, **Respond** unchanged; **Don't open** (never "In the background" in the UI); **background helper** (never "daemon", "host" or "server" in the UI); **Claude session(s)** in counts; **Open folder** (v1 wording).
- The helper's session count (Machine row, Stop confirm, Quit and stop Claude confirm, update banner, tray "working" row) counts sessions working or waiting on Juan, and only those.
- The tray's waiting number (tooltip, menu row, macOS Dock badge) is Home's header count (C-HOME-1), so the tray and Home never disagree.
- One name per command: **Quit** (never "Exit"), **Quit and stop Claude** (with "…" in menus, where it may open a confirm), **Open Command Center**; "waiting for you" as on Home.
- Closing a view, closing the window and Quit never stop Claude; only Stop, stopping the helper, Quit and stop Claude, archiving (pending Q-059) and deleting do.
- Counts on boards, the sidebar, project cards and Due dates count tasks only; sessions without a task never change them.
- Home's header line and Waiting for you panel count waiting sessions (tasks and sessions without a task, one each); the Waiting tile counts tasks only, like the project cards (Q-065, assumed).
- Names as drawn: tab **Claude sessions**, sidebar **General conversations**, composer **Queue message** while Claude works.

## Chat parity with Orca (2026-12-13)
Juan chose full parity with Orca's native chat and answered Q-076 to Q-089 the same day: the v2 release waits for all of parity and E21 (Q-087 A); Orca's store, bridge, transcript model and editor come in (Q-076 A, Q-078 A); **the whole app takes Orca's look** (Q-077 C). The inventory, the stack and the requirements per feature are in `../chat-parity/` (README first, with the list of earlier decisions the answers reverse). Where a parity item and a file here disagree, the parity item wins and names the decision it reverses; the rules it reverses are rewritten here (sessions.md rule 26, session-view.md "Usage limit", copy.md C-CHAT-7).
