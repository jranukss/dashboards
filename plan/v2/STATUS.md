# v2 status

2026-11-19 · 53 tickets in 7 epics · todo 47 · blocked 0 · in-progress 0 · in-code-review 1 · in-qa 0 · in-review 1 · done 4 (counts from the ticket files)

Pipeline and rules: `README.md` (same as v1's `plan/README.md`). Juan approved starting v2 before v1's T13.05 (2026-11-19). Ticket worktrees branch from `v2` (made from `v1` at 48d28af); plan files and this board stay on `v1` until T13.05 is done.

Rebuilt 2026-11-18 after Juan's answers to TQ-009 to TQ-016 (TQ-017 and TQ-018 applied with the recommendation by the main thread). Updated 2026-11-19 with the T14.01 spike findings (`architecture.md` §2.2), then (overnight) with the answers to TR-035 and TR-036 (13 tickets added; details in `decisions.md`).

Rebuilt 2026-11-19 from the ticket files after Juan's answers to the v2 questions: all assumed answers confirmed except **TQ-019 = C** (a tray icon like Orca's: ADR-021, new T20.08 to T20.10), **Q-062 = A** (no one-time notice: removed from T20.07) and **DQ-008 (v2) = Ctrl+] / Ctrl+[** (T17.02, T17.04, T16.11, T19.02). T20.02, T20.04, T20.06, T19.01 updated. TR-037 (tray copy and icons, attention rule, no notice, new keys) written for the product owner and ux-designer; tickets use placeholders until it is answered.

## Next up (dependencies all done)
Ready now (separate worktrees; `parallel: true` ones may run together): T14.03, T14.04, T14.08, T15.02, T15.03, T16.07, T16.10, T16.11.

Then, in order:
1. T16.10 + T16.01 → T16.09; T15.01 (in QA) → T15.04 once T15.02 and T15.03 are done.
2. T14.03 → T14.05, T14.06, T14.07, T20.01.
3. T20.01 → T20.02 (also T15.02) → T20.05 (also T16.11); T14.07 → T20.03 → T20.06 → T20.08 (also T20.02, T14.08) → T20.09 (also T15.06) → T20.10 (also T14.05).
4. T15.04 → T15.05 → T15.06 → T15.07 → T15.08, T20.07.
5. T16.02 (after T15.07, T16.07, T16.09) → T16.03, T16.04, T16.05, T16.06 → T16.12, T16.13, T16.14.
6. T17.01 → T17.03, T17.02 → T17.04; T20.04 (after T20.02, T15.07, T17.01).
7. E18 (T18.01 to T18.05), then E19 with Juan.

## In progress (senior-engineer)
- None.

## In code review (code-reviewer)
- T14.03 Playwright runs the Electron app on fixture data (branch ticket/T14.03)

## In QA (qa-engineer)
- None.

## Waiting for Juan
- T15.03 (QA passed 2026-11-19, branch ticket/T15.03, unmerged; no bugs). Fake SDK, backend only.
- T15.01 (QA passed 2026-11-19, branch ticket/T15.01, unmerged; BUG-085 minor). T14.02, T16.01 and T16.08 are done.
- Open (non-blocking, planned with the recommendation): **TQ-022** (on Windows, does closing the window keep the app in the tray? planned A: yes).
- TR-037 not sent from this run: the main thread relays it to the product owner and the ux-designer.
- The design system and canvas working copies are not yet republished to claude.ai (permission prompt in the designer's run); the port uses the working copy.
- Answered 2026-11-19: Q-055 C, Q-056 to Q-061 A, Q-062 A (changed), Q-063 B, Q-064 A, Q-065 A, Q-066 C; DQ-006, DQ-007, DQ-009 (v2) A; DQ-008 (v2) Ctrl+] / Ctrl+[ (changed); TQ-019 C (changed), TQ-020 A, TQ-021 A. Answered 2026-11-18: TQ-009 to TQ-016; TQ-017, TQ-018 applied with the recommendation.

## Blocked
- None.

## Bugs
- Open for v2: 0. BUG-077 (desktop records) is closed by T18.03 (TQ-009 = A).

## E14 · Electron foundation
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T14.01 | Spike: versions, native modules and the detached helper on Windows | done | T13.05 | 2026-11-19 |
| T14.02 | The app opens in an Electron window, served by the v1 server in a helper process | done | T14.01 | 2026-11-19 |
| T14.03 | Playwright runs the Electron app on fixture data | in-code-review | T14.02 | 2026-11-19 |
| T14.04 | Data in the app's folder, with a one-time copy of v1's store | todo | T14.02 | 2026-11-19 |
| T14.05 | Native folder dialog, opener and notification click | todo | T14.03 | 2026-11-18 |
| T14.06 | Claude hooks run through the app's executable | todo | T14.03 | 2026-11-18 |
| T14.07 | Windows package builds and the unpacked app starts | todo | T14.03 | 2026-11-19 |
| T14.08 | Host code ready for macOS (PATH, process groups, menu, folders) | todo | T14.02 | 2026-11-18 |

## E20 · Background helper
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T20.01 | The helper runs detached, is adopted on app start and survives quitting | todo | T14.03 | 2026-11-19 |
| T20.02 | Helper crash recovery and orphan cleanup | todo | T20.01, T15.02 | 2026-11-19 |
| T20.03 | Stop the helper, version changes and installers | todo | T20.01, T14.07 | 2026-11-19 |
| T20.04 | Sessions keep running after quit and reconnect on reopen | todo | T20.02, T15.07, T17.01 | 2026-11-19 |
| T20.05 | Whole-window helper pages: couldn't start, keeps stopping, can't tell | todo | T20.02, T16.11 | 2026-11-19 |
| T20.06 | Quit and stop Claude | todo | T20.03 | 2026-11-19 |
| T20.07 | The sidebar's helper line | todo | T20.02, T15.07 | 2026-11-19 |
| T20.08 | A tray icon, and closing the window keeps the app in the tray | todo | T20.06, T20.02, T14.08 | 2026-11-19 |
| T20.09 | The tray shows when Claude needs Juan (attention icon, tooltip, Dock badge) | todo | T20.08, T15.06 | 2026-11-19 |
| T20.10 | OS notifications while the window is closed | todo | T20.09, T14.05 | 2026-11-19 |

## E15 · Claude sessions in the background helper
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T15.01 | Claude sessions as store records (schema v5) | done | T14.02 | 2026-11-19 |
| T15.02 | Our own Claude process spawner, environment and version check | todo | T14.01 | 2026-11-19 |
| T15.03 | A scripted fake SDK for tests and fixtures | in-review | T14.01 | 2026-11-19 |
| T15.04 | Chat session manager: start, resume, stream, interrupt, close | todo | T15.01, T15.02, T15.03 | 2026-11-18 |
| T15.05 | Permission and question prompts held until Juan answers | todo | T15.04 | 2026-11-19 |
| T15.06 | An app session drives its task's status, toasts and notifications | todo | T15.05 | 2026-11-19 |
| T15.07 | Sessions API, chat events and history | todo | T15.06 | 2026-11-18 |
| T15.08 | Archiving or deleting stops the Claude sessions it owns | todo | T15.07 | 2026-11-19 |

## E16 · Chat view
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T16.01 | v2 tokens, icons and the session atoms (Choice, SessionBadge, Prose, CodeBlock) | done | none | 2026-11-19 |
| T16.02 | The session page: history, streaming, send, queue, stop | todo | T16.07, T16.09, T15.07 | 2026-11-19 |
| T16.03 | Docked permission, question and plan cards, and Respond opens them | todo | T16.02, T16.08 | 2026-11-19 |
| T16.04 | Start in Claude opens an in-app session | todo | T16.02 | 2026-11-19 |
| T16.05 | The project's Claude sessions tab and New session | todo | T16.02 | 2026-11-19 |
| T16.06 | Permission-mode and model pills in the composer | todo | T16.02 | 2026-11-19 |
| T16.07 | Port ActivityGroup, SessionNote, SessionRow and the ChatMessage plain variant | todo | T16.01 | 2026-11-19 |
| T16.08 | Port PermissionCard (with the plan card) and QuestionCard | done | T16.01 | 2026-11-19 |
| T16.09 | Port Composer, SessionHeader and SessionLog | todo | T16.01, T16.10 | 2026-11-19 |
| T16.10 | Menu: radio items, second lines, open upwards, and the v2 focus pattern (re-check the Move menu) | todo | none | 2026-11-19 |
| T16.11 | Port TerminalPane, StartupNotice and the AttentionPanel request tags | todo | T16.01 | 2026-11-19 |
| T16.12 | General conversations page and New conversation | todo | T16.05 | 2026-11-19 |
| T16.13 | Rename a session and delete project or general sessions with Undo | todo | T16.05 | 2026-11-19 |
| T16.14 | Sessions on Home: Waiting rows with tags, owner lines and counts | todo | T16.03, T16.05, T16.11 | 2026-11-19 |

## E17 · Terminal view
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T17.01 | PTY manager in the helper and the terminal WebSocket | todo | T15.02, T15.04, T14.07 | 2026-11-18 |
| T17.02 | The terminal pane (xterm.js in our design) | todo | T17.01, T16.11, T16.02 | 2026-11-19 |
| T17.03 | Terminal sessions drive task status through hooks | todo | T17.01, T14.06, T15.06 | 2026-11-19 |
| T17.04 | Switch a session between chat and terminal | todo | T17.02, T17.03, T16.02 | 2026-11-19 |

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
| T19.01 | Windows installer and the move from v1, with Juan | todo | T14.04, T14.05, T14.06, T14.07, T15.08, T16.06, T16.13, T16.14, T18.01, T18.02, T18.03, T18.04, T18.05, T20.03 to T20.10 | 2026-11-19 |
| T19.02 | macOS .dmg built and checked on Juan's Mac | todo | T14.08, T19.01 | 2026-11-19 |
| T19.03 | Real Claude acceptance with Juan | todo | T19.01 | 2026-11-18 |
| T19.04 | v2 cleanup, notices and README | todo | T19.02, T19.03 | 2026-11-18 |
