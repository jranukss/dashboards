# v2 status

2026-11-18 · 33 tickets in 6 epics · todo 20 · blocked 13 · in-progress 0 · in-code-review 0 · in-qa 0 · in-review 0 · done 0 (counts from the ticket files)

Pipeline and rules: `README.md` (same as v1's `plan/README.md`). No v2 ticket starts until v1's T13.05 is done.

## Next up (dependencies all done)
- None yet: everything waits on v1's T13.05.

Then, in order: T14.01 → T14.02 → T14.03; then in parallel T14.05, T14.06, T14.08, T15.01, T15.02, T15.03 (T15.02 and T15.03 need only T14.01); T14.07; T15.04 → T15.05 → T15.06 → T15.07; T17.01 → T17.03.

## In progress (senior-engineer)
- None.

## In code review (code-reviewer)
- None.

## In QA (qa-engineer)
- None.

## Waiting for Juan
- Blocking questions: TQ-009 (desktop hand-off), TQ-011 (data folder and v1 copy), TQ-012 (quitting with sessions running), TQ-013 (background runs).
- Non-blocking, planned with the recommendation: TQ-010 (browser version), TQ-014 (external terminal), TQ-015 (which Mac), TQ-016 (permission modes), TQ-017 (strip API-key variables), TQ-018 (v2 branch).
- Requests not sent (agents unreachable): TR-035 to the product owner, TR-036 to the ux-designer (`requests.md`).

## Blocked
- T14.04: TQ-011.
- T16.01: TR-036 (design-system components).
- T16.02, T16.03: TR-036, T16.01 (and TR-035 item 4 for T16.03).
- T16.04: TQ-009, TQ-013, TR-035.
- T16.05: TR-035, TR-036.
- T16.06: TR-036, TQ-016 (non-blocking, assumed A).
- T17.02: TR-036, T16.01.
- T17.04: TR-035, TR-036.
- T18.01: TQ-013. T18.02: T16.05. T18.03: TQ-009. T18.04: TQ-014 (assumed A; unblocks with T17.04).

## Bugs
- Open for v2: 0. BUG-077 (desktop records) is closed by T18.03 if TQ-009 A.

## E14 · Electron foundation
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T14.01 | Spike: versions and native modules on Windows | todo | T13.05 | 2026-11-18 |
| T14.02 | The app opens in an Electron window with the v1 server in main | todo | T14.01 | 2026-11-18 |
| T14.03 | Playwright runs the Electron app on fixture data | todo | T14.02 | 2026-11-18 |
| T14.04 | Data in the app's folder, with a one-time copy of v1's store | blocked | T14.02, TQ-011 | 2026-11-18 |
| T14.05 | Native folder dialog, opener, notification click and quit cleanup | todo | T14.03 | 2026-11-18 |
| T14.06 | Claude hooks run through the app's executable | todo | T14.03 | 2026-11-18 |
| T14.07 | Windows package builds and the unpacked app starts | todo | T14.03 | 2026-11-18 |
| T14.08 | Host code ready for macOS | todo | T14.02 | 2026-11-18 |

## E15 · Claude sessions in the main process
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T15.01 | Claude sessions as store records (schema v5) | todo | T14.02 | 2026-11-18 |
| T15.02 | Our own Claude process spawner, environment and version check | todo | T14.01 | 2026-11-18 |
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
| T16.04 | Start in Claude opens an in-app session | blocked | T16.02, TQ-009, TQ-013 | 2026-11-18 |
| T16.05 | Sessions from a project and general conversations | blocked | T16.02, TR-035 | 2026-11-18 |
| T16.06 | Permission-mode and model controls in the composer | blocked | T16.02 | 2026-11-18 |

## E17 · Terminal view
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T17.01 | PTY manager in main and the terminal bridge | todo | T15.02, T15.04, T14.07 | 2026-11-18 |
| T17.02 | The terminal pane (xterm.js in our design) | blocked | T17.01, T16.01 | 2026-11-18 |
| T17.03 | Terminal sessions drive task status through hooks | todo | T17.01, T14.06, T15.06 | 2026-11-18 |
| T17.04 | Switch a session between chat and terminal | blocked | T17.02, T17.03, T16.02 | 2026-11-18 |

## E18 · Retire the v1 hand-off paths
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T18.01 | Background runs become app sessions | blocked | T16.04, TQ-013 | 2026-11-18 |
| T18.02 | General-task conversations move to chat sessions | blocked | T16.05 | 2026-11-18 |
| T18.03 | Retire the Claude desktop hand-off | blocked | T16.04, T17.04, TQ-009 | 2026-11-18 |
| T18.04 | Retire the external terminal | blocked | T17.04, TQ-014 | 2026-11-18 |

## E19 · v2 release
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T19.01 | Windows installer and the move from v1, with Juan | todo | T14.04 to T14.07, E18 | 2026-11-18 |
| T19.02 | macOS .dmg built and checked on Juan's Mac | todo | T14.08, T19.01 | 2026-11-18 |
| T19.03 | Real Claude acceptance with Juan | todo | T19.01 | 2026-11-18 |
| T19.04 | v2 cleanup, notices and README | todo | T19.02, T19.03 | 2026-11-18 |
