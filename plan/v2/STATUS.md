# v2 status

2026-11-19 · 37 tickets in 7 epics · todo 26 · blocked 9 · in-progress 1 · in-code-review 0 · in-qa 0 · in-review 0 · done 1 (counts from the ticket files)

Pipeline and rules: `README.md` (same as v1's `plan/README.md`). Juan approved starting v2 before v1's T13.05 (2026-11-19). Ticket worktrees branch from `v2` (made from `v1` at 48d28af); plan files and this board stay on `v1` until T13.05 is done.

Rebuilt 2026-11-18 after Juan's answers to TQ-009 to TQ-016 (TQ-017 and TQ-018 applied with the recommendation by the main thread). TQ-012 = B added E20 (the background helper, 4 tickets) and changed T14.01, T14.02, T14.03, T14.05, T14.06, T14.07, T14.08, T15.02, T17.01, T17.02, T19.01, T19.02, T19.03. T14.04, T18.01, T18.03 and T18.04 were unblocked.

Updated 2026-11-19 with the T14.01 spike findings: exact pins in `architecture.md` §2.2; T14.02, T14.03, T14.07, T15.02 and T20.01 changed (`decisions.md`).

## Next up (dependencies all done)
1. T14.02 (the shell; everything else in E14 waits on it).
2. In parallel with T14.02 (need only T14.01; `parallel: true`): T15.02, T15.03.

Then, in order:
1. T14.02 → T14.03.
2. In parallel: T14.04, T14.05, T14.06, T14.08, T15.01.
3. T20.01 (after T14.03) → T20.02 (also needs T15.02); T14.07 → T20.03.
4. T15.04 → T15.05 → T15.06 → T15.07.
5. T17.01 → T17.03; T20.04 (after T20.02, T15.07, T17.01).

## In progress (senior-engineer)
- T14.02 (senior-engineer, branch ticket/T14.02).

## In code review (code-reviewer)
- None.

## In QA (qa-engineer)
- None.

## Waiting for Juan
- Open: TQ-019 (non-blocking: tell Juan when Claude needs him while the app is closed? Planned with A, nothing; no ticket).
- Answered 2026-11-18: TQ-009 A, TQ-010 A, TQ-011 A, TQ-012 B, TQ-013 A, TQ-014 A, TQ-015 A, TQ-016 A. Applied with the recommendation (Juan can override): TQ-017 A, TQ-018 A.
- Requests TR-035 (product owner) and TR-036 (ux-designer): text updated with Juan's answers; the main thread relays them (`requests.md`).

## Blocked
- T16.01: TR-036 (design-system components).
- T16.02: TR-036 item 1, T16.01.
- T16.03: TR-036 items 3, 4, 8 and TR-035 item 4.
- T16.04: TR-035 item 1, T16.02.
- T16.05: TR-035 item 2, TR-036 item 8.
- T16.06: TR-036 item 5, T16.02.
- T17.02: TR-036 item 7, T16.01.
- T17.04: TR-035 item 4, TR-036 item 6.
- T18.02: TR-035 item 2 (through T16.05).

## Bugs
- Open for v2: 0. BUG-077 (desktop records) is closed by T18.03 (TQ-009 = A).

## E14 · Electron foundation
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T14.01 | Spike: versions, native modules and the detached helper on Windows | done | T13.05 (waived by Juan) | 2026-11-19 |
| T14.02 | The app opens in an Electron window, served by the v1 server in a helper process | in-progress | T14.01 | 2026-11-19 |
| T14.03 | Playwright runs the Electron app on fixture data | todo | T14.02 | 2026-11-19 |
| T14.04 | Data in the app's folder, with a one-time copy of v1's store | todo | T14.02 | 2026-11-18 |
| T14.05 | Native folder dialog, opener and notification click | todo | T14.03 | 2026-11-18 |
| T14.06 | Claude hooks run through the app's executable | todo | T14.03 | 2026-11-18 |
| T14.07 | Windows package builds and the unpacked app starts | todo | T14.03 | 2026-11-19 |
| T14.08 | Host code ready for macOS | todo | T14.02 | 2026-11-18 |

## E20 · Background helper
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T20.01 | The helper runs detached, is adopted on app start and survives quitting | todo | T14.03 | 2026-11-19 |
| T20.02 | Helper crash recovery and orphan cleanup | todo | T20.01, T15.02 | 2026-11-18 |
| T20.03 | Stop the helper, version changes and installers | todo | T20.01, T14.07 | 2026-11-18 |
| T20.04 | Sessions keep running after quit and reconnect on reopen | todo | T20.02, T15.07, T17.01 | 2026-11-18 |

## E15 · Claude sessions in the background helper
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T15.01 | Claude sessions as store records (schema v5) | todo | T14.02 | 2026-11-18 |
| T15.02 | Our own Claude process spawner, environment and version check | todo | T14.01 | 2026-11-19 |
| T15.03 | A scripted fake SDK for tests and fixtures | todo | T14.01 | 2026-11-18 |
| T15.04 | Chat session manager: start, resume, stream, interrupt, close | todo | T15.01, T15.02, T15.03 | 2026-11-18 |
| T15.05 | Permission and question prompts held until Juan answers | todo | T15.04 | 2026-11-18 |
| T15.06 | An app session drives its task's status, toasts and notifications | todo | T15.05 | 2026-11-18 |
| T15.07 | Sessions API, chat events and history | todo | T15.06 | 2026-11-18 |

## E16 · Chat view
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T16.01 | Port the chat design-system components | blocked | T14.02, TR-036 | 2026-11-18 |
| T16.02 | The chat view: history, streaming, send, stop | blocked | T16.01, T15.07 | 2026-11-18 |
| T16.03 | Permission and question cards, and Respond opens them | blocked | T16.02 | 2026-11-18 |
| T16.04 | Start in Claude opens an in-app session | blocked | T16.02, TR-035 | 2026-11-18 |
| T16.05 | Sessions from a project and general conversations | blocked | T16.02, TR-035 | 2026-11-18 |
| T16.06 | Permission-mode and model controls in the composer | blocked | T16.02 | 2026-11-18 |

## E17 · Terminal view
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T17.01 | PTY manager in the helper and the terminal WebSocket | todo | T15.02, T15.04, T14.07 | 2026-11-18 |
| T17.02 | The terminal pane (xterm.js in our design) | blocked | T17.01, T16.01 | 2026-11-18 |
| T17.03 | Terminal sessions drive task status through hooks | todo | T17.01, T14.06, T15.06 | 2026-11-18 |
| T17.04 | Switch a session between chat and terminal | blocked | T17.02, T17.03, T16.02 | 2026-11-18 |

## E18 · Retire the v1 hand-off paths
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T18.01 | Background runs become app sessions | todo | T16.04 | 2026-11-18 |
| T18.02 | General-task conversations move to chat sessions | blocked | T16.05 | 2026-11-18 |
| T18.03 | Retire the Claude desktop hand-off | todo | T16.04, T17.04 | 2026-11-18 |
| T18.04 | Retire the external terminal | todo | T17.04 | 2026-11-18 |

## E19 · v2 release
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T19.01 | Windows installer and the move from v1, with Juan | todo | T14.04 to T14.07, E18, T20.03, T20.04 | 2026-11-18 |
| T19.02 | macOS arm64 .dmg built and checked on Juan's Mac | todo | T14.08, T19.01 | 2026-11-18 |
| T19.03 | Real Claude acceptance with Juan | todo | T19.01 | 2026-11-18 |
| T19.04 | v2 cleanup, notices and README | todo | T19.02, T19.03 | 2026-11-18 |
