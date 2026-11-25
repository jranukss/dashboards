# v2 status

2026-11-24 · 69 tickets in 7 epics · todo 24 · blocked 1 · in-progress 0 · in-code-review 4 · in-qa 0 · in-review 5 · done 35 (counts from the ticket files)

Rebuilt 2026-11-24 (tech lead) from the ticket files: T20.03 done (merge 4df5579); T16.03 done (merge b1db3a7); T17.01 QA passed → in-review (rebase on T20.03, then merge). Review findings ruled: CR16.03-02 → T16.23, CR16.03-05 → T16.22 (assumed pending TR-044), CR16.03-06 and CR17.01-03 recorded in architecture §5.6 and §5.2, CR17.01-01/-02 → T17.05 (T17.02 now depends on it). Bugs: BUG-107 won't fix, BUG-108 → T20.11, BUG-109 → T20.12. Details in `decisions.md` 2026-11-24.

Pipeline and rules: `README.md` (same as v1's `plan/README.md`). Ticket worktrees branch from `v2`; this board and the plan files are committed on `v2` (worktree `dashboards-wt\v2-main`). Up to three agents at a time; `manager.ts` one ticket at a time.

History: rebuilt 2026-11-18 (TQ-009 to TQ-018), 2026-11-19 (T14.01 spike, TR-035/TR-036 answers, Juan's v2 answers), 2026-11-20 (paused messages Q-067 D, Q-068 A, Q-069 C), 2026-11-21 (Q-070 to Q-073, TR-040), 2026-11-22 (T16.02 rounds, T16.18, T16.19), 2026-11-23 (T20.02 rulings, T16.20), 2026-11-24 (T16.05 bugs, T20.03 rulings; TQ-023 and the T16.05/T16.06 merges; then the T20.03 and T16.03 merges and the T16.03/T17.01 findings). Details in `decisions.md`.

Waiting for Juan: **T17.03** QA passed 2026-11-25 (commit a37c051; terminal status via hooks driven in the real app; full verify, e2e:app and @drag green apart from load-only flakes that pass alone); merge after approval. **T16.23** QA passed 2026-11-24 (commit de42d08, a real Windows notification seen); merge after approval.

## Next up (dependencies all done; max 3 agents: only T17.01's rebase on T20.03 is pending, so two or three slots are free)
1. **T16.14** Sessions on Home (T16.03 merged). Unblocks T16.23 and T20.09's count.
3. **T20.06** Quit and stop Claude (start of the longest chain: T20.08 → T20.09 → T20.10). **Not at the same time as T20.11** (both touch `stopAll`).
7. **T20.07** The sidebar's helper line (S; T20.03's `GET /api/host` `waitingSessions` is now on v2).
8. **T20.05** Whole-window helper pages (shares `electron/helper.ts`; T20.03 is merged, so no conflict left).
9. **T20.12** crash.spec flake (BUG-109; S, test-only, parallel with anything). Cheap; removes a failure from every e2e-app run.
10. **T20.11** One stopped row after an app stop (BUG-108; S). Not with T16.21 or T20.06.
11. **T16.22** Pinned docked footer (S; assumed pending TR-044: hold it if you prefer to wait for the designer).

Waiting on a merge first:
- After **T17.01** merges: T17.05 (S; before T17.02), T17.03, T20.04; then T17.02 (needs T17.05).
- After **T16.14** merges: T16.23.

Order after that:
1. T20.06 → T20.08 → T20.09 (also T16.14) → T20.10 (also T14.05); T20.04 (after T17.01).
2. T16.03 → T16.14 → T16.23; T16.03 → T16.22; T16.12 → T18.02; T16.04 → T18.01.
3. T16.15 (after TR-041) → T16.16 → T16.17.
4. T17.01 → T17.05 → T17.02; T17.03 → T17.04 → T18.03, T18.04 → T18.05.
5. E19 with Juan.

## In progress (senior-engineer)
- **T17.04** Switch a session between chat and terminal (branch `ticket/T17.04`, started 2026-11-25).

## In code review (code-reviewer)
- **T17.05** Child env and terminal input cap (branch `ticket/T17.05`, round 2 code review passed, QA passed, waiting for Juan, commit e0efabd).

## In QA (qa-engineer)
- (none)

## Waiting for Juan
- **T20.12** (in-review, branch `ticket/T20.12`, tested at dbd7267, not merged) QA passed round 1: test-only; the two changed crash tests 10 of 10 in every run, e2e-app 27, diff adds only waits. Whole crash.spec is not 50 of 50 on a busy machine: the unrelated "dies 4 times" test flakes (also on the pre-change spec) = BUG-114. verify: 4 load-only e2e failures that passed alone.
- **T16.13** (in-review, branch `ticket/T16.13`, tested at bb14aec, not merged) QA passed round 1: verify green (unit 2998, e2e 799, e2e-app 27), @drag 53, every AC walked in a browser (rename, 409 keeps typed title, task rename, delete with Undo, working session Stopped by you, late Undo toast, axe light and dark, 360 px). Merging into v2 now conflicts in SessionPage.tsx and SessionPage.test.tsx (T17.02): resolve at merge. BUG-113 minor.
- **T17.02** (in-review, branch `ticket/T17.02`, tested at 2274f02, not merged) QA passed round 3: QA17.02-02 fixed (real keys: Tab and Shift+Tab reach Start again and Try again in exited and failed, Enter and Space restart with focus in the terminal; Ctrl+] / Ctrl+[ work from the header and the buttons; live Tab still goes to Claude, stub log 09), BUG-112 wording, copy toast, real clipboard, link by hand, 360 px, axe all pass. Verify green apart from load-only e2e failures that pass alone (respond T07.06, command-bar T11.02), e2e-app 37 of 38 (link test under load, passes alone), @drag 53 (quiet). Screenshots in `C:/Users/Juan Ramirez/Documents/dashboards-wt/T17.02/command-center/test-results/qa/T17.02/` (`r3-*.png`).
- **T16.12** (in-review, branch `ticket/T16.12`, tested at 38c4df9, not merged) QA passed round 1: verify green apart from one load-only e2e failure (drawer T06.05) that passed alone, e2e-app 27, @drag 53; every AC walked in a browser, axe clean on /conversations and /conversations/new in light, dark, 1440 and 360. Screenshots `dashboards-wtT16.12mmand-center	est-resultsqaT16.12`.
- **T16.21** (in-review, branch `ticket/T16.21`, tested at cdd8bfe, not merged) QA passed round 1: verify green (unit 2965, e2e 778 with one load-only failure that passed alone, e2e-app 27, @drag 53), every AC walked in a browser (quick reply, tools, create-then-navigate, long, permission, second message, slow /history), axe clean, console clean. Screenshots in `C:/Users/Juan Ramirez/Documents/dashboards-wt/T16.21/command-center/test-results/qa/T16.21/`.
- **T16.04** (in-review, branch `ticket/T16.04`, tested at 826aabe, not merged) QA passed round 2: QA16.04-01 fixed (focus stays in the drawer after Don't open, Tab stays inside, Escape closes it), every AC walked in a browser; full verify: unit 2946, e2e 774 (every `@drag` test in it); e2e:app 27 passed once its load-only failures re-ran alone at `--workers=1`. Screenshots (`r2-*.png`) in `C:\Users\Juan Ramirez\Documents\dashboards-wt\T16.04\command-center\test-results\qa\T16.04\`.
- **T16.14** (in-review, branch `ticket/T16.14`, tested at 919e5ba, not merged) QA passed: verify green (unit 2868, e2e 763, e2e-app 22), every AC walked in a browser, axe clean light/dark/360. Screenshots in `C:UsersJuan RamirezDocumentsdashboards-wtT16.14command-center	est-resultsqaT16.14` (01-mixed-light.png, 10-stopped-dark-360.png).
- **T17.01** (in-review, branch `ticket/T17.01`, tested at 13b5efb, not merged) QA passed: verify green apart from load-only e2e failures that passed alone, e2e-app 22 passed, the `dist:dir` app runs the PTY. **Before merging:** the engineer rebases on v2 (T20.03 conflicts in `host/main.ts` and `server/app.ts`) and re-runs `npm run verify`. No UI.
- **T14.05** (in-review, not merged) Native folder dialog, opener and notification click: two hand checks in the app, the real folder picker (Browse) and a real Windows toast click that restores the window and opens the drawer (lists in the ticket). Merge only after both.
- **T20.03** (merged, done) optional hand check: double click Stop background helper in the real app; it restarts once and stays on Settings. Screenshots in `C:\Users\Juan Ramirez\Documents\dashboards-wt\T20.03\command-center\test-results\qa\T20.03\`.
- **T20.02** (merged, done) optional hand check: kill the helper in Task Manager during a real working Claude session; the page should say "Stopped because the background helper restarted." and no claude.exe tree of it should remain. Screenshots in `C:\Users\Juan Ramirez\Documents\dashboards-wt\T20.02\command-center\test-results\qa\T20.02\`.
- **T16.19** (merged, done) real-CLI reload check: in a real session run a long Bash step (`sleep 60`) and reload mid-step: each item shows once and the step finishes in place; then Stop and reload: the log shows "Stopped by you" and no "You said: [Request interrupted by user]".
- **T16.02** (merged, done) the session page's visual look, if you want to see it (screenshots in `dashboards-wt\T16.02\command-center\test-results\qa\T16.02\r3\`).
- Product questions open with assumed answers: Q-074 A (terminal turns do not send paused messages; T17.04), Q-075 A (queued edit hold lapses within 2 minutes; T16.17), Q-057 A (sessions without a task on Home and in toasts; T16.14, T16.23). Designer's DQ-014 B, DQ-015 A, DQ-016 A, DQ-017 A (`open-questions.md`). Quit and stop Claude follows Orca (force-kill, 6.5 s); Orca always asks first, unlike DQ-015 A: your call.
- **Not sent** (agents unreachable; the main thread relays them): TR-038 (TerminalPane name, ux-designer, non-blocking), **TR-041** (Composer paused rows; blocks T16.15), TR-043 (C-SES-13 without the comma, product owner; record update for TQ-023 A), TR-044 (pinned docked footer, ux-designer; T16.22 assumes A).

## Blocked
- **T16.15** Port the Composer's paused rows: waits for TR-041 (the designer draws paused rows, Remove all and Edit on queued rows). Unblocks T16.16 and T16.17.

## Bugs
- Triaged 2026-11-24: BUG-107 won't fix (console line only), BUG-108 → T20.11, BUG-109 → T20.12; earlier the same day BUG-104 → T16.21, BUG-105 resolved (TQ-023 A), BUG-106 fixed (merge ac884b5). Earlier: BUG-101 → T16.20, BUG-098 → T16.02, BUG-099 → T16.19, BUG-100 → T18.01, BUG-090 → T15.12, BUG-087 to BUG-089 → T15.09.
- Open, not yet triaged (all minor): 13 (BUG-085, BUG-086, BUG-091 to BUG-097, BUG-102, BUG-103, and from T16.03 QA BUG-110 zero-width Other answer, BUG-111 dock leaves the log 32 px).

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
| T20.03 | Stop the helper, version changes and installers | done | T20.01, T14.07, T20.02 | 2026-11-24 |
| T20.04 | Sessions keep running after quit and reconnect on reopen | todo | T20.02, T15.07, T17.01 | 2026-11-18 |
| T20.05 | Whole-window helper pages: couldn't start, keeps stopping, can't tell | todo | T20.02, T16.11 | 2026-11-19 |
| T20.06 | Quit and stop Claude | in-progress | T20.03, T20.02 | 2026-11-25 |
| T20.07 | The sidebar's helper line | todo | T20.02, T15.07 | 2026-11-19 |
| T20.08 | A tray icon while the app runs, and Orca's close behaviour per platform | todo | T20.06, T20.02, T14.08, T14.07 | 2026-11-19 |
| T20.09 | The tray shows when Claude needs Juan (attention icon, tooltip, Dock badge) | todo | T20.08, T15.06, T16.14 | 2026-11-19 |
| T20.10 | macOS notifications while the app runs with no window | todo | T20.09, T14.05 | 2026-11-19 |
| T20.11 | A session stopped by the app shows one stopped row, never "Stopped by you" (BUG-108) | todo | T20.03 | 2026-11-24 |
| T20.12 | crash.spec waits for the new helper's origin before navigating (BUG-109) | in-review | T20.02 | 2026-11-25 |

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
| T16.03 | Docked permission, question and plan cards, and Respond opens them | done | T16.02, T16.08, T15.09, T15.12, T20.02 | 2026-11-24 |
| T16.04 | Start in Claude opens an in-app session | in-review | T16.02, T16.18 | 2026-11-24 |
| T16.05 | The project's Claude sessions tab and New session | done | T16.02, T16.18 | 2026-11-24 |
| T16.06 | Permission-mode and model pills in the composer | done | T16.02 | 2026-11-24 |
| T16.07 | Port ActivityGroup, SessionNote, SessionRow and the ChatMessage plain variant | done | T16.01 | 2026-11-19 |
| T16.08 | Port PermissionCard (with the plan card) and QuestionCard | done | T16.01 | 2026-11-19 |
| T16.09 | Port Composer, SessionHeader and SessionLog | done | T16.01, T16.10 | 2026-11-20 |
| T16.10 | Menu: radio items, second lines, open upwards, and the v2 focus pattern | done | none | 2026-11-19 |
| T16.11 | Port TerminalPane, StartupNotice and the AttentionPanel request tags | done | T16.01 | 2026-11-19 |
| T16.12 | General conversations page and New conversation | in-review | T16.05, T16.18 | 2026-11-25 |
| T16.13 | Rename a session and delete project or general sessions with Undo | in-qa | T16.05, T16.18 | 2026-11-25 |
| T16.14 | Sessions on Home: Waiting rows with tags, owner lines and counts | in-review | T16.03, T16.05, T16.11, T16.18 | 2026-11-24 |
| T16.15 | Port the Composer's paused rows | blocked | T16.09 (and TR-041) | 2026-11-21 |
| T16.16 | Paused messages on the session page | todo | T16.02, T16.15, T15.07 | 2026-11-21 |
| T16.17 | Edit a paused or queued message in place | todo | T16.16, T15.11 | 2026-11-21 |
| T16.18 | Session records in the client cache | done | T16.02 | 2026-11-23 |
| T16.19 | Reload mid-turn shows each item once | done | T16.02 | 2026-11-23 |
| T16.20 | The board stays still when only a session changes (BUG-101) | done | T16.18 | 2026-11-24 |
| T16.21 | A turn that ends before the session page loads shows once (BUG-104) | in-review | T16.05 | 2026-11-24 |
| T16.22 | A docked card keeps its buttons in view while its body scrolls (assumed pending TR-044) | todo | T16.03 | 2026-11-24 |
| T16.23 | Project sessions and general conversations raise the "needs an answer" toast and notification | in-review | T16.03, T16.14 | 2026-11-24 |

## E17 · Terminal view
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T17.01 | PTY manager in the helper and the terminal WebSocket | in-review | T15.02, T15.04, T14.07 | 2026-11-24 |
| T17.02 | The terminal pane (xterm.js in our design) | in-review | T17.01, T17.05, T16.11, T16.02 | 2026-11-24 |
| T17.03 | Terminal sessions drive task status through hooks | in-qa | T17.01, T14.06, T15.06 | 2026-11-25 |
| T17.04 | Switch a session between chat and terminal | in-progress | T17.02, T17.03, T16.02 | 2026-11-21 |
| T17.05 | Programs started by the app do not inherit ELECTRON_RUN_AS_NODE; the terminal input cap counts bytes | in-review | T17.01 | 2026-11-24 |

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
