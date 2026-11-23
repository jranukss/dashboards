- **T16.19** Reload mid-turn shows each item once (QA passed 2026-11-23, round 1, commit 12c63f5, branch ticket/T16.19): reload mid tools (#step-ms), mid long and after Stop shows each item once, the running step finishes in place, `/live` carries `turn` only while a turn runs, a stopped turn reads back as the stopped row; typecheck, lint, 2612 unit, session-page e2e 21, @drag 53 green; no bugs. At merge into v2 one test needs `sessions: []` in its `/api/state` mock (T16.18 cache); your step: reload mid-tool on a real session with the real CLI.
# v2 status

2026-11-21 · 60 tickets in 7 epics · todo 39 · blocked 1 · in-progress 0 · in-code-review 1 · in-qa 0 · in-review 0 · done 19 (counts from the ticket files)

2026-11-22 (tech lead, targeted edit): T16.02 QA round 1 ruled, round 3 list ready; BUG-083, BUG-098 → T16.02, BUG-099 → T16.19, BUG-100 → T18.01.
2026-11-22 (qa engineer): T16.02 QA round 3 passed, now in-review (waiting for Juan).
2026-11-22 (code reviewer): T16.02 round 3 passed, now in-qa (no blocking finding; 2 non-blocking).
2026-11-22 (code reviewer): T16.02 round 2 passed, now in-qa (no blocking finding; 3 non-blocking).
2026-11-22 (code reviewer): T16.02 round 1, changes requested (CR16.02-01 focus return on Close untested, CR16.02-02 permission pill does nothing).
2026-11-22 (tech lead, targeted edit): T16.02 back to in-progress with its questions answered; new T16.18 (61 tickets); counts above not rebuilt.
2026-11-22 (tech lead, targeted edit): T16.02 round-1 questions answered (mode shown as a plain tag until T16.06, `gone` only for sessions not open, CR16.02-03/-05/-06 taken); ready for the engineer's round 2. New T16.19 (reload mid-turn shows each item once; 62 tickets).

Pipeline and rules: `README.md` (same as v1's `plan/README.md`). Juan approved starting v2 before v1's T13.05 (2026-11-19). Ticket worktrees branch from `v2` (made from `v1` at 48d28af); this board and the plan files are committed on `v2` (worktree `dashboards-wt\v2-main`).

History: rebuilt 2026-11-18 (TQ-009 to TQ-018), 2026-11-19 (T14.01 spike, TR-035 and TR-036 answers, Juan's v2 answers incl. TQ-019 C tray, Q-062 A, DQ-012 Ctrl+] / Ctrl+[, TR-037 answers), 2026-11-20 (merges of T14.04, T15.04, T16.09, T15.05; T15.09 from BUG-087 to BUG-089; paused messages Q-067 D, Q-068 A, Q-069 C: T15.10, T16.15 to T16.17). Details in `decisions.md`.

Rebuilt 2026-11-21 from the ticket files after the merges of **T15.06 (b7b27da), T15.09 (0770d0a), T20.01 (8fa29a9)**, and with Juan's Q-070 A, Q-071 B, Q-072 A, Q-073 B and the product owner's TR-040 answer (product 9ff95db) folded in: T15.07 (Remove all route, `removed` / `pauseLifted` items, CR15.06-01 close ends app sessions), new **T15.11** (queued edit hold, Q-075 A assumed), T16.02, T16.15 to T16.17, T17.04 (C-SW-6, Q-074 A assumed). TR-040 closed; TR-041 updated (Remove all, Edit on queued rows). BUG-090 and CR15.09-01 → new **T15.12**; CR20.01-01 → T20.02, CR20.01-02 → T20.03 (and ADR-020), CR20.01-03 → T17.01. Details in `decisions.md` 2026-11-21.

## Next up (dependencies all done)
1. **T15.10** (QA passed, waiting for Juan) The queue pauses and Juan's next turn lifts it (manager.ts, `host/idle.ts`; one line each in `server/app.ts`, `host/main.ts`). Test-first.
2. **T15.07** right after T15.10 (same file, manager.ts), then T15.11.
3. Ready now, in parallel with T15.10 (max 3 agents):
   - **T14.05** (in QA) Native folder dialog, opener and notification click (`electron/main.ts`, `window.ts`).
   - **T14.06** (in review) Claude hooks through the app's executable (`host/main.ts`, `server/app.ts`): overlaps T15.10's one-line edits there; run after T15.10 or rebase.
   - **T20.02** Helper crash recovery and orphan cleanup (`host/main.ts`, `electron/helper.ts`, `server/app.ts` `liveProcesses`): same overlap; after T15.10.

**Full verify owed on v2:** run `npm run verify` on `v2` (after T15.06, T15.09 and T20.01 merged; T14.04's merge ran only unit, e2e:app and @drag; T16.11 had targeted checks) before or with the next batch.

Then, in order:
1. T14.07 → T20.03 → T20.06 → T20.08 → T20.09 (also T16.14) → T20.10 (also T14.05); T20.02 → T20.05.
2. **manager.ts, one at a time: T15.10 → T15.07 → T15.11**; T15.07 → T15.08, T20.07 (also T20.02), T16.02.
3. T16.02 → T16.03 (also T15.12), T16.04, T16.06, T16.19, T16.18 → T16.05 → T16.12, T16.13, T16.14; T16.02 + T16.15 (after TR-041) → T16.16 → T16.17 (also T15.11).
4. T14.07 → T17.01 → T17.03 (also T14.06), T17.02 → T17.04; T20.04 (after T20.02, T15.07, T17.01).
5. E18 (T18.01 to T18.05), then E19 with Juan.

## In progress (senior-engineer)
- None.

## In code review (code-reviewer)
- None.

## In QA (qa-engineer)
- None.

## Waiting for Juan
- **T16.18** Session records in the client cache (QA passed 2026-11-23, round 1, commit 8abc0ca, branch ticket/T16.18): a PATCH on the server changes the open session page header in both tabs with no record fetch; state follows; delete shows not-found; board, drawer edit and Home unchanged; e2e 723 of 724 (one load flake, passed on re-run), @drag 53, e2e:app 13. New minor bug BUG-101 (pre-existing).
- **T16.02** The session page (QA passed 2026-11-22, round 3, commit c0d004d, branch ticket/T16.02): history, streaming, queue, Remove, Stop, Close, area keys, blocking states and markdown all work; the round-1 failures are fixed and walked in a browser (focus after Stop, Remove and "New messages" is never the page body; Ctrl+] and Ctrl+[ show the same ring as Tab; a long log scrolls inside, the page stays at the window height; bullets, circles and numbers show; one `h1`). Light, dark, 360 px. No new bugs; non-blocking CR16.02-09, -10. Screenshots in `dashboards-wt\T16.02\command-center\test-results\qa\T16.02\r3\`.
- **T15.08** (QA passed 2026-11-22, round 1, commit a08ebc8, branch ticket/T15.08): archiving or deleting a project, or deleting a task, stops its working and waiting Claude sessions (46 ms; idle left alone), the dialogs say "2 Claude sessions stop now; their conversations are kept." and "... 2 Claude sessions stop." (light, dark, 360 px), unarchive and Undo bring the task back resumable on the same Claude session, transcripts unchanged. The C-PERM-15 receipt cannot be seen until T16.03 (unit-tested). New minor bug BUG-097.
- **T14.06** (QA passed 2026-11-22, round 1, commit c8af356, branch ticket/T14.06): in the app the hook command is `ELECTRON_RUN_AS_NODE=1 "<app exe>" …`; real restarts on a fixture Claude home: a stale executable is replaced in place (user hook kept, no duplicate, backup written), Remove hooks stays removed across two restarts, the command exits 0 in under 115 ms with and without the helper (10 runs each). Harness hooks row unchanged. New minor bug BUG-096 (comment placement, CR14.06-04). Evidence: C:\Users\Juan Ramirez\Documents\dashboards-wt\T14.06\command-center\test-results\qa\T14.06\.
- **T14.05** (QA passed 2026-11-22, round 1, commit 93d5680, branch ticket/T14.05): Browse uses the native folder dialog in the app (main, origin-checked; foreign origin refused), Open folder opens Explorer (checked for real), a notification click restores a minimised window and opens the drawer; the harness keeps the v1 picker. Needs Juan's hands: the real folder dialog and a real Windows toast click (two short lists in the ticket). New minor bug BUG-095 (notification permission already granted in the app). CR14.05-01: add focusWindow to architecture §2.3 and ADR-013.
- **T14.07** (QA passed 2026-11-22, round 1, commit a4a2ba2, branch ticket/T14.07): `npm run dist:win` builds a 119.2 MiB unsigned NSIS installer and `win-unpacked/`; the packaged exe starts on fixture data (smoke 3/3), light and dark Home checked; asar has no tests, orca, data or SDK platform binary; 8 tray files identical. New minor bug BUG-094.
- **T15.07** (QA passed 2026-11-22, round 1, commit f58b9d7, branch ticket/T15.07): the sessions API (create, send, interrupt, prompts, mode, history, paused and queued message routes, Remove all, chat stream) and the close that ends app sessions. Backend only. New minor bug BUG-093 (archived project's session still takes Send).
- **T15.11** (QA passed 2026-11-22, round 1, commit 31f8da4, branch ticket/T15.11): the edit hold on a queued message (hold, renew, release, Save, lapse after 120 s, Stop drops it, "Claude already has this message." 409, archived 409, guard 403). Backend only. No new bugs; CR15.11-01 (client drops `code`) is for T16.17's wording.
- **T15.10** (QA passed 2026-11-21, round 1, commit ce03b24, branch ticket/T15.10): the queue pauses after Stop, an error or a crash; Juan's next turn lifts it. Backend only. No new bugs.
- **T15.12** (QA passed 2026-11-21, round 1, commit 352a432, branch ticket/T15.12): invisible-only answers refused, long tool name capped. Backend only. New minor bugs BUG-091, BUG-092.
- No ticket in review. Merged into v2 2026-11-20: T15.06 (b7b27da), T15.09 (0770d0a), T20.01 (8fa29a9), T14.04 (3db0dc5), T15.04 (53dbbd8), T16.09 (2a270a1), T15.05 (28424d0). Their worktrees `dashboards-wt\T15.06`, `T15.09`, `T20.01` still exist (remove when convenient).
- Product questions open with assumed answers (product owner's, 9ff95db): **Q-074 A** (a turn typed in the terminal does not send paused messages; T17.04 AC 15), **Q-075 A** (a queued message's edit hold lapses within 2 minutes of the page closing; T15.11 AC 5, T16.17 AC 8).
- Quit and stop Claude: T20.06 follows Orca (force-kill at once, 6.5 s; `decisions.md` 2026-11-20). Orca always asks first, unlike DQ-015 A (assumed): still Juan's call.
- **Not sent** (agents unreachable; the main thread relays them): TR-038 (TerminalPane name and description, ux-designer, non-blocking), **TR-041** (Composer paused rows, updated 2026-11-21 with Remove all and Edit on queued rows; ux-designer; blocks T16.15).
- Assumed pending Juan (designer's): DQ-014 B, DQ-015 A, DQ-016 A, DQ-017 A (`open-questions.md`).
- The design system and canvas working copies are not yet republished to claude.ai (permission prompt in the designer's run); the port uses the working copy.
- T14.08 is done; its POSIX-only tests skip on Windows, the real check is T19.02.
- Answered 2026-11-20: Q-067 D, Q-068 A, Q-069 C, Q-070 A, Q-071 B, Q-072 A, Q-073 B (paused messages; TR-039 and TR-040 closed). Answered 2026-11-19: Q-055 C, Q-056 to Q-061 A, Q-062 A (changed), Q-063 B, Q-064 A, Q-065 A, Q-066 C; DQ-010, DQ-011, DQ-013 A; DQ-012 Ctrl+] / Ctrl+[ (changed); TQ-019 C (changed), TQ-020 A, TQ-021 A, TQ-022 B (changed). Answered 2026-11-18: TQ-009 to TQ-016; TQ-017, TQ-018 applied with the recommendation.

## Blocked
- T16.15 Port the Composer's paused rows: waits for TR-041 (the designer draws paused rows, Remove all and Edit on queued rows in the Composer). Unblocks T16.16 and T16.17.

## Bugs
- Open for v2: BUG-097 (minor; T15.08 "Stopped by you" only in History), BUG-085 (minor; T15.06/T15.07 read model and transcript from the record), BUG-086 (minor, also in v1). BUG-090 triaged into T15.12 (2026-11-21). BUG-087 to BUG-089 fixed by T15.09 (merged). BUG-077 is closed by T18.03 (TQ-009 = A).

## E14 · Electron foundation
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T14.01 | Spike: versions, native modules and the detached helper on Windows | done | T13.05 | 2026-11-19 |
| T14.02 | The app opens in an Electron window, served by the v1 server in a helper process | done | T14.01 | 2026-11-19 |
| T14.03 | Playwright runs the Electron app on fixture data | done | T14.02 | 2026-11-19 |
| T14.04 | Data in the app's folder, with a one-time copy of v1's store | done | T14.02 | 2026-11-20 |
| T14.05 | Native folder dialog, opener and notification click | in-review | T14.03 | 2026-11-22 |
| T14.06 | Claude hooks run through the app's executable | in-review | T14.03 | 2026-11-22 |
| T14.07 | Windows package builds and the unpacked app starts | in-qa | T14.03 | 2026-11-22 |
| T14.08 | Host code ready for macOS (PATH, process groups, menu, folders) | done | T14.02 | 2026-11-19 |

## E20 · Background helper
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T20.01 | The helper runs detached, is adopted on app start and survives quitting | done | T14.03 | 2026-11-21 |
| T20.02 | Helper crash recovery and orphan cleanup | in-code-review | T20.01, T15.02 | 2026-11-23 |
| T20.03 | Stop the helper, version changes and installers | todo | T20.01, T14.07 | 2026-11-21 |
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
| T15.10 | The queue pauses after Stop, an error or a crash, and Juan's next turn lifts it (Paused messages in the manager) | in-code-review | T15.06, T20.01 | 2026-11-21 |
| T15.07 | Sessions API, chat events and history (with the paused-message routes; close ends app sessions) | in-qa | T15.10 | 2026-11-22 |
| T15.11 | The edit hold on a queued message (the queue waits at it; lapses 2 minutes after the page closes) | in-review | T15.07 | 2026-11-22 |
| T15.08 | Archiving or deleting stops the Claude sessions it owns | in-review | T15.07 | 2026-11-22 |
| T15.09 | What Juan approves is complete and clean (prompt summaries, sanitising, every question answered) | done | T15.05 | 2026-11-21 |
| T15.12 | An answer of only invisible characters is refused, and a long tool name cannot stretch the summary | in-qa | T15.09 | 2026-11-21 |

## E16 · Chat view
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T16.01 | v2 tokens, icons and the session atoms (Choice, SessionBadge, Prose, CodeBlock) | done | none | 2026-11-19 |
| T16.02 | The session page: history, streaming, send, queue, stop | in-review | T16.07, T16.09, T15.07 | 2026-11-22 |
| T16.03 | Docked permission, question and plan cards, and Respond opens them | todo | T16.02, T16.08, T15.09, T15.12 | 2026-11-21 |
| T16.04 | Start in Claude opens an in-app session | todo | T16.02 | 2026-11-19 |
| T16.05 | The project's Claude sessions tab and New session | todo | T16.02, T16.18 | 2026-11-22 |
| T16.06 | Permission-mode and model pills in the composer | todo | T16.02 | 2026-11-22 |
| T16.07 | Port ActivityGroup, SessionNote, SessionRow and the ChatMessage plain variant | done | T16.01 | 2026-11-19 |
| T16.08 | Port PermissionCard (with the plan card) and QuestionCard | done | T16.01 | 2026-11-19 |
| T16.09 | Port Composer, SessionHeader and SessionLog | done | T16.01, T16.10 | 2026-11-20 |
| T16.10 | Menu: radio items, second lines, open upwards, and the v2 focus pattern (re-check the Move menu) | done | none | 2026-11-19 |
| T16.11 | Port TerminalPane, StartupNotice and the AttentionPanel request tags | done | T16.01 | 2026-11-19 |
| T16.12 | General conversations page and New conversation | todo | T16.05, T16.18 | 2026-11-22 |
| T16.13 | Rename a session and delete project or general sessions with Undo | todo | T16.05, T16.18 | 2026-11-22 |
| T16.14 | Sessions on Home: Waiting rows with tags, owner lines and counts | todo | T16.03, T16.05, T16.11, T16.18 | 2026-11-22 |
| T16.15 | Port the Composer's paused rows (Paused tag, Send, Edit, Remove, Resume, Remove all, edit in place on paused and queued rows) | blocked | T16.09 (and TR-041) | 2026-11-21 |
| T16.16 | Paused messages on the session page (Send, Remove, Resume, Remove all; Juan's next turn sends them) | todo | T16.02, T16.15, T15.07 | 2026-11-21 |
| T16.17 | Edit a paused or queued message in place (the queue waits while a queued message is edited) | todo | T16.16, T15.11 | 2026-11-21 |
| T16.18 | Session records in the client cache (lists, Home and the session page read live records) | in-review | T16.02 | 2026-11-23 |
| T16.19 | Reload mid-turn shows each item once (transcript and stream do not overlap) | in-qa | T16.02 | 2026-11-23 |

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
| T19.01 | Windows installer and the move from v1, with Juan | todo | T14.04, T14.05, T14.06, T14.07, T15.08, T16.06, T16.13, T16.14, T16.17, T18.01, T18.02, T18.03, T18.04, T18.05, T20.03 to T20.10 | 2026-11-20 |
| T19.02 | macOS .dmg built and checked on Juan's Mac | todo | T14.08, T19.01 | 2026-11-19 |
| T19.03 | Real Claude acceptance with Juan | todo | T19.01 | 2026-11-18 |
| T19.04 | v2 cleanup, notices and README | todo | T19.02, T19.03 | 2026-11-18 |
