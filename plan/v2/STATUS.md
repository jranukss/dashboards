# v2 status

2026-11-24 · 64 tickets in 7 epics · todo 28 · blocked 1 · in-progress 0 · in-code-review 1 · in-qa 1 · in-review 2 · done 31 (counts from the ticket files)

Rebuilt 2026-11-24 (tech lead) from the ticket files: T16.20 and T20.02 marked done (merged into v2 2026-11-23, e233845 and fae7eb6); BUG-104 → new T16.21; BUG-105 → TQ-023 for Juan; T20.03 questions ruled (pipe DACL recorded in ADR-020, token in `<data>/helper.token`; silent uninstall with a running helper accepted and documented, AC 7 now names the interactive uninstaller). Details in `decisions.md` 2026-11-24.

Pipeline and rules: `README.md` (same as v1's `plan/README.md`). Ticket worktrees branch from `v2`; this board and the plan files are committed on `v2` (worktree `dashboards-wt\v2-main`). Up to three agents at a time; `manager.ts` one ticket at a time.

History: rebuilt 2026-11-18 (TQ-009 to TQ-018), 2026-11-19 (T14.01 spike, TR-035/TR-036 answers, Juan's v2 answers), 2026-11-20 (paused messages Q-067 D, Q-068 A, Q-069 C), 2026-11-21 (Q-070 to Q-073, TR-040), 2026-11-22 (T16.02 rounds, T16.18, T16.19), 2026-11-23 (T20.02 rulings, T16.20), 2026-11-24 (this rebuild). Details in `decisions.md`.

## Next up (dependencies all done; max 3 agents; T16.06 and T20.03 hold two review slots)
1. **T17.01** PTY manager in the helper and the terminal WebSocket. Unblocks T17.02, T17.03, T20.04. Touches `host/main.ts` / `server/app.ts` like T20.03: start from `v2` after T20.03 merges, or rebase on it.
2. **T16.03** Docked permission, question and plan cards (receipts from `stopped.request`). Unblocks T16.14.
3. **T20.05** Whole-window helper pages, **after T20.03 merges** (both touch `electron/helper.ts`).
4. **T20.07** The sidebar's helper line (S; rebase on T20.03's `GET /api/host` `waitingSessions`).

Waiting on a merge first:
- After **T16.05** merges (Juan): T16.21 (BUG-104; not with T16.04), T16.12, T16.13, then T16.04 (shares `cache.ts` and `src/data/sessions.ts`; unblocks T18.01).
- After **T20.03** merges: T20.06 (then T20.08 → T20.09 → T20.10).

Order after that:
1. T20.03 → T20.06 → T20.08 → T20.09 (also T16.14) → T20.10 (also T14.05); T20.04 (after T17.01).
2. T16.05 → T16.12 → T18.02; T16.05 → T16.13; T16.05 → T16.21; T16.03 + T16.05 → T16.14; T16.04 → T18.01.
3. T16.15 (after TR-041) → T16.16 → T16.17.
4. T17.01 → T17.02, T17.03 → T17.04 → T18.03, T18.04 → T18.05.
5. E19 with Juan.

## In progress (senior-engineer)
- None.

## In code review (code-reviewer)
- **T20.03** (branch `ticket/T20.03`, commit 4578b4c) Stop the helper, version changes and installers. Tech lead ruled the engineer's two questions 2026-11-24 (no code change asked); AC 7's interactive uninstall may end as a hand check for Juan.

## In QA (qa-engineer)
- None.

## Waiting for Juan
- **T16.06** (in-review, not merged; QA passed 2026-11-24, e174cba) Mode and model pills in the composer. Look at: `dashboards-wt\T16.06\command-center\test-results\qa\T16.06\` (s1-menu-light, s4-readonly-light, s5-menu-dark-360, s7-rollback-light). Note: the docked permission card is T16.03, so "mode change keeps the card" was checked on the pending state.
- **T16.05** (in-review, not merged; QA passed 2026-11-24, 5dcca56) The project's Claude sessions tab and New session. Look at: `dashboards-wt\T16.05\command-center\test-results\qa\T16.05\` (02-items-light, 03-new-light, 04-waiting-light, 14-many-dark-360). Its bugs: BUG-104 → T16.21 (a quick first reply shows twice until reload; fixed after the merge), BUG-105 → TQ-023 below.
- **T14.05** (in-review, not merged) Native folder dialog, opener and notification click: two hand checks in the app, the real folder picker (Browse) and a real Windows toast click that restores the window and opens the drawer (lists in the ticket). Merge only after both.
- **T20.02** (merged, done) optional hand check: kill the helper in Task Manager during a real working Claude session; the page should say "Stopped because the background helper restarted." and no claude.exe tree of it should remain. Screenshots in `C:\Users\Juan Ramirez\Documents\dashboards-wt\T20.02\command-center\test-results\qa\T20.02\`.
- **T16.19** (merged, done) real-CLI reload check: in a real session run a long Bash step (`sleep 60`) and reload mid-step: each item shows once and the step finishes in place; then Stop and reload: the log shows "Stopped by you" and no "You said: [Request interrupted by user]".
- **T16.02** (merged, done) the session page's visual look, if you want to see it (screenshots in `dashboards-wt\T16.02\command-center\test-results\qa\T16.02\r3\`).
- **TQ-023** [non-blocking] The Claude sessions tab's screen-reader name: keep the shared Tabs wording (recommended A) or add the comma (`open-questions.md`).
- Product questions open with assumed answers: Q-074 A (terminal turns do not send paused messages; T17.04), Q-075 A (queued edit hold lapses within 2 minutes; T16.17). Designer's DQ-014 B, DQ-015 A, DQ-016 A, DQ-017 A (`open-questions.md`). Quit and stop Claude follows Orca (force-kill, 6.5 s); Orca always asks first, unlike DQ-015 A: your call.
- **Not sent** (agents unreachable; the main thread relays them): TR-038 (TerminalPane name, ux-designer, non-blocking), **TR-041** (Composer paused rows; blocks T16.15).

## Blocked
- **T16.15** Port the Composer's paused rows: waits for TR-041 (the designer draws paused rows, Remove all and Edit on queued rows). Unblocks T16.16 and T16.17.

## Bugs
- Triaged 2026-11-24: BUG-104 → T16.21, BUG-105 → TQ-023. Earlier: BUG-101 → T16.20, BUG-098 → T16.02, BUG-099 → T16.19, BUG-100 → T18.01, BUG-090 → T15.12, BUG-087 to BUG-089 → T15.09.
- Open, not yet triaged (all minor): BUG-085, BUG-086, BUG-091 to BUG-097, BUG-102, BUG-103.

## E14 · Electron foundation
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T14.01 | Spike: versions, native modules and the detached helper on Windows | done | T13.05 | 2026-11-19 |
| T14.02 | The app opens in an Electron window, served by the v1 server in a helper process | done | T14.01 | 2026-11-19 |
| T14.03 | Playwright runs the Electron app on fixture data | done | T14.02 | 2026-11-19 |
| T14.04 | Data in the app's folder, with a one-time copy of v1's store | done | T14.02 | 2026-11-20 |
| T14.05 | Native folder dialog, opener and notification click | in-review | T14.03 | 2026-11-22 |
| T14.06 | Claude hooks run through the app's executable | done | T14.03 | 2026-11-23 |
| T14.07 | Windows package builds and the unpacked app starts | done | T14.03 | 2026-11-23 |
| T14.08 | Host code ready for macOS (PATH, process groups, menu, folders) | done | T14.02 | 2026-11-19 |

## E20 · Background helper
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T20.01 | The helper runs detached, is adopted on app start and survives quitting | done | T14.03 | 2026-11-21 |
| T20.02 | Helper crash recovery and orphan cleanup | done | T20.01, T15.02 | 2026-11-24 |
| T20.03 | Stop the helper, version changes and installers | in-code-review | T20.01, T14.07, T20.02 | 2026-11-24 |
| T20.04 | Sessions keep running after quit and reconnect on reopen | todo | T20.02, T15.07, T17.01 | 2026-11-18 |
| T20.05 | Whole-window helper pages: couldn't start, keeps stopping, can't tell | todo | T20.02, T16.11 | 2026-11-19 |
| T20.06 | Quit and stop Claude | todo | T20.03, T20.02 | 2026-11-20 |
| T20.07 | The sidebar's helper line | todo | T20.02, T15.07 | 2026-11-19 |
| T20.08 | A tray icon while the app runs, and Orca's close behaviour per platform | todo | T20.06, T20.02, T14.08, T14.07 | 2026-11-19 |
| T20.09 | The tray shows when Claude needs Juan (attention icon, tooltip, Dock badge) | todo | T20.08, T15.06, T16.14 | 2026-11-19 |
| T20.10 | macOS notifications while the app runs with no window | todo | T20.09, T14.05 | 2026-11-19 |

## E15 · Claude sessions in the background helper
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T15.01 | Claude sessions as store records (schema v5) | done | T14.02 | 2026-11-19 |
| T15.02 | Our own Claude process spawner, environment and version check | done | T14.01 | 2026-11-19 |
| T15.03 | A scripted fake SDK for tests and fixtures | done | T14.01 | 2026-11-19 |
| T15.04 | Chat session manager: start, resume, stream, interrupt, close | done | T15.01, T15.02, T15.03 | 2026-11-20 |
| T15.05 | Permission and question prompts held until Juan answers | done | T15.04 | 2026-11-20 |
| T15.06 | An app session drives its task's status, toasts and notifications | done | T15.05 | 2026-11-21 |
| T15.10 | The queue pauses after Stop, an error or a crash, and Juan's next turn lifts it | done | T15.06, T20.01 | 2026-11-23 |
| T15.07 | Sessions API, chat events and history (with the paused-message routes; close ends app sessions) | done | T15.10 | 2026-11-23 |
| T15.11 | The edit hold on a queued message | done | T15.07 | 2026-11-23 |
| T15.08 | Archiving or deleting stops the Claude sessions it owns | done | T15.07 | 2026-11-23 |
| T15.09 | What Juan approves is complete and clean | done | T15.05 | 2026-11-21 |
| T15.12 | An answer of only invisible characters is refused, and a long tool name cannot stretch the summary | done | T15.09 | 2026-11-23 |

## E16 · Chat view
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T16.01 | v2 tokens, icons and the session atoms (Choice, SessionBadge, Prose, CodeBlock) | done | none | 2026-11-19 |
| T16.02 | The session page: history, streaming, send, queue, stop | done | T16.07, T16.09, T15.07 | 2026-11-23 |
| T16.03 | Docked permission, question and plan cards, and Respond opens them | todo | T16.02, T16.08, T15.09, T15.12, T20.02 | 2026-11-23 |
| T16.04 | Start in Claude opens an in-app session | todo | T16.02, T16.18 | 2026-11-23 |
| T16.05 | The project's Claude sessions tab and New session | in-review | T16.02, T16.18 | 2026-11-24 |
| T16.06 | Permission-mode and model pills in the composer | in-review | T16.02 | 2026-11-23 |
| T16.07 | Port ActivityGroup, SessionNote, SessionRow and the ChatMessage plain variant | done | T16.01 | 2026-11-19 |
| T16.08 | Port PermissionCard (with the plan card) and QuestionCard | done | T16.01 | 2026-11-19 |
| T16.09 | Port Composer, SessionHeader and SessionLog | done | T16.01, T16.10 | 2026-11-20 |
| T16.10 | Menu: radio items, second lines, open upwards, and the v2 focus pattern | done | none | 2026-11-19 |
| T16.11 | Port TerminalPane, StartupNotice and the AttentionPanel request tags | done | T16.01 | 2026-11-19 |
| T16.12 | General conversations page and New conversation | todo | T16.05, T16.18 | 2026-11-23 |
| T16.13 | Rename a session and delete project or general sessions with Undo | todo | T16.05, T16.18 | 2026-11-22 |
| T16.14 | Sessions on Home: Waiting rows with tags, owner lines and counts | todo | T16.03, T16.05, T16.11, T16.18 | 2026-11-22 |
| T16.15 | Port the Composer's paused rows | blocked | T16.09 (and TR-041) | 2026-11-21 |
| T16.16 | Paused messages on the session page | todo | T16.02, T16.15, T15.07 | 2026-11-21 |
| T16.17 | Edit a paused or queued message in place | todo | T16.16, T15.11 | 2026-11-21 |
| T16.18 | Session records in the client cache | done | T16.02 | 2026-11-23 |
| T16.19 | Reload mid-turn shows each item once | done | T16.02 | 2026-11-23 |
| T16.20 | The board stays still when only a session changes (BUG-101) | done | T16.18 | 2026-11-24 |
| T16.21 | A turn that ends before the session page loads shows once (BUG-104) | todo | T16.05 | 2026-11-24 |

## E17 · Terminal view
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T17.01 | PTY manager in the helper and the terminal WebSocket | todo | T15.02, T15.04, T14.07 | 2026-11-21 |
| T17.02 | The terminal pane (xterm.js in our design) | todo | T17.01, T16.11, T16.02 | 2026-11-19 |
| T17.03 | Terminal sessions drive task status through hooks | todo | T17.01, T14.06, T15.06 | 2026-11-19 |
| T17.04 | Switch a session between chat and terminal | todo | T17.02, T17.03, T16.02 | 2026-11-21 |

## E18 · Retire the v1 hand-off paths
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T18.01 | Background runs become app sessions | todo | T16.04 | 2026-11-19 |
| T18.02 | General-task conversations move to chat sessions | todo | T16.12 | 2026-11-19 |
| T18.03 | Retire the Claude desktop hand-off | todo | T16.04, T17.04 | 2026-11-19 |
| T18.04 | Retire the external terminal | todo | T17.04 | 2026-11-19 |
| T18.05 | Settings and project Context wording for v2 | todo | T18.03, T18.04 | 2026-11-19 |

## E19 · v2 release
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T19.01 | Windows installer and the move from v1, with Juan | todo | T14.04, T14.05, T14.06, T14.07, T15.08, T16.06, T16.13, T16.14, T16.17, T18.01, T18.02, T18.03, T18.04, T18.05, T20.03 to T20.10 | 2026-11-24 |
| T19.02 | macOS .dmg built and checked on Juan's Mac | todo | T14.08, T19.01 | 2026-11-19 |
| T19.03 | Real Claude acceptance with Juan | todo | T19.01 | 2026-11-18 |
| T19.04 | v2 cleanup, notices and README | todo | T19.02, T19.03 | 2026-11-24 |
