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

## 2026-11-18 · Juan's answers to TQ-009 to TQ-016 (passed on by the main thread)
| Question | Answer | Applied in |
| --- | --- | --- |
| TQ-009 desktop hand-off | **A** remove; linked tasks keep history and continue in the app | ADR-018 accepted; T18.03 unblocked; T15.01, T16.04 notes |
| TQ-010 browser version | **A** test harness only | ADR-018; T19.04 removes `npm start` |
| TQ-011 data folder | **A** app user-data folder, one-time copy of v1 data, v1 untouched | T14.04 unblocked (helper gets the folder from main) |
| TQ-012 quitting with sessions running | **B** keep them running in a background helper, like Orca's daemon (not the recommendation) | re-plan below |
| TQ-013 background runs | **A** an unopened in-app session | T18.01 unblocked; T16.04 |
| TQ-014 external terminal | **A** remove | ADR-018; T18.04 unblocked |
| TQ-015 which Mac | **A** Apple Silicon, arm64 `.dmg` | ADR-017; T19.02 |
| TQ-016 permission modes | **A** Ask, Accept edits, Auto, Plan; no bypass | T15.05, T16.06 |
| TQ-017 strip API-key variables | **A**, applied by the main thread with the recommendation (not asked; Juan can override) | ADR-014; T15.02 |
| TQ-018 v2 branch | **A**, applied by the main thread with the recommendation (not asked; Juan can override) | README.md |

## 2026-11-18 · Re-plan for TQ-012 = B (tech lead's calls)
| Call | Why | Where |
| --- | --- | --- |
| One background helper per user is the whole v1 server (store, follower, hooks endpoint, lean calls) plus chat sessions, terminals and the prompt registry | whoever runs the sessions must write their status and hold their prompts while the app is closed; one process keeps v1's single store writer | ADR-020; architecture §2 |
| The helper is the app's own executable run as Node (`ELECTRON_RUN_AS_NODE=1`), started detached by main | no separate Node install; native modules built for Electron load in it (Orca does the same) | ADR-020; T14.01, T20.01 |
| Singleton and control through a per-user named pipe or socket (`hello`, `stop`); start-ups serialised by Electron's single-instance lock; "can't tell" never counts as dead | lean replacement for Orca's endpoint-ownership protocol, keeping its main lesson | ADR-020; T20.01 |
| Terminal over a guarded WebSocket on the helper (`ws`), not Electron IPC | the PTY lives in the helper; avoids a renderer → main → helper relay | ADR-015 amended; T17.01, T17.02 |
| Preload keeps only `version` and `pickFolder` | the folder dialog needs Electron; everything else is in the helper | ADR-013 amended; T14.05 |
| Helper idle exit after 10 minutes with no window and no Claude process; crash restart while the app is open (3 in 60 s); orphan sweep at helper start | no forever process; no orphans; bounded restarts | ADR-020; T20.01, T20.02 |
| Stop from Settings → Machine and from installers (`--stop-helper`); version change restarts an idle helper, a busy one gets a banner | Windows cannot replace a running executable; updates must not silently mix versions | ADR-020; T20.03 |
| No tray, no launch at login; notifications while closed asked as TQ-019 (planned with A: none) | leanest; Juan decides if he misses alerts | ADR-020; open-questions.md |
| New epic E20 (4 tickets); E14 tickets resized (T14.05 M → S) | | STATUS.md |

## 2026-11-19 · T14.01 spike findings applied (tech lead, overnight run; Juan can override)
| Call | Why | Where |
| --- | --- | --- |
| Exact pins: electron 45.2.3, electron-vite 6.0.0, electron-builder 26.18.1, node-pty 1.1.0 (prebuilt), @xterm/xterm 6.0.0, @anthropic-ai/claude-agent-sdk 0.3.318, ws 8.22.1 | proven together on Juan's machine (T14.01 Evidence, dates re-read in code review); all stable and at least 14 days old | architecture.md §2.2; T14.02, T14.07, T15.02, T17.01, T17.02 |
| Electron `postinstall: node node_modules/electron/install.js`; no variable named `require` in main | Electron 45 does not download its binary on install; electron-vite injects a `require` shim | T14.02 (AC 9) |
| electron-builder `files` excludes `@anthropic-ai/claude-agent-sdk-*`; `npmRebuild: false` | the SDK's 327 MB platform binary is never used (we pass `pathToClaudeCodeExecutable`); node-pty is an N-API prebuild | T14.07, ADR-017 |
| CLI minimum constant = 2.1.318 | SDK 0.3.N tracks CLI 2.1.N; Juan has 2.1.328 | T15.02 |
| `spawn` never throws; a real-CLI spawn is proven in T15.02 with the SDK init step only (no tokens) | `query()` calls the spawner synchronously; the spike proved only the arguments (CR14.01-02) | T15.02 (AC 7, AC 8) |
| Terminal output in app tests is read from the PTY log (`CC_PTY_LOG`) or scrollback | ConPTY clears the screen when a command starts (CR14.01-03) | T14.03 (AC 7), architecture.md §2.2 |
| Helper WebSocket upgrades: own Origin only; no Origin needs a per-start random token from `hello` (memory only, never logged) | cross-site WebSocket risk seen in the spike (CR14.01-01). Assumption: the review's "reject a non-empty Origin" is read as "reject any Origin but the helper's own", since the window page is served by the helper and always sends its own Origin | T20.01 (AC 9, AC 10), architecture.md §8 |
| Idle exit stays required in T20.01 | the spike helper had none and lingered until killed by pid | T20.01 |
| Next up: T14.02, with T15.02 and T15.03 in parallel (they need only T14.01) | Juan approved starting v2 before T13.05; plan files stay on `v1` until T13.05 | STATUS.md, README.md |
