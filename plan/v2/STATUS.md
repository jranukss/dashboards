# v2 status

2026-12-13 · 101 tickets in 8 epics · todo 18 · blocked 1 · in-progress 0 · in-code-review 0 · in-qa 0 · in-review 0 · done 82 (counts from the ticket files) · open bugs not triaged: 3

Rebuilt 2026-12-07 late (tech lead) from the ticket files and `git branch --merged v2` (v2 tip d73b3278). Merged today, all done: T20.14 (68851f8f), T18.07 (46df991d), T16.28 (1c93c9ed), T17.08 (70aa731c), T20.16 (90c4ba94), T16.27 (b73dea23), T17.09 (29858116), T19.06 (6b3e8873). T17.08 and T18.07 files still said in-qa; set to done. Every ticket branch is merged except the T14.01 spike (done by Juan's waiver). **E14 to E18 are complete**; E19 waits on Juan (T19.01 to T19.04); E20 has T20.15 (blocked, TR-047), T20.17 (after T19.02) and the new T20.18 (low priority, not scheduled, TQ-025).

Pipeline and rules: `README.md` (same as v1's `plan/README.md`). Ticket worktrees branch from `v2`; this board and the plan files are committed on `v2` (worktree `dashboards-wt\v2-main`). Up to three agents at a time.

History: rebuilt 2026-11-18, 11-19, 11-20, 11-21, 11-22, 11-23, 11-24, 11-25 (twice), 12-06 (twice) and 12-07. Details in `decisions.md`.

**Owed (agents, no Juan needed):**
- One full `npm run verify` on the v2 tip (d73b3278 or later) with the machine quiet: every merge was verified on its own branch; eight merges landed today with no full run on the combined tip.
- Tech lead: apply the rest of `traceability.md`'s v2 changes to `REQUIREMENTS.md` in one commit (only the external-terminal lines were done on 2026-12-07, CR18.04-02).
- Ruled 2026-12-07 (no longer owed): CR19.05-02 (smoke bound 20 s stands; T14.03 AC 3 amended; the quiet 5 s target moves to T20.18 AC 2) and CR18.04-02 (`REQUIREMENTS.md` terminal lines marked removed for v2). See `decisions.md`.

## Next up (dependencies all done)
**E21 (agents, now; Juan TQ-026 = B):** the main thread creates the integration branch `e21` from `v2`, then **T21.01** is ready (worktree from `e21`). Then T21.02, T21.03, T21.05 in parallel; then T21.04 and T21.12 in parallel; then, once TR-048 and TR-049 are answered, T21.06 → T21.07 → T21.08 → T21.13. E21 tickets merge into `e21`, not `v2` (TQ-038 A, assumed).

Release track (Juan), on the `v2` tip untouched by E21:
1. **Full `npm run verify` on the v2 tip** (owed, above), before Juan installs.
2. **T19.01** (with Juan) Windows installer and the move from v1: every dependency is done; it can start when Juan has time.
3. Then T19.02 (macOS .dmg, Juan's Mac) and T19.03 (real Claude acceptance), then T19.04 (cleanup, notices, README). **T20.17** follows T19.02.
- Not ready: **T20.15** blocked on TR-047 (ux-designer); **T20.18** waits for Juan's TQ-025 (recommendation: leave unscheduled).
- After T19.03 is signed off and the E21 agent tickets are done: merge `e21` into `v2` (full `npm run verify`), then **T21.10** (with Juan: install over the release, re-check T19.01 data and T19.03 launch and hooks steps, all of E21) and **T21.09** (with Juan, macOS, after T19.02).
- v1: T13.05 (v1 release, with Juan) is on v1's board; it does not block v2 (Juan's waiver on T14.01).

## In progress (senior-engineer)
- (none)

## In code review (code-reviewer)
- (none)

## In QA (qa-engineer)
- (none)

## Waiting for Juan

In review:
- (none; all eight tickets that waited today were approved and merged)

Questions
- E21: TQ-026 to TQ-034 answered 2026-12-13 (TQ-026 = B build now; TQ-034 = B usage limits). Open, planned with the recommendation: **TQ-035** (read login tokens for usage? A: never), **TQ-036** (wrap Juan's status line for live terminal usage? A: no), **TQ-037** (which usage figures? A: five-hour and weekly), **TQ-038** (merge `e21` after T19.03, re-check in T21.10? A). TR-048 and TR-049 ready for the main thread to relay.
- **TQ-025** (non-blocking): schedule T20.18, the slow app exit under heavy load? Recommendation B (leave unscheduled). `open-questions.md`.
- Bug triage: BUG-135, BUG-136, BUG-137 (below).

Hand checks (optional, on the installed app or `npm run app`)
- **T17.08**: open a terminal on a session, switch Chat/Terminal twice, then `Get-CimInstance Win32_Process -Filter "Name='conhost.exe'"` shows none under the Command Center helper.
- **T20.16**: launch with `CC_HOST_FAIL_START=1` and a `fail-start` file in the data folder; the couldn't-start page stays put, web addresses go to the browser, Try again works once the file is removed.
- **T20.09** Windows tray hand check (from 2026-12-06, still open).

Screenshots worth a look (all merged; optional)
- **T16.27**: `dashboards-wt\T16.27\command-center\test-results\qa\T16.27\` (Quit and stop Claude at 360 px, buttons side by side; `/sessions/s-t-waiting` header "Waiting for you").
- **T17.09**: `dashboards-wt\T17.09\command-center\test-results\qa\T17.09\`.
- **T18.07**: `dashboards-wt\T18.07\command-center\test-results\qa\T18.07\` (refused-light, refused-dark-360, otherfail-light).
- **T16.28**: `dashboards-wt\T16.28\command-center\test-results\qa\T16.28\`.
- (These worktrees go when the main thread removes them; each ticket's QA section keeps the description.)

Decisions with Juan
- **E19:** T19.01 Windows installer and the move from v1, T19.02 macOS .dmg on Juan's Mac, T19.03 real Claude acceptance, T19.04 cleanup, notices and README (all `mode: with Juan`, todo).
- **T13.05** v1 release (v1 board).

Assumed answers on record (no action unless Juan wants to change them): Q-074 A, Q-075 A, Q-057 A; DQ-014 B, DQ-016 to DQ-019 A, DQ-020 A and DQ-021 A (Juan). Requests still marked not sent in `requests.md` for the main thread to relay: CR-V2-09, CR-V2-10, TR-042, TR-043, TR-045, TR-046, TR-047 (sticky sidebar, ux-designer; unblocks T20.15).

## Blocked
- **T20.15** The sidebar stays in view (BUG-127): waits for the ux-designer's ruling on the sticky sidebar, TR-047 (`requests.md`, not sent). Unblocks when the answer is written into the ticket.

## Bugs
- Open, not triaged (v2): **3**.
  - **BUG-135** unit suite (`npm test`) has timing-dependent tests that fail under heavy load (T20.14 QA, 2026-12-06).
  - **BUG-136** e2e "T16.21 New session with a quick reply shows the turn once" flaky, about 1 run in 3, also on the v2 tip (T18.07 QA).
  - **BUG-137** zero-delay bursts of arrow keys during a keyboard drag lose steps and can strand the card; presses at auto-repeat speed work (T16.28 QA; also on the parent code).
- Related to T20.18 (not bugs): BUG-115 and T20.13 (the launch helper's bounded quit).
- Juan's triage 2026-12-06: BUG-116, BUG-123, BUG-124, BUG-130 → T16.27; BUG-118 → T17.08; BUG-119, BUG-120 → T18.07; BUG-125 (+ T17.02 clipboard flake, BUG-114) → T19.06; BUG-127 → T20.15 (blocked, TR-047); BUG-128 → T16.28; BUG-129 → T20.16; BUG-131, BUG-132 → T20.17; BUG-133 → T17.09; BUG-134 closed (accepted design edge). BUG-122 → T20.14; BUG-117 fixed by T17.07; BUG-121 by T16.22; BUG-126 by T16.26. All of these tickets are merged except T20.15 and T20.17.
- Triaged 2026-11-25 and earlier: see `decisions.md` (BUG-085 to BUG-115).

## E14 · Electron foundation
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T14.01 | "Spike: versions, native modules and the detached helper on Windows" | done | T13.05 | 2026-11-19 |
| T14.02 | The app opens in an Electron window, served by the v1 server in a helper process | done | T14.01 | 2026-11-19 |
| T14.03 | Playwright runs the Electron app on fixture data | done | T14.02 | 2026-12-07 |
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
| T20.14 | crash.spec kills a restarted helper only after the app adopted it, and a helper that fails to start leaves a line in host.log (BUG-122) | done | T20.13 | 2026-12-07 |
| T20.15 | The sidebar stays in view, so Settings and the status lines are always visible (BUG-127) | blocked (TR-047) | TR-047 | 2026-12-06 |
| T20.16 | The helper's startup pages cannot be navigated away (BUG-129) | done | none | 2026-12-07 |
| T20.17 | A clicked macOS notification lands on the task without an app session, and on the session once the helper is back (BUG-131, BUG-132) | todo | T19.02, T20.10 | 2026-12-06 |
| T20.18 | Find where the app's 20 s exit goes on a busy machine, and remove any of it that is ours (low priority; not scheduled, TQ-025) | todo | none | 2026-12-07 |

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
| T18.04 | Retire the external terminal | done | T17.04 | 2026-12-07 |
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
| T19.05 | The e2e tests that fail only under load pass on a busy machine (BUG-092 and the recurring list) | done | none | 2026-12-07 |
| T19.06 | The terminal link and copy tests and crash.spec "dies 4 times" pass on a busy machine (BUG-125, T17.02 clipboard flake, BUG-114) | done | T20.14 | 2026-12-07 |

## E21 · Claude accounts per project, with usage limits (scheduled 2026-12-13, TQ-026 = B; branch `e21`)
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T21.01 | Accounts, project and session account fields (schema v6), account homes and the resolver | todo | none (`e21` created) | 2026-12-13 |
| T21.02 | Each account home shares Juan's settings, memory and history (Orca's provisioning) | todo | T21.01 | 2026-12-13 |
| T21.03 | Chat, terminal and lean calls launch on the session's account | todo | T21.01 | 2026-12-13 |
| T21.04 | Hooks in every home; hook events and transcripts map back to session, project and account | todo | T21.02, T21.03 | 2026-12-13 |
| T21.05 | Sign in an account with the real Claude login, and know when it is signed out (helper side) | todo | T21.01 | 2026-12-13 |
| T21.12 | The helper knows each account's usage limits (live from chat, fetched by the CLI on demand) | todo | T21.03 | 2026-12-13 |
| T21.06 | Settings → Accounts: list, add, rename, remove, global default | todo | T21.03, T21.05, TR-048, TR-049 | 2026-12-13 |
| T21.07 | The project's Claude account on its Context page | todo | T21.06 | 2026-12-13 |
| T21.08 | Account shown on the board, cards, session header, session lists and the new-session page | todo | T21.07 | 2026-12-13 |
| T21.13 | Usage limits on Settings → Accounts and next to every account label | todo | T21.12, T21.08, TR-048, TR-049 | 2026-12-13 |
| T21.09 | macOS, each account's Keychain login, cleared on removal (with Juan) | todo | T21.05, T21.06, T21.13, T19.02, `e21` merged | 2026-12-13 |
| T21.10 | Real-account acceptance on Windows with Juan, and the re-check of the v2 release sign-off | todo | T21.04, T21.08, T21.13, T19.01, T19.03, `e21` merged | 2026-12-13 |
