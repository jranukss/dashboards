# v2 status

2026-12-07 · 88 tickets in 7 epics · todo 13 · blocked 0 · in-progress 1 · in-code-review 2 · in-qa 0 · in-review 0 · done 73 (counts from the ticket files)

Rebuilt 2026-12-06 (tech lead) from the ticket files and `git branch --merged v2`: every ticket whose branch is merged into `v2` is done. 22 ticket files said in-review (or older) though merged; set to done with the merge commit in each progress log. `ticket/T14.05` merged 2026-12-06 after Juan's hand checks; only the T14.01 spike branch (done by Juan's waiver) is not merged. E15 is complete. Juan triaged the open v2 bugs on 2026-12-06: nine new tickets (T16.27, T16.28, T17.08, T17.09, T18.07, T19.06, T20.15, T20.16, T20.17) reopen E16, E17, E18 and add to E19 and E20; E20 also has T20.14 (BUG-122).

Pipeline and rules: `README.md` (same as v1's `plan/README.md`). Ticket worktrees branch from `v2`; this board and the plan files are committed on `v2` (worktree `dashboards-wt\v2-main`). Up to three agents at a time.

History: rebuilt 2026-11-18, 11-19, 11-20, 11-21, 11-22, 11-23, 11-24, 11-25 (twice) and 12-06 (twice: merge state, then Juan's bug triage). Details in `decisions.md`.

**Owed (agents, no Juan needed):**
- One full `npm run verify` on the v2 tip (9460dbd or later) with the machine quiet: every merge was verified on its own branch; T19.05 made the suite trustworthy under load.
- Tech-lead rulings left open by reviews: CR19.05-02 (smoke spec exit bound 5 s raised to 20 s vs T14.03 AC 3), CR18.04-02 (R-OS-4, R-OS-30 to R-OS-32 in `REQUIREMENTS.md` still describe the external terminal).

## Next up (dependencies all done)
Suggested build order (agent tickets; up to three at a time where `parallel` allows):
1. **T20.14** (S, in review: QA passed 2026-12-06) crash.spec kills a restarted helper only after the app adopted it; start failures logged (BUG-122).
2. **T17.08** (M, in review: QA passed 2026-12-07, commit 524243aa; Juan ruled option 2, Windows console host cleanup) no conhost.exe left after a terminal (BUG-118), then **T17.09** (S) switches of one session run in order (BUG-133).
3. **T18.07** (S, done, merged 2026-12-07) one conversation per general task; stale Talk to Claude page leads to it (BUG-119, BUG-120). Parallel with 2.
4. **T16.28** (S) keyboard drag past a long card (BUG-128). Parallel with 2 and 3.
5. **T16.27** (M, in review: QA passed 2026-12-07, commit 137f0793) polish: confirm buttons at 360 px, Waiting for you header, gallery, Choice cursor (BUG-116, BUG-123, BUG-124, BUG-130).
6. **T20.16** (S) startup pages navigation guard (BUG-129); after T20.14 or rebased on it (both touch electron/main.ts).
7. **T19.06** (M, test-only, QA failed round 2 at 2b8eb190: stop guard still exceeded under heavy load) terminal link/copy and crash.spec under load (BUG-125, T17.02 clipboard flake, BUG-114); after T20.14, and best last so it measures the settled suite.
Then T19.01 (with Juan): its `depends_on` is unchanged, so it can start any time; building 1 to 7 first means Juan installs the fixed app.
Not ready: **T20.15** blocked on TR-047 (ux-designer); **T20.17** waits for T19.02 (Juan's Mac).
- v1: T13.05 (v1 release, with Juan) is on v1's board; it does not block v2 (Juan's waiver on T14.01).

## In progress (senior-engineer)
- (none)

## In code review (code-reviewer)
- (none)

## In QA (qa-engineer)
- (none)

## Waiting for Juan

In review (approve, then the main thread merges `ticket/T16.28` into `v2`):
- **T16.27** v2 polish (BUG-116, BUG-123, BUG-124, BUG-130): QA passed 2026-12-07 (commit 137f0793), branch ticket/T16.27. No bugs logged. Look at: Settings → Machine → Quit and stop Claude at 360 px (buttons side by side, equal), `/sessions/s-t-waiting` header "Waiting for you", `/__ds` without desktop states. Screenshots in `dashboards-wt/T16.27/command-center/test-results/qa/T16.27/`.
- **T20.16** startup pages cannot be navigated away (BUG-129): QA passed 2026-12-07 (commit af15c522), branch ticket/T20.16. No bugs logged. No UI change, no screenshots. Hand check: launch with `CC_HOST_FAIL_START=1` and a `fail-start` file in the data folder; the couldn't-start page stays put whatever it is told to open, web addresses go to the browser, Try again still works once the file is removed.
- **T17.08** no conhost.exe left after a terminal (BUG-118, Juan's option 2): QA passed 2026-12-07 (commit 524243aa), branch ticket/T17.08. No bugs logged. No UI change, no screenshots; the process listings are in the ticket's QA section. Hand check: open a terminal on a session, switch Chat/Terminal twice, then `Get-CimInstance Win32_Process -Filter "Name='conhost.exe'"` shows none under the Command Center helper.
- **T17.09** two switches of one session run in order (BUG-133, Juan ruling: socket open waits for the switch, then needs terminal view): QA passed 2026-12-07 (commit e6ce8b7f), branch ticket/T17.09. No bugs logged. Look at: a session page, click Terminal then Chat quickly (no error, no Stopped by you); reload while in Terminal (pane opens, typing works). Screenshots in dashboards-wt/T17.09/command-center/test-results/qa/T17.09/.
- **T16.28** keyboard drag past a long card (BUG-128): QA passed 2026-12-07 (commit f45b3062), branch ticket/T16.28. Minor BUG-137 logged. Look at: Playground board, Move the long card and Write to In progress, then keyboard drag Write down with Space, ArrowDown, ArrowDown, Space.

Hand checks
- (none for T20.14: no UI change; QA ran the Electron suites and the logs by hand.)

Screenshots worth a look (all merged; optional)
- **T20.14** (QA passed, unmerged, branch `ticket/T20.14`) no screenshots (no UI change); read the host.log lines in the ticket's QA section: `dashboards-wt\T20.14\command-center\test-results\qa\T20.14\probe.log`.
- **T17.07** (merged 0302b9d) No "Stopped by you" after Stop and switch, C-PERM-14 receipt: `dashboards-wt\T17.07\command-center\test-results\qa\T17.07\` (4-terminal-stop-switch-chat-light, 2-permission-receipt-dark, 7-receipt-dark-360; BUG-134 evidence: c-own-stop-within-2s-after-reload-light).
- **T16.17** (merged 1f25058) Edit a paused or queued message in place: `dashboards-wt\T16.17\command-center\test-results\qa\T16.17\` (01-paused-edit-light, 04-queued-edit-light, 05-queued-edit-dark, 11-toolate-dark-360).
- **T20.04** (merged 4036c65) Sessions keep running after quit: `dashboards-wt\T20.04\command-center\test-results\qa\T20.04\` (step6-chat-reopened-dark, step6-terminal-reopened-dark, step2-pending-card-light).
- Other merged tickets' QA screenshots lived in their worktrees, now removed; see each ticket's QA section and its merge commit (E-tables below, progress logs).

Decisions with Juan
- **E19:** T19.01 Windows installer and the move from v1, T19.02 macOS .dmg on Juan's Mac, T19.03 real Claude acceptance, T19.04 cleanup, notices and README (all `mode: with Juan`, todo).
- **T13.05** v1 release (v1 board).

Assumed answers on record (no action unless Juan wants to change them): Q-074 A, Q-075 A, Q-057 A; DQ-014 B, DQ-016 to DQ-019 A, DQ-020 A and DQ-021 A (Juan). Requests still marked not sent in `requests.md` for the main thread to relay: CR-V2-09, CR-V2-10, TR-042, TR-043, TR-045, TR-046, TR-047 (sticky sidebar, ux-designer; unblocks T20.15).

## Blocked
- **T20.15** The sidebar stays in view (BUG-127): waits for the ux-designer's ruling on the sticky sidebar, TR-047 (`requests.md`, not sent). Unblocks when the answer is written into the ticket.

## Bugs
- Open, not triaged (v2): **0**. Juan's triage 2026-12-06: BUG-116, BUG-123, BUG-124, BUG-130 → T16.27; BUG-118 → T17.08; BUG-119, BUG-120 → T18.07; BUG-125 (+ T17.02 clipboard flake, BUG-114) → T19.06; BUG-127 → T20.15 (blocked, TR-047); BUG-128 → T16.28; BUG-129 → T20.16; BUG-131, BUG-132 → T20.17; BUG-133 → T17.09; BUG-134 closed (accepted design edge). BUG-122 → T20.14; BUG-117 fixed by T17.07; BUG-121 by T16.22; BUG-126 by T16.26.
- Triaged 2026-11-25 and earlier: see `decisions.md` (BUG-085 to BUG-115).

## E14 · Electron foundation
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T14.01 | "Spike: versions, native modules and the detached helper on Windows" | done | T13.05 | 2026-11-19 |
| T14.02 | The app opens in an Electron window, served by the v1 server in a helper process | done | T14.01 | 2026-11-19 |
| T14.03 | Playwright runs the Electron app on fixture data | done | T14.02 | 2026-11-19 |
| T14.04 | Data in the app's folder, with a one-time copy of v1's store | done | T14.02 | 2026-11-20 |
| T14.05 | Native folder dialog, opener and notification click | done | T14.03 | 2026-12-06 |
| T14.06 | Claude hooks run through the app's executable | done | T14.03 | 2026-11-23 |
| T14.07 | Windows package builds and the unpacked app starts | done | T14.03 | 2026-11-23 |
| T14.08 | Host code ready for macOS (PATH, process groups, menu, folders) | done | T14.02 | 2026-11-19 |

## E20 · Background helper
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T20.01 | The helper runs detached, is adopted on app start and survives quitting | done | T14.03 | 2026-11-21 |
| T20.02 | Helper crash recovery and orphan cleanup | done | T20.01, T15.02 | 2026-11-24 |
| T20.03 | Stop the helper, version changes and installers | done | T20.01, T14.07, T20.02 | 2026-11-24 |
| T20.04 | Sessions keep running after quit and reconnect on reopen | done | T20.02, T15.07, T17.01 | 2026-12-06 |
| T20.05 | "Whole-window helper pages: couldn't start, keeps stopping, can't tell" | done | T20.02, T16.11 | 2026-12-06 |
| T20.06 | Quit and stop Claude | done | T20.03, T20.02 | 2026-12-06 |
| T20.07 | The sidebar's helper line | done | T20.02, T15.07 | 2026-12-06 |
| T20.08 | A tray icon while the app runs, and Orca's close behaviour per platform | done | T20.06, T20.02, T14.08, T14.07 | 2026-12-06 |
| T20.09 | The tray shows when Claude needs Juan (attention icon, tooltip, Dock badge) | done | T20.08, T15.06, T16.14 | 2026-12-06 |
| T20.10 | macOS notifications while the app runs with no window | done | T20.09, T14.05, T18.05 | 2026-12-06 |
| T20.11 | A session stopped by the app shows one stopped row, never "Stopped by you" (BUG-108) | done | T20.03 | 2026-12-06 |
| T20.12 | crash.spec waits for the new helper's origin before navigating (BUG-109) | done | T20.02 | 2026-11-25 |
| T20.13 | crash.spec under load: the restart loop waits on the supervisor, and the launch helper's quit cannot hang (BUG-114, BUG-115) | done | T20.12 | 2026-12-06 |
| T20.14 | crash.spec kills a restarted helper only after the app adopted it, and a helper that fails to start leaves a line in host.log (BUG-122) | in-review | T20.13 | 2026-12-06 |
| T20.15 | The sidebar stays in view, so Settings and the status lines are always visible (BUG-127) | blocked (TR-047) | TR-047 | 2026-12-06 |
| T20.16 | The helper's startup pages cannot be navigated away (BUG-129) | done | none | 2026-12-07 |
| T20.17 | A clicked macOS notification lands on the task without an app session, and on the session once the helper is back (BUG-131, BUG-132) | todo | T19.02, T20.10 | 2026-12-06 |

## E15 · Claude sessions in the background helper
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T15.01 | Claude sessions as store records (schema v5) | done | T14.02 | 2026-11-19 |
| T15.02 | Our own Claude process spawner, environment and version check | done | T14.01 | 2026-11-19 |
| T15.03 | A scripted fake SDK for tests and fixtures | done | T14.01 | 2026-11-19 |
| T15.04 | "Chat session manager: start, resume, stream, interrupt, close" | done | T15.01, T15.02, T15.03 | 2026-11-20 |
| T15.05 | Permission and question prompts held until Juan answers | done | T15.04 | 2026-11-20 |
| T15.06 | An app session drives its task's status, toasts and notifications | done | T15.05 | 2026-11-21 |
| T15.10 | The queue pauses after Stop, an error or a crash, and Juan's next turn lifts it (Paused messages in the manager) | done | T15.06, T20.01 | 2026-11-23 |
| T15.07 | Sessions API, chat events and history | done | T15.10 | 2026-11-23 |
| T15.11 | The edit hold on a queued message (the queue waits at it; lapses 2 minutes after the page closes) | done | T15.07 | 2026-11-23 |
| T15.08 | Archiving or deleting stops the Claude sessions it owns | done | T15.07 | 2026-11-23 |
| T15.09 | What Juan approves is complete and clean (prompt summaries, sanitising, every question answered) | done | T15.05 | 2026-11-21 |
| T15.12 | An answer of only invisible characters is refused, and a long tool name cannot stretch the summary | done | T15.09 | 2026-11-23 |
| T15.13 | An archived project's sessions refuse send, stop, settings changes, answers and the terminal on the server (BUG-093) | done | T15.07, T16.13 | 2026-12-06 |

## E16 · Chat view
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T16.01 | "v2 tokens, icons and the session atoms (Choice, SessionBadge, Prose, CodeBlock)" | done | none | 2026-11-19 |
| T16.10 | "Menu: radio items, second lines, open upwards, and the v2 focus pattern (re-check the Move menu)" | done | none | 2026-11-19 |
| T16.07 | "Port ActivityGroup, SessionNote, SessionRow and the ChatMessage plain variant" | done | T16.01 | 2026-11-19 |
| T16.08 | Port PermissionCard (with the plan card) and QuestionCard | done | T16.01 | 2026-11-19 |
| T16.11 | Port TerminalPane, StartupNotice and the AttentionPanel request tags | done | T16.01 | 2026-11-19 |
| T16.09 | Port Composer, SessionHeader and SessionLog | done | T16.01, T16.10 | 2026-11-20 |
| T16.15 | Port the Composer's paused rows (Paused tag, Send, Edit, Remove, Resume, Remove all, edit in place on paused and queued rows) | done | T16.09 | 2026-12-06 |
| T16.02 | "The session page: history, streaming, send, queue, stop" | done | T16.07, T16.09, T15.07 | 2026-11-23 |
| T16.03 | Docked permission, question and plan cards, and Respond opens them | done | T16.02, T16.08, T15.09, T15.12, T20.02 | 2026-11-24 |
| T16.04 | Start in Claude opens an in-app session | done | T16.02, T16.18 | 2026-11-25 |
| T16.06 | Permission-mode and model pills in the composer | done | T16.02 | 2026-11-24 |
| T16.19 | Reload mid-turn shows each item once (transcript and stream do not overlap) | done | T16.02 | 2026-11-23 |
| T16.18 | Session records in the client cache (lists, Home and the session page read live records) | done | T16.02 | 2026-11-23 |
| T16.05 | The project's Claude sessions tab and New session | done | T16.02, T16.18 | 2026-11-24 |
| T16.12 | General conversations page and New conversation | done | T16.05, T16.18 | 2026-11-25 |
| T16.13 | Rename a session and delete project or general sessions with Undo | done | T16.05, T16.18 | 2026-11-25 |
| T16.14 | "Sessions on Home: Waiting rows with tags, owner lines and counts" | done | T16.03, T16.05, T16.11, T16.18 | 2026-11-25 |
| T16.16 | Paused messages on the session page (Send, Remove, Resume, Remove all; Juan's next turn sends them) | done | T16.02, T16.15, T15.07 | 2026-12-06 |
| T16.17 | Edit a paused or queued message in place (the queue waits while a queued message is edited) | done | T16.16, T15.11 | 2026-12-06 |
| T16.20 | The board stays still when only a session changes (BUG-101) | done | T16.18 | 2026-11-24 |
| T16.21 | A turn that ends before the session page loads shows once (BUG-104) | done | T16.05 | 2026-11-25 |
| T16.22 | Docked cards keep their heading and buttons in view, and the log keeps a floor above the dock (TR-044, BUG-111) | done | T16.03 | 2026-12-06 |
| T16.23 | Project sessions and general conversations raise the "needs an answer" toast and notification | done | T16.03, T16.14 | 2026-11-25 |
| T16.24 | An Other answer with no visible text keeps Send answers disabled (BUG-110, BUG-091) | done | T16.03, T15.12 | 2026-12-06 |
| T16.25 | Dropping a card with Space does not open its Move menu (BUG-086) | done | none | 2026-12-06 |
| T16.26 | The session page has no sideways scrollbar at 360 px (BUG-103) | done | none | 2026-12-06 |
| T16.27 | v2 polish: confirm buttons at 360 px, Waiting for you header, no desktop gallery states, disabled Choice cursor (BUG-116, BUG-123, BUG-124, BUG-130) | done | none | 2026-12-07 |
| T16.28 | A keyboard drag moves the first card down past a long, truncated neighbour (BUG-128) | done | none | 2026-12-07 |

## E17 · Terminal view
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T17.01 | PTY manager in the helper and the terminal WebSocket | done | T15.02, T15.04, T14.07 | 2026-11-25 |
| T17.05 | Programs started by the app do not inherit ELECTRON_RUN_AS_NODE, and the terminal input cap counts bytes | done | T17.01 | 2026-11-25 |
| T17.02 | The terminal pane (xterm.js in our design) | done | T17.01, T17.05, T16.11, T16.02 | 2026-11-25 |
| T17.03 | Terminal sessions drive task status through hooks | done | T17.01, T14.06, T15.06 | 2026-11-25 |
| T17.04 | Switch a session between chat and terminal | done | T17.02, T17.03, T16.02 | 2026-12-06 |
| T17.06 | The terminal app tests for links and copy survive a repaint under load (CR17.02-05) | done | T17.02 | 2026-12-06 |
| T17.07 | After Stop and switch the chat shows no "Stopped by you", and a cancelled request leaves its C-PERM-14 receipt (BUG-117) | done | T17.04 | 2026-12-06 |
| T17.08 | Closing a terminal leaves no conhost.exe behind on Windows (BUG-118) | done | none | 2026-12-07 |
| T17.09 | Two switches in a row on one session run one after the other (BUG-133) | done | T17.08 | 2026-12-07 |

## E18 · Retire the v1 hand-off paths
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T18.01 | Background runs become app sessions | done | T16.04 | 2026-12-06 |
| T18.02 | General-task conversations move to chat sessions | done | T16.12 | 2026-12-06 |
| T18.03 | Retire the Claude desktop hand-off | done | T16.04, T17.04 | 2026-12-06 |
| T18.04 | Retire the external terminal | done | T17.04 | 2026-12-06 |
| T18.05 | Settings and project Context wording for v2 | done | T18.03, T18.04 | 2026-12-06 |
| T18.06 | The drawer's Session details read the task's app session (BUG-085, BUG-097) | done | T18.01 | 2026-12-06 |
| T18.07 | A general task gets one conversation even when two tabs send at once; a stale Talk to Claude page leads to it (BUG-119, BUG-120) | done | none | 2026-12-07 |

## E19 · v2 release
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T19.01 | Windows installer and the move from v1, with Juan | todo | T14.04, T14.05, T14.06, T14.07, T15.08, T15.13, T16.06, T16.13, T16.14, T16.17, T16.22, T16.24, T16.25, T16.26, T18.01, T18.02, T18.03, T18.04, T18.05, T18.06, T19.05, T20.03, T20.04, T20.05, T20.06, T20.07, T20.08, T20.09, T20.10, T20.11 | 2026-11-25 |
| T19.02 | macOS .dmg built and checked on Juan's Mac | todo | T14.08, T19.01 | 2026-11-19 |
| T19.03 | Real Claude acceptance with Juan | todo | T19.01 | 2026-11-18 |
| T19.04 | v2 cleanup, notices and README | todo | T19.02, T19.03 | 2026-11-25 |
| T19.05 | The e2e tests that fail only under load pass on a busy machine (BUG-092 and the recurring list) | done | none | 2026-12-06 |
| T19.06 | The terminal link and copy tests and crash.spec "dies 4 times" pass on a busy machine (BUG-125, T17.02 clipboard flake, BUG-114) | in-progress | T20.14 | 2026-12-07 |
