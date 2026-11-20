# v2 status

2026-11-20 · 58 tickets in 7 epics · todo 39 · blocked 1 · in-progress 0 · in-code-review 1 · in-qa 0 · in-review 1 · done 16 (counts from the ticket files)

Pipeline and rules: `README.md` (same as v1's `plan/README.md`). Juan approved starting v2 before v1's T13.05 (2026-11-19). Ticket worktrees branch from `v2` (made from `v1` at 48d28af); plan files and this board stay on `v1` until T13.05 is done.

Rebuilt 2026-11-18 after Juan's answers to TQ-009 to TQ-016 (TQ-017 and TQ-018 applied with the recommendation by the main thread). Updated 2026-11-19 with the T14.01 spike findings (`architecture.md` §2.2), then (overnight) with the answers to TR-035 and TR-036 (13 tickets added; details in `decisions.md`).

Rebuilt 2026-11-19 from the ticket files after Juan's answers to the v2 questions: all assumed answers confirmed except **TQ-019 = C** (a tray icon like Orca's: ADR-021, new T20.08 to T20.10), **Q-062 = A** (no one-time notice: removed from T20.07) and **DQ-012 = Ctrl+] / Ctrl+[** (T17.02, T17.04, T16.11, T19.02). T20.02, T20.04, T20.06, T19.01 updated. TR-037 (tray copy and icons, attention rule, no notice, new keys) written for the product owner and ux-designer.

Updated 2026-11-19 with the TR-037 answers (designer 98e51e5, product owner 128ba41): v2 design questions renumbered DQ-010 to DQ-013; DQ-014 B, DQ-015 A, DQ-016 A, DQ-017 A assumed pending Juan; final tray copy and images (T14.07 ships them); the tray's waiting number = Home's header count (T20.09 now depends on T16.14); Quit and stop Claude's confirm, Settings button and 10 s failure path (T20.06, now M); area keys Ctrl+] / Ctrl+[ across T16.02, T16.03, T17.02, T17.04; terminal name C-TERM-4 plus description C-TERM-5 (T16.11; TR-038 to the designer, not sent). Changed: T14.07, T16.02, T16.03, T16.11, T16.14, T17.02, T17.04, T18.05, T19.01, T19.02, T20.06 to T20.10.

Synced 2026-11-20 after the merges of T14.04 (3db0dc5), T15.04 (53dbbd8), T16.09 (2a270a1) and T15.05 (28424d0). New T15.09 (BUG-087 to BUG-089, before T16.03); CR15.04-01..03 folded into T15.06; CR16.09-02 into T16.02 (AC 6a); TR-039 written (not sent). Details in `decisions.md` 2026-11-20.

Updated 2026-11-20 with Juan's paused-message answers (Q-067 D, Q-068 A, Q-069 C; product b6e42a3; Q-070 B to Q-073 A assumed): TR-039 closed; T15.06 AC 10 narrowed (no `unsent`); new **T15.10** (the queue pauses, manager and idle exit, test-first), **T16.15** (Composer paused rows, blocked on TR-041), **T16.16** (Send, Remove, Resume on the page), **T16.17** (Edit). T15.07 now depends on T15.10 and adds the message routes; T16.02 AC 6b, T17.04, T19.01 updated. TR-040 and TR-041 written (not sent). Details in `decisions.md`.

## Next up (dependencies all done)
1. **T15.06** An app session drives its task's status. Work is already on `ticket/T15.06` (cc5aea4; the ticket file still says `todo`): AC 10 is now only "never delivered after a death" (no `unsent`); replace the TODO in `died` with the T15.10 pointer, then code review. Rebase on `v2` first if T20.01 has merged (one block in `server/app.ts`).
2. **T15.09** (in code review) Prompt summaries, sanitising, every question answered (`prompts.ts` only; parallel with T15.06).

Ready but wait for T20.01's merge (they edit files changed on `ticket/T20.01`): T14.05 (`electron/main.ts`, `window.ts`), T14.06 (`host/main.ts`, `server/app.ts`), T14.07 (`tests/e2e-app/launch.ts`).

Full verify owed on v2: T14.04's merge ran only unit, e2e:app and @drag; T16.11 had targeted checks. Run `npm run verify` on v2 at the next batch.

Then, in order:
1. T20.01 → T20.02 → T20.05; T14.07 → T20.03 → T20.06 → T20.08 → T20.09 (also T15.06, T16.14) → T20.10 (also T14.05).
2. **manager.ts, one at a time: T15.06 → T15.10 (also T20.01) → T15.07** → T15.08, T20.07; T15.07 → T16.02.
3. T16.02 → T16.03 (also T15.09), T16.04, T16.05, T16.06 → T16.12, T16.13, T16.14; T16.02 + T16.15 (after TR-041) → T16.16 → T16.17.
4. T14.07 → T17.01 → T17.03 (also T14.06, T15.06), T17.02 → T17.04; T20.04 (after T20.02, T15.07, T17.01).
5. E18 (T18.01 to T18.05), then E19 with Juan.

## In progress (senior-engineer)
- T15.06: commit cc5aea4 on `ticket/T15.06`; ticket file not yet moved to `in-progress` (the engineer's step).

## In code review (code-reviewer)
- T15.09 What Juan approves is complete and clean.

## In QA (qa-engineer)
- None.

## Waiting for Juan
- T20.01 The helper runs detached, is adopted on app start and survives quitting (`ticket/T20.01`, QA passed 2026-11-20, round 1). Merged into v2 2026-11-20: T14.04 (3db0dc5), T15.04 (53dbbd8), T16.09 (2a270a1), T15.05 (28424d0). Merged 2026-11-19: T15.02, T14.03, T15.03, T16.07, T16.10, T16.11.
- Product questions open with assumed answers (product owner's, b6e42a3): Q-070 B (Send on one paused message does not release the others), Q-071 A (queued rows not editable), Q-072 A (paused messages live as long as the helper), Q-073 A (no Remove all). Built into T15.10, T16.16, T16.17.
- T14.08 is done; its POSIX-only tests skip on Windows, the real check is T19.02.
- Quit and stop Claude: T20.06 follows Orca (force-kill at once, 6.5 s; `decisions.md` 2026-11-20). Orca always asks first, unlike DQ-015 A (assumed): still Juan's call.
- **Not sent** (agents unreachable; the main thread relays them): TR-038 (TerminalPane name and description, ux-designer, non-blocking), TR-040 (paused messages: archived projects and the idle exit; Stop and switch; product owner, non-blocking, A and A assumed), **TR-041** (Composer paused rows, ux-designer; blocks T16.15).
- Assumed pending Juan (designer's): DQ-014 B, DQ-015 A, DQ-016 A, DQ-017 A (`open-questions.md`).
- The design system and canvas working copies are not yet republished to claude.ai (permission prompt in the designer's run); the port uses the working copy.
- Answered 2026-11-20: Q-067 D, Q-068 A, Q-069 C (paused messages; TR-039 closed). Answered 2026-11-19: Q-055 C, Q-056 to Q-061 A, Q-062 A (changed), Q-063 B, Q-064 A, Q-065 A, Q-066 C; DQ-010, DQ-011, DQ-013 A; DQ-012 Ctrl+] / Ctrl+[ (changed); TQ-019 C (changed), TQ-020 A, TQ-021 A, TQ-022 B (changed). Answered 2026-11-18: TQ-009 to TQ-016; TQ-017, TQ-018 applied with the recommendation.

## Blocked
- T16.15 Port the Composer's paused rows: waits for TR-041 (the designer draws paused rows in the Composer). Unblocks T16.16 and T16.17.

## Bugs
- Open for v2: BUG-085 (minor; T15.06/T15.07 read model and transcript from the record), BUG-086 (minor, also in v1). BUG-087 to BUG-089 triaged into T15.09 (2026-11-20). BUG-077 is closed by T18.03 (TQ-009 = A).

## E14 · Electron foundation
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T14.01 | Spike: versions, native modules and the detached helper on Windows | done | T13.05 | 2026-11-19 |
| T14.02 | The app opens in an Electron window, served by the v1 server in a helper process | done | T14.01 | 2026-11-19 |
| T14.03 | Playwright runs the Electron app on fixture data | done | T14.02 | 2026-11-19 |
| T14.04 | Data in the app's folder, with a one-time copy of v1's store | done | T14.02 | 2026-11-20 |
| T14.05 | Native folder dialog, opener and notification click | todo | T14.03 | 2026-11-18 |
| T14.06 | Claude hooks run through the app's executable | todo | T14.03 | 2026-11-18 |
| T14.07 | Windows package builds and the unpacked app starts | todo | T14.03 | 2026-11-19 |
| T14.08 | Host code ready for macOS (PATH, process groups, menu, folders) | done | T14.02 | 2026-11-19 |

## E20 · Background helper
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T20.01 | The helper runs detached, is adopted on app start and survives quitting | in-review | T14.03 | 2026-11-20 |
| T20.02 | Helper crash recovery and orphan cleanup | todo | T20.01, T15.02 | 2026-11-19 |
| T20.03 | Stop the helper, version changes and installers | todo | T20.01, T14.07 | 2026-11-19 |
| T20.04 | Sessions keep running after quit and reconnect on reopen | todo | T20.02, T15.07, T17.01 | 2026-11-19 |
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
| T15.06 | An app session drives its task's status, toasts and notifications | todo | T15.05 | 2026-11-20 |
| T15.10 | The queue pauses after Stop, an error or a crash (Paused messages in the manager) | todo | T15.06, T20.01 | 2026-11-20 |
| T15.07 | Sessions API, chat events and history (with the paused-message routes) | todo | T15.10 | 2026-11-20 |
| T15.08 | Archiving or deleting stops the Claude sessions it owns | todo | T15.07 | 2026-11-19 |
| T15.09 | What Juan approves is complete and clean (prompt summaries, sanitising, every question answered) | in-code-review | T15.05 | 2026-11-20 |

## E16 · Chat view
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T16.01 | v2 tokens, icons and the session atoms (Choice, SessionBadge, Prose, CodeBlock) | done | none | 2026-11-19 |
| T16.02 | The session page: history, streaming, send, queue, stop | todo | T16.07, T16.09, T15.07 | 2026-11-20 |
| T16.03 | Docked permission, question and plan cards, and Respond opens them | todo | T16.02, T16.08, T15.09 | 2026-11-20 |
| T16.04 | Start in Claude opens an in-app session | todo | T16.02 | 2026-11-19 |
| T16.05 | The project's Claude sessions tab and New session | todo | T16.02 | 2026-11-19 |
| T16.06 | Permission-mode and model pills in the composer | todo | T16.02 | 2026-11-19 |
| T16.07 | Port ActivityGroup, SessionNote, SessionRow and the ChatMessage plain variant | done | T16.01 | 2026-11-19 |
| T16.08 | Port PermissionCard (with the plan card) and QuestionCard | done | T16.01 | 2026-11-19 |
| T16.09 | Port Composer, SessionHeader and SessionLog | done | T16.01, T16.10 | 2026-11-20 |
| T16.10 | Menu: radio items, second lines, open upwards, and the v2 focus pattern (re-check the Move menu) | done | none | 2026-11-19 |
| T16.11 | Port TerminalPane, StartupNotice and the AttentionPanel request tags | done | T16.01 | 2026-11-19 |
| T16.12 | General conversations page and New conversation | todo | T16.05 | 2026-11-19 |
| T16.13 | Rename a session and delete project or general sessions with Undo | todo | T16.05 | 2026-11-19 |
| T16.14 | Sessions on Home: Waiting rows with tags, owner lines and counts | todo | T16.03, T16.05, T16.11 | 2026-11-19 |
| T16.15 | Port the Composer's paused rows (Paused tag, Send, Edit, Remove, Resume, edit in place) | blocked | T16.09 (and TR-041) | 2026-11-20 |
| T16.16 | Paused messages on the session page (Send, Remove, Resume) | todo | T16.02, T16.15, T15.07 | 2026-11-20 |
| T16.17 | Edit a paused message in place | todo | T16.16 | 2026-11-20 |

## E17 · Terminal view
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T17.01 | PTY manager in the helper and the terminal WebSocket | todo | T15.02, T15.04, T14.07 | 2026-11-18 |
| T17.02 | The terminal pane (xterm.js in our design) | todo | T17.01, T16.11, T16.02 | 2026-11-19 |
| T17.03 | Terminal sessions drive task status through hooks | todo | T17.01, T14.06, T15.06 | 2026-11-19 |
| T17.04 | Switch a session between chat and terminal | todo | T17.02, T17.03, T16.02 | 2026-11-20 |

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
