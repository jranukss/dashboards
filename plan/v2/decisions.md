# v2 decisions log

Juan's decisions and the tech lead's technical calls for v2. v1's log stays in `plan/decisions.md`.

## 2026-11-18 · Juan's v2 decisions (passed on by the main thread)
| Decision | Applied in |
| --- | --- |
| Start planning v2 now; no v2 ticket starts until v1's T13.05 is done | README.md, STATUS.md (T14.01 depends on T13.05) |
| v2 moves to Orca's stack: Electron + electron-vite + React; keep our UI, design system, projects, tasks, board, calendar, notebooks, settings, data model and store (a port, not a redesign) | architecture.md §1, ADR-013 |
| Claude Code runs inside the app: chat view (Agent SDK `query()` on the installed `claude`, `canUseTool`, process ownership) as default; terminal view (node-pty + xterm.js, hooks for status); switch on the same session; from a task, a project or a general conversation | architecture.md §5, ADR-014, ADR-015, ADR-016; E15 to E17 |
| Builds: Windows installer; unsigned macOS `.dmg` built on Juan's Mac | ADR-017; T14.07, T19.01, T19.02 |
| Claude desktop hand-off is no longer the core path; what stays is decided with Juan | ADR-018 (proposed); TQ-009 |

## 2026-11-18 · Tech lead's calls
| Call | Why | Where |
| --- | --- | --- |
| The v1 server runs inside Electron main on 127.0.0.1; the window loads its origin; chat over HTTP + SSE; IPC only for the terminal | keeps 120 done tickets, the client data layer and the Playwright suite; hooks need HTTP anyway | ADR-013 |
| Our own `spawnClaudeCodeProcess` (lean), not Orca's ownership stack | one user, one machine; Orca's proofs serve many agents and remote hosts | ADR-014, ADR-019 |
| Questions via `canUseTool` (`AskUserQuestion`); `onUserDialog` answers `cancelled` with no kinds declared | documented SDK path; `onUserDialog` is not in the public reference (checked 2026-11-18); same as Orca | ADR-014 |
| No PTY daemon; terminals end on quit and resume | far less code; pending TQ-012 | ADR-015 |
| Sessions become store records (schema v5) with one owner per Claude session id | project and general sessions need a home; two processes must never share a transcript | ADR-016 |
| Fake SDK behind a `queryImpl` seam for tests | tests exercise our code, not the SDK wire protocol; no tokens | architecture §7, T15.03 |
| v2 epics continue v1's numbering (E14 to E19) and IDs (ADR-013+, TQ-009+, TR-035+) | ticket branches `ticket/T14.01` cannot collide with v1's | README.md |
| `REQUIREMENTS.md` is changed only when v2 starts; the planned changes are listed in `traceability.md` | v1 is still finishing against the current file | traceability.md |
| Terms check: personal use of the unmodified CLI with Juan's own login is allowed; billing still draws from plan limits (support article, 2026-06-15 and 2026-10-07 updates) | recorded as an assumption and rechecked in T19.03 | architecture §9 |

## 2026-11-18 · Requests not sent
TR-035 (product owner) and TR-036 (ux-designer): both agents unreachable from this run; the text is in `requests.md`. The main thread can relay them.
