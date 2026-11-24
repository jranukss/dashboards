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

## 2026-11-19 · TR-035 and TR-036 answers applied (tech lead, overnight run; Juan can override)
Sources: product owner (`product/v2/`, commits 2d58ac9, ed30386), ux-designer (`handoff/v2/`, `design/system/project/`, commit 6952e48). Assumed answers recorded by the main thread, pending Juan: Q-055 C, Q-056 A, Q-057 A, Q-058 A, Q-059 A, Q-060 A, Q-061 A, Q-062 B, Q-063 B, Q-064 A, Q-065 A, Q-066 C, design DQ-010 to DQ-013 A.

| Call | Why | Where |
| --- | --- | --- |
| Port the 14 new design-system components from the designer's working copy `design/system/project/`, not the published artifact | the artifact is not republished yet (permission prompt); the working copy is the same source the designer would publish; ADR-004 port rules unchanged | T16.01, T16.07 to T16.11 |
| Split the port into T16.01 (tokens, icons, 4 atoms), T16.07 (3 molecules + ChatMessage), T16.08 (2 cards), T16.09 (3 organisms), T16.10 (Menu), T16.11 (2 organisms + AttentionPanel) | about 3 components per session (ticket rule: about 5 files of real logic); cards and terminal frame unblock different epics | E16 README |
| T16.01 and T16.10 no longer wait on T14.02 | they touch only `src/ds` and the gallery on the `v2` line | T16.01, T16.10, STATUS.md |
| Menu's focus change ships in v2 only | protects the v1 release; v1's Menu already behaves almost the same (assumed pending TQ-020) | T16.10 |
| Session page at `/sessions/:id`; docked cards; Respond focuses the oldest card's heading via router state | design answer (DQ-010, DQ-011) and product AC; a heading cannot be approved by a stray Enter | architecture §5.6; T16.02, T16.03 |
| Markdown: react-markdown 10.1.0 + remark-gfm 4.0.1, no raw HTML | safe by default (no HTML injection), small, React-native; Claude writes GFM tables and lists | architecture §2.2, §5.6; T16.02 |
| Whole-window helper pages are a second Electron renderer entry with the design system's StartupNotice bundled; preload gains `helper.restart()`, `helper.quitAndStop()` and startup-only `startup.*`, each checked against the sender frame | the helper serves the normal page, so it cannot serve its own failure page; main is the only process that can start a helper or quit | architecture §2.3; ADR-013 and ADR-020 amended; T20.05, T20.03, T20.06 |
| Only working or waiting sessions get a stopped reason and count in the helper number | product owner's rule (sessions.md rule 17); product owns what Juan sees | T20.02, T20.03, T20.06, T20.07 |
| Quit and stop Claude as its own ticket | Stop background helper restarts at once, so it cannot prepare a Mac app replacement (product owner's finding); assumed Q-063 B | T20.06; T19.02 AC 8 |
| Accept the product owner's proposal: replace a busy old-version helper silently once idle | two versions never run longer than needed; a 30 s check is cheap | T20.03 AC 4a |
| Closing a view never stops Claude; traceability R-CL-34 corrected | product rule 12; the old line made Close and Stop the same | traceability.md; T16.02 AC 6 |
| Terminal follows `/clear` and `/resume` through `SessionStart` hooks plus a `CC_APP_SESSION` marker in the PTY's environment | hooks always carry `session_id`; the marker ties a hook to our pane without guessing | architecture §5.6; T17.03 AC 8 (Should) |
| Ctrl+Shift+M as the terminal's leave key is safe | in legacy encoding it equals Ctrl+M (Enter); xterm's custom key handler takes it before Claude Code; T17.02 confirms | architecture §5.6; T17.02 |
| No MachineRow component | Settings rows are markup in v1; one more component buys nothing | T20.02 |
| New tickets for rules with no home: archive and delete stop sessions (T15.08), Settings wording (T18.05), helper pages (T20.05), Quit and stop Claude (T20.06), sidebar line and one-time notice (T20.07), General conversations (T16.12), rename and delete (T16.13), Home rows (T16.14) | every product rule maps to a ticket (coverage) | traceability.md |
| The designer's v2 DQ-006 to DQ-009 repeated v1's DQ numbers | **Resolved 2026-11-19:** the designer renumbered them DQ-010 to DQ-013 (commit 98e51e5); plan/v2 now uses the new numbers | architecture §5.6, traceability.md |
| New questions TQ-020 (Menu in v1?) and TQ-021 (terminal screen-reader alternative), both non-blocking, planned with A | | open-questions.md |

## 2026-11-19 · Juan's answers to the v2 questions (passed on by the main thread)
| Question | Answer | Applied in |
| --- | --- | --- |
| Q-055 project sessions | **C** confirmed (third project tab "Claude sessions") | T16.05 (no change) |
| Q-056, Q-057, Q-058, Q-059, Q-060, Q-061, Q-064, Q-065 | **A** confirmed | T16.12, T15.06, T16.04, T15.08, traceability, T16.13, T16.14 (no change) |
| Q-066 sidebar helper line | **C** confirmed | T20.07 |
| Q-062 one-time "Claude keeps working" notice | **A, no notice** (changed from the assumed B; like Orca, the tray makes it visible) | T20.07 notice removed; traceability; TR-037 |
| Q-063 Quit and stop Claude | **B** confirmed, with a confirm (like Orca's "Quit Completely") | T20.06 |
| DQ-010, DQ-011, DQ-013 | **A** confirmed (full page `/sessions/:id`, cards docked above the composer, terminal follows the theme) | architecture §5.6 |
| DQ-012 terminal leave key | **Ctrl+] / Ctrl+[ like Orca** (next / previous area; Orca's `terminal.focusNextPane` / `focusPreviousPane` = Mod+BracketRight / Mod+BracketLeft), not Ctrl+Shift+M | architecture §5.6; T17.02, T17.04, T16.11, T19.02; TR-037 |
| TQ-019 telling Juan while the app is closed | **C, a tray icon like Orca's** (changed from the planned A) | ADR-021; ADR-020 and architecture amended; new T20.08 to T20.10; T20.02, T20.04, T20.06, T19.01, T19.02 |
| TQ-020 Menu change in v1 | **A** confirmed (v2 only) | T16.10 (no change) |
| TQ-021 terminal screen-reader alternative | **A** confirmed (chat view) | T17.02 |

## 2026-11-19 · Re-plan for the tray and the new keys (tech lead's calls; Juan can override)
| Call | Why | Where |
| --- | --- | --- |
| Electron main owns the tray and stays resident with no window; closing the window destroys it (renderer memory freed); Quit ends the app process, the helper keeps sessions | the helper runs as Node and has no `Tray` or `Notification`; a separate tray process would itself be a full Electron main (same memory) plus a third process type and its own single-instance rules; this is Orca's shape (Local runtime, Electron) | ADR-021; T20.08 |
| ~~Closing the window keeps the app in the tray on Windows too~~ **Superseded the same day by TQ-022 = B (Juan):** on Windows closing the window quits the app (the tray goes with it; the helper keeps the sessions); on macOS the app keeps running in the menu bar and the Dock | Juan chose Orca's default; see the TQ-022 section below | T20.08 |
| Attention comes from the helper over the control pipe (`subscribe` → `attention`, `notify`, `exiting`; protocol 2), not an SSE connection from main | the pipe is the trusted per-user channel already; no change to the HTTP guard; the subscription does not keep the helper alive | ADR-021; T20.09 |
| Attention rule: waiting on Juan > 0, or a turn finished while no window was visible, until the window is shown (**refined by the product owner's TR-037 answer, see the TR-037 section below**) | Orca sets attention on finish while hidden and clears it on show; a waiting prompt is state, so it stays until answered; product owner confirms (TR-037) | T20.09 |
| Static tray images from the designer instead of Orca's run-time bitmap compositing | less code; the pixels stay with the designer | ADR-021; T20.08, T20.09; TR-037 |
| OS notifications: main posts them only while no window exists; the renderer keeps v1's while one exists | closing destroys the window, so the two never overlap and nothing shows twice | T20.10 |
| macOS Dock badge = waiting count; no Windows taskbar badge | Orca mirrors its unread count on the Dock; a Windows overlay icon needs a window | T20.09 |
| Quit and stop Claude from the tray or menu opens the window and shows the same in-app confirm (`onCommand`); with nothing working it quits at once | one confirm, drawn by the design system and accessible, for every entry point | T20.06, T20.08; architecture §2.3 |
| The crash watcher restarts the helper whenever the app process runs, window or not | orphans are swept promptly | T20.02; ADR-020 |
| Still no launch at login | after a reboot the helper and sessions are gone, so a tray at login has nothing to show; not asked | ADR-021 |
| Terminal area keys match the physical key (`event.code` BracketRight / BracketLeft, Ctrl on Windows, Cmd on macOS, no Shift or Alt), labels from `navigator.keyboard.getLayoutMap()` | Orca does the same; works on non-US layouts, where `]` may need AltGr | architecture §5.6; T17.02 |
| Taking Ctrl+[ in the terminal is acceptable | it is the Escape byte (0x1B); Claude Code lists it only as Escape in vim mode; the Escape key still reaches Claude Code. Ctrl+] (0x1D) has no Claude Code binding (keyboard reference read 2026-11-19); T17.02 re-checks the installed CLI | T17.02 |
| Session-page areas in terminal view = View switch and terminal (both keys toggle between them) (**kept; the chat view's areas were added by TR-037, DQ-016**) | smallest set that replaces the leave key; the designer may add areas (data in one module) | T17.02; TR-037 |
| New TQ-022 (close-to-tray on Windows), non-blocking, planned A | | open-questions.md |
| TR-037 written for the product owner and the ux-designer (tray copy and icons, attention rule, no banner, new keys in copy and handoff); not sent from this run, the main thread relays it | | requests.md |

## 2026-11-19 · TQ-022 and a T15.01 QA finding (passed on by the main thread)
| Decision or call | Why | Where |
| --- | --- | --- |
| Juan: **TQ-022 = B**, Orca's default. Windows: closing the window quits the app (helper keeps sessions; no alerts until reopened). macOS: closing the window keeps the app running in the menu bar and the Dock | Juan's choice (not the recommendation) | ADR-021 rewritten |
| The tray and attention icon exist only while the app process runs; on Windows attention is useful while the window is minimised or behind others | follows from B | T20.08, T20.09 |
| T20.10 becomes macOS only (notifications while the app runs windowless); nothing is added for Windows | on Windows there is never a windowless app process | T20.10 |
| `window-all-closed` quits on win32, not on darwin (Orca's `shouldQuitWhenAllWindowsClosed`); Orca's Windows hide-to-tray setting not taken | | T20.08 |
| Quit and stop Claude kept as is (T20.06); its windowless case is macOS only | | T20.06 |
| T14.04 keeps the copied, untouched v4 store as `backups/cc-store-v4-before-v2-import.json` before `migrate()`, hash in `meta.importedV1.sha256`, never rotated | T15.01 QA: v1's rotating backups never hold the pre-migration v4 file (the file stays v4 until the first save, and the backup taken then is already v5) (Data: R-DATA-7) | T14.04 AC 7, AC 8 |
| TR-037 item 2 updated to match; still not sent from this run | | requests.md |

## 2026-11-19 · TR-037 answers folded into the plan (ux-designer 98e51e5, product owner 128ba41)
| Decision or call | Why (source; expertise) | Where |
| --- | --- | --- |
| v2 design questions renumbered in plan/v2: DQ-006 → DQ-010, DQ-007 → DQ-011, DQ-008 → DQ-012 (answered by Juan: Ctrl+] / Ctrl+[), DQ-009 → DQ-013. Quoted answers of other agents in `requests.md` keep the old numbers | designer's renumbering (handoff/v2/open-items.md) | all of plan/v2 |
| Assumed, pending Juan (designer's recommendation, product owner agreed): **DQ-014 = B** tray menu's disabled status row only when it has text; **DQ-015 = A** Quit and stop Claude quits at once when nothing works or waits; **DQ-016 = A** areas: chat Header, Messages, Requests (only while a card waits), Message box; terminal Header, Terminal; both keys wrap; **DQ-017 = A** tray picture is the `>_` tile. Orca's way is offered in each (014: no status row; 015: always ask; 017: the app icon) | `handoff/v2/open-items.md` 16 to 19; product decisions 2026-11-19 | T20.06, T20.08, T20.09, T16.02, T16.03, T17.02; open-questions.md |
| Tray **waiting number = Home's header count** (C-HOME-1: waiting tasks + waiting sessions without a task, each once, archived excluded). The count rule becomes one pure function in `shared/` (T16.14) that Home and the helper both call; the helper's `attention.waiting` is that number, not the working-or-waiting set | product owner's note (sessions.md rule 3); one rule in one place avoids the tray and Home disagreeing (Data, Frontend) | T16.14, T20.09 (now depends on T16.14) |
| Tray **"working" status row = the Machine row's count** (C-HLP-2: sessions working or waiting) | product owner (C-HLP-24) | T20.09 |
| **Finished dot:** a turn of a non-archived session that ends while the window is absent, minimised, hidden or visible but unfocused sets it; it clears only when the window is shown **and** focused; finished turns are never counted (tooltip and status row say "Claude finished", the Dock badge counts waiting only). `unseenFinished` lives in main (only main knows window focus); the helper's `attention` push is `{ waiting, working, notify }` | product owner's note; the helper cannot see window focus (Backend, Electron) | ADR-021, architecture §2.1, T20.09 |
| *(Replaced 2026-11-20 by Orca's timing, below.)* **Quit and stop Claude time limit: 10 s** from Stop and quit. The helper interrupts every session, gives each Claude process 5 s, then kills its tree, and answers `stopped { ok, survivors }`. If the helper answers not ok, or does not answer in 10 s, main kills the helper's tree by pid and start time, waits 2 s and checks the helper pid and every recorded `claude` pid. Anything still alive: the app does **not** quit, the dialog stays, the button comes back and C-HLP-29 shows; Stop and quit tries again; Cancel leaves the app running (the crash watcher's normal rules resume). Replaces T20.06's old "kill and quit" | product owner's rule (dialog stays, app does not quit) and request for a limit; 10 s matches the existing stop and adoption limits (Backend, failure handling) | T20.06, architecture §2.3 |
| Quit and stop Claude has its own confirm C-HLP-18 (title "Quit and stop Claude?", button "Stop and quit"), its body counts the C-HLP-2 set and updates while open; Settings → Machine button order: Stop background helper, Quit and stop Claude, Copy path. The app menu: Windows File → "Quit and stop Claude…", "Quit" (not "Exit"); macOS keeps the system's "Quit Command Center" | product owner (C-HLP-18, C-HLP-26, C-HLP-27); designer (`tray-and-quit.md`) | T20.06 |
| Tray images are the designer's 8 files in `handoff/v2/tray/`. T14.07 copies them to `command-center/build/tray/` (the root `.gitignore` ignores `*.png`: add them with `git add -f`) and ships them with `extraResources` (`resources/tray/`), so `nativeImage.createFromPath` reads plain files. Placeholders removed from T20.08 and T20.09 | designer's files; extraResources keeps them out of the asar without an asarUnpack pattern (Infrastructure, packaging) | T14.07, T20.08, T20.09 |
| Terminal accessible name **C-TERM-4** "Terminal input and output" plus a separate accessible description **C-TERM-5** (Control or Command wording by platform), instead of the design system's single long name. The port follows the product owner (later, and owns copy); TR-038 asks the designer to align the TerminalPane README and props | product owner's CR-V2-08 answer; a short name with a description reads better in screen readers (Accessibility) | T16.11, T17.02; requests.md TR-038 |
| Area keys are built once on the session page: T16.02 builds `areas.ts` and the page handler (Header, Messages, Message box; empty areas skipped; nothing while a dialog is open; ignored during IME composition; no character inserted), T16.03 adds the Requests stop (oldest card's heading), T17.02 adds the Terminal area through xterm's key handler | product rules (session-view.md "Moving between areas") and design-spec; one module so DQ-016 changes data, not logic (Frontend) | T16.02, T16.03, T17.02, T17.04 |
| T20.10 copy corrected: a waiting prompt posts C-NOTE-1 with body C-NOTE-2, a finished turn posts C-NOTE-3 (the ticket had C-NOTE-2 for finished); C-NOTE-4 confirmed, click opens the session on its oldest card | product owner (C-NOTE-4) | T20.10 |
| The 14 session components need no new port ticket: only TerminalPane changed (default `leaveKey`, name and description), which T16.11 already ports; Dialog and Banner changed use lists only. The Settings → Machine button is markup (no MachineRow) | designer's 98e51e5 diff | T16.11 |
| TR-037 closed | both answers in | requests.md |

## 2026-11-20 · Quit and stop Claude follows Orca's stop timing (Juan: "do as Orca does it", passed on by the main thread)
| Decision or call | Why (source; expertise) | Where |
| --- | --- | --- |
| **Quit and stop Claude stop limit: 6.5 s, Orca's.** On Stop and quit the helper force-kills every Claude process tree at once (no interrupt, no 5 s grace), checks every 100 ms for up to 6.5 s that each recorded `claude` pid (pid plus start time) is gone, and answers `stopped { ok, survivors }`. If the helper answers not ok or not within 6.5 s, main kills the helper's tree and checks the helper and `claude` pids every 100 ms for up to 6.5 s more. Anything alive: no quit, the dialog stays with C-HLP-29 (unchanged product rule). AC 4a's bound becomes 14 s. Replaces the 10 s limit, the 5 s grace and the 2 s wait of 2026-11-19 | Juan's answer. Orca at 44cf9c33 (`Documents/research/orca`, MIT, read only): `POLL_WINDOW_MS = 6_500`, `POLL_INTERVAL_MS = 100` in `src/main/ipc/pty/ipc/pty-management.ts` (`pty:management:killAll` and `confirmNoDaemonSessionsRemain`, the second check before quitting); kills are `immediate`, a force kill at once (`src/main/daemon/sessions/session-termination-controller.ts` `forceKillAndWaitForExit`); a survivor keeps Orca open with "Couldn't stop every terminal session, so Orca stayed open." (`src/renderer/src/hooks/ipc-events/native-app/quit-and-stop-all-sessions-ipc-bridge.ts`). Local runtime: a force kill mid-turn keeps the conversation (the SDK writes the transcript as it goes; the helper records C-HLP-10), so the grace bought nothing for resuming | T20.06, architecture §2.3 |
| Kept ours, not Orca's: our own confirm with a live count (Orca: native message box), the error inline in the dialog (Orca: a toast), the helper stops too (Orca kills only the sessions; Q-063 B), the Stop background helper path (T20.03) keeps its interrupt and 5 s grace | product/v2 and handoff/v2 own those; Juan's answer was about the stop limit | T20.06, T20.03 |
| DQ-015 left at A (assumed): Orca always asks, even with nothing running (`quitAndStopAllSessionsFromUserCommand`, `src/main/startup/main-window/main-window-actions.ts`), but it is the designer's question and Juan's answer named the stop limit; raised to the main thread | scope belongs to Juan | open-questions.md, T20.06 |

## 2026-11-20 · Board sync and triage after the T14.04, T15.04, T15.05, T16.09 merges (tech lead's calls; Juan can override)
| Decision or call | Why (source; expertise) | Where |
| --- | --- | --- |
| BUG-087, BUG-088, BUG-089 go to a new small ticket **T15.09** (prompts.ts only), and **T16.03 now depends on it**. Not folded into T15.06: T15.06 edits manager.ts and is already M; T15.09 touches no file T15.06 or T20.01 touches, so it runs in parallel | the summary is the text Juan approves, so it must be complete and clean before any card shows it (main thread's lean; security) | T15.09, T16.03, bugs.md |
| Summaries carry every input value that decides what a tool touches: full URL (WebFetch), query (WebSearch), path or pattern (Read, Glob, Grep, NotebookEdit), and an unknown or MCP tool's input as JSON capped at 2,000 characters. The question line (C-ASK-*) is unchanged | BUG-088; an approval without the target is not informed consent (security) | T15.09 |
| Sanitising adds U+034F, U+061C, U+115F, U+1160, U+180E, U+206A-206F, U+3164, U+FFA0, U+FFF9-FFFC, variation selectors 17-256 and the 8-bit CSI with its parameters; keeps U+FE00-FE0F (emoji presentation) | BUG-087: same classes as the bidi and hidden-text characters already stripped (Unicode format, filler and annotation controls); emoji presentation is visible styling | T15.09 |
| The registry, not only the card, refuses a question reply unless every question is answered (400, C-Q-1) | product rule "Send answers is disabled until every question has an answer", no Skip (`product/v2/flows/answer-claude.md`, `handoff/v2/components.md`); the server is the one place every caller passes (backend) | T15.09 |
| CR15.04-01 to -03 (process death in manager.ts) fold into **T15.06**, which owns the process-failure path and edits manager.ts anyway; a separate ticket would have to run before T15.06 on the same file | one file, one owner at a time (ticket rules); size stays M | T15.06 AC 9 to AC 11 |
| Queued messages a dead process never took become `unsent: true` on the `you` chat item; nothing re-sends them. Display "Not sent", no action, *assumed pending TR-039* | a lost queued message must not read as sent; an automatic re-send after a crash would act without Juan | T15.06, T16.02 AC 6b, requests.md TR-039 |
| CR16.09-02: the header menu's items come from one function `headerMenuItems(state)` with its own unit test; Stop only while working, Close never interrupts | SessionHeader renders whatever it is given, so the rule needs one home and one test (React component contracts) | T16.02 AC 6a |
| Next up beside T20.01: T15.06 and T15.09. T14.05, T14.06 and T14.07 wait for T20.01's merge: they edit `electron/main.ts` / `window.ts`, `host/main.ts` / `server/app.ts` and `tests/e2e-app/launch.ts`, all changed on `ticket/T20.01`. T15.06 must add one block to `server/app.ts` (T20.01 edits other lines there): low risk, noted in its scope | `git diff v2...ticket/T20.01 --stat` (21 files) | STATUS.md |

## 2026-11-20 · Paused messages (Juan's Q-067 D, Q-068 A, Q-069 C; product b6e42a3)
| Decision or call | Why (source; expertise) | Where |
| --- | --- | --- |
| TR-039 closed: the `unsent` / "Not sent" plan is dropped. A message Claude never took is **Paused** (Send, Edit, Remove, Resume); the queue pauses after Stop, an error, a usage limit, a failed send, a process death and a close (archive, delete, Stop and switch); a normal turn end and an answered request keep delivering | Juan's answers; `product/v2/screens/session-view.md` "Paused messages", sessions.md rules 13 and 16 | requests.md, T15.06, T16.02 |
| The manager work is a **new ticket T15.10**, not part of T15.06. T15.06's engineer has already built AC 1 to AC 9 and AC 11 on `ticket/T15.06` (cc5aea4) with a TODO at the `unsent` spot; widening an M ticket mid-flight would make it L and reopen finished work. T15.06 AC 10 is narrowed to "queued messages are never delivered after a death" (no `unsent` field, no `shared/chat.ts` change); the TODO becomes a pointer to T15.10 | ticket rules (one session, never L; never widen a ticket's scope in an answer); one file, one owner at a time (manager.ts) | T15.06, T15.10 |
| Order on manager.ts: **T15.06 → T15.10 → T15.07** (T15.07 now depends on T15.10, not T15.06). All three edit `server/claude/sdk/manager.ts` (T15.07 for live mode and model), so they run one after another; T15.10 also depends on T20.01 (merged-ready, in review) because it adds `held` to `host/idle.ts` | conflict avoidance; T15.10 written test-first (AC 1 and AC 2 fail on v2 today) | T15.07, T15.10, STATUS.md |
| Paused messages live in a **manager-level map**, not on the runtime: they must outlive the 10-minute process close ("it may run while only Paused messages are left, and they stay") and a process death, and are lost with the helper (Q-068 A, Q-072 A assumed). Memory only | product rule; local runtime (no new storage, ADR-020's helper owns live state, architecture §4) | T15.10, architecture §5.6 |
| New chat item shape: `you` gains `paused?: true` and `sendError?: string`; a new `{ kind: 'removed', id }` item lets the client drop a row (queued or paused). Remove on a **queued** row had no server operation in any ticket; T15.10 `removeMessage` covers both | gap found while planning (T16.02 AC 3 needed it); same-id replacement is how `ChatItem` already works | T15.10, T15.07, T16.02 |
| Routes (T15.07): `POST /api/sessions/:id/messages/:messageId/send`, `PATCH /api/sessions/:id/messages/:messageId` `{ text }`, `DELETE /api/sessions/:id/messages/:messageId`, `POST /api/sessions/:id/resume`; `GET /live` returns queued and paused items. Archived sessions: 409 with C-SES-11 | REST on the message resource; guard and refusals in one routes module (Backend) | T15.07 |
| Double press: each manager operation moves the message in memory before its first await, so a repeated call gets 409 and Claude receives the message once; the page also disables a control while its call is in flight | session-view AC 32; both layers, since two tabs can press at once (Frontend, Backend) | T15.10, T16.16 |
| The helper's idle exit gains `held: () => number` (paused messages of live sessions); archived projects' paused messages count (*assumed A pending TR-040 item 1*) | sessions.md rule 16 (Q-072 A assumed) | T15.10 |
| Stop and switch pauses queued messages like Stop (*assumed A pending TR-040 item 2*): a switch with a queue always stops Claude, and the terminal has no queue | the product's "switching is not a pause" cannot hold when the switch interrupts (Claude Code CLI: one process per session id) | T17.04, requests.md TR-040 |
| UI split in three: **T16.15** Composer paused rows in `src/ds` (blocked on **TR-041**, the design system has Queued rows only), **T16.16** page wiring for Send, Remove, Resume, focus, announcements and disabled reasons, **T16.17** Edit in place. T16.02 keeps paused items in its state and shows them neither as queued nor as sent until T16.16. T19.01 depends on T16.17 | 17 product ACs do not fit one M ticket; the port waits for the designer (handoff owns the look) | T16.02, T16.15 to T16.17, T19.01 |

## 2026-11-21 · Board sync after the T15.06, T15.09, T20.01 merges; paused-queue rules Q-070 to Q-075 and TR-040 folded in (tech lead's calls; Juan can override)
| Decision or call | Why (source; expertise) | Where |
| --- | --- | --- |
| T15.06, T15.09, T20.01 done (Juan approved; merged into v2 b7b27da, 0770d0a, 8fa29a9). Next up: T15.10, then T15.07 (both manager.ts); T14.05, T14.06, T14.07, T20.02 and T15.12 are ready too. A full `npm run verify` on v2 is still owed | merges recorded by the main thread; dependency graph | STATUS.md, ticket files |
| TR-040 closed: product owner answered A and A (9ff95db) and added C-SW-6; the plan was already written with A and A | product/decisions.md 2026-11-20 | requests.md, T15.10, T17.04 |
| The queued-message edit hold (Q-071 B) is a new ticket **T15.11**, after T15.07, instead of growing T15.10: a server-side lease of 120 s renewed every 30 s by the open edit box, a barrier in the delivery path (messages ahead go, the held one and later wait), `deferred` result not settled while held (task stays In progress), 409 `code: 'taken'` when Claude already has it. Routes `POST` / `DELETE .../messages/:id/hold` | Orca's edit lease (renewed while the editor is mounted, lapses when it is not); a lease instead of an explicit release on page close, because a closing window cannot be trusted to send anything (Q-075 A assumed); keeps T15.10 at M (ticket rules) | T15.11, T16.17 |
| Remove all is `DELETE /api/sessions/:id/paused` (the paused list as a resource), and the client hook turns `pauseLifted` into a one-shot signal; the page announces C-CHAT-34 except after Resume | REST on the collection; product "not after Resume" | T15.07, T16.16 |
| T16.16 drops old AC 5 (Send on a paused row while Claude works queues it last): paused rows exist only while Claude is idle (Q-070 A), and the race case keeps the message in place (T15.10's reading) | session-view "So paused messages exist only while no turn runs" | T16.16 |
| T16.17 grows to M (Edit on queued rows, hold renew, too-late note, restore on reopen) and depends on T15.11 | Q-071 B, Q-075 A assumed | T16.17 |
| CR15.06-01: `app.close()` awaits the manager's `closeAll()` in **T15.07** (the first ticket that lets the renderer start sessions); not T20.07 (sidebar line, unrelated). This is the server's close (helper stop), not Quit | code review note; TQ-012 B (Quit keeps Claude running) | T15.07 AC 13 |
| CR15.06-02 and -03 stay in T15.10 (already written: an error or Stop turn always settles; manager wiring test) | code review notes | T15.10 |
| BUG-090 and CR15.09-01 go to a new small **T15.12** (`prompts.ts` only, parallel): `sanitise(v).trim()` in the answered check, first summary line capped at 80; T16.03 depends on it. CR15.09-02 (cut JSON ends with "…") needs no change; T16.03 shows it as given unless the handoff draws a hint | the approval text must be honest before any card shows it (security); one file, parallel-safe | T15.12, T16.03, bugs.md |
| CR20.01-01 (pid reuse keeps the helper up) → T20.02 AC 4a, using the start-time check the sweep already needs. CR20.01-02 (pipe hands the token to whoever opens it) → T20.03: check the effective DACL; if other accounts can open the pipe, move the token to a user-only file; ADR-020 noted. CR20.01-03 (`?token=` fallback) → T17.01: token in the header only, repeated header refused | localhost security (R-RUN-2); Node cannot set a named-pipe DACL directly, so the fallback is to stop sending the secret over the pipe | T20.02, T20.03, T17.01, ADR-020 |
| T17.04: Stop and switch pauses (confirmed), confirm adds C-SW-6 when messages are queued (`queued` count in `needsConfirm`), terminal turns never lift the pause (Q-074 A assumed) | TR-040 answer; session-view AC 40, AC 41 | T17.04 |

## 2026-11-22 · T16.02 questions from the senior engineer (tech lead's calls; Juan can override)
| Decision or call | Why (source; expertise) | Where |
| --- | --- | --- |
| The session page gets its record from a new read-only `GET /api/sessions/:id` in T16.02, read through one hook `useSessionRecord(id)`; T15.07 never had that route (the ticket context was wrong) | smallest unblock; one seam so the source can change once (frontend, state) | T16.02, architecture §5.6 |
| Session records move into the client cache in a new small **T16.18** (after T16.02): the server already sends `sessions` in `/api/state`, `changes` events, command results and conflicts; only `cache.ts` drops them. Lists (T16.05, T16.12), rename and delete (T16.13) and Home (T16.14) read the cache; no `GET /api/sessions?projectId=` (T16.05 context corrected) | live updates without polling and one source of truth, as v1's ADR-012 cache (data); the engineer's "B is large" overestimated it | T16.18, T16.05, T16.12, T16.13, T16.14 |
| `window.cc.platform` = the preload's `process.platform`, added in T16.02; read by a local cast because T14.05 owns the `window.cc` type | sandboxed preloads expose `process.platform` (Electron); avoids a type clash with T14.05 (local runtime) | T16.02, architecture §2.3, ADR-013 |
| architecture §2.3 and ADR-013 now list `focusWindow()` (T14.05's finding: `window.focus()` does not restore a minimised window) and `platform` | owed doc fix from T14.05's evidence | architecture §2.3, ADR-013 |
| The Terminal option is disabled through new props (per-option `disabled`/`title` on `Segmented`, `disabledViews` on `SessionHeader`), not by patching the DOM; TR-042 asks the designer to catch the design system up | a DOM patch is lost on remount and invisible to tests; same pattern as TR-019 and TR-024 (frontend, accessibility) | T16.02, requests.md TR-042 |
| Blocking states on the page: archived from the project's `archivedAt` in the cache; folder missing from `checkFolder(cwd)` on open plus a refused send's reason (which wins); CLI missing from `useMachineReport`. Fixture gains `s-acme-1` and `s-oldsite-1` | reuse existing checks; the send's answer is the server's truth (backend) | T16.02 AC 8a, 8b |

## 2026-11-22 · T16.02 code review round 1 questions (tech lead's calls; Juan can override)
| Decision or call | Why (source; expertise) | Where |
| --- | --- | --- |
| CR16.02-02: the permission pill is not wired in T16.02. The Composer renders the mode menu only when `onModeChange` is given, otherwise the current mode as a plain tag (title = its description); no model control without `onModelChange`; nothing while the mode is unknown. T16.06 passes the handlers | a safety-looking control that silently does nothing is worse than none; a read-only tag tells the truth about the mode and cannot suggest Claude is read-only; live `setPermissionMode` with rollback and the pending-card rule are T16.06's tested scope (frontend, accessible components) | T16.02, T16.06 |
| CR16.02-03: same rule for the rename pen (only with `onRename`) | no dead controls in the Tab order | T16.02, T16.13 |
| CR16.02-04: `GET /history` says `gone: true` only when there is no transcript, the record has `lastActivityAt`, and the manager does not hold the session open (`!isOpen`). No time window | Claude writes the transcript a moment after a turn starts, so an open session can be ahead of its file; `isOpen` is exact where a seconds threshold is a race (Claude CLI, local runtime). T15.07 contract amended | T16.02, T15.07 |
| CR16.02-05 and -06 taken in round 2: a refusal clears when the record, the project's `closedAt` or the folder check changes | a stale refusal blocks the page with no way out but leaving it | T16.02 |
| Reload mid-turn duplicates (transcript `h:` and stream `s:` items of the running turn): new **T16.19**. `/live` gains `turn: { startedAt, items }`; the page drops history items at or after `startedAt` and shows the turn from the stream; the fake SDK learns to write a transcript so the e2e reproduces it; Juan checks one real session in review | a real defect that tests cannot show today; cutting by turn start avoids fuzzy id matching between two sources (data, Claude CLI transcripts) | T16.19, T15.07 note |

## 2026-11-22 · T16.02 QA round 1 rulings (tech lead's calls; Juan can override)
| Decision or call | Why (source; expertise) | Where |
| --- | --- | --- |
| AC 4's clause "the task shows Stopped by you" removed from T16.02; BUG-100 folded into T18.01 as AC 4a: Stop's task effect (Waiting for you, `stopped`, History row, no "working in the background" banner) is applied server-side for a task-owned session, whichever surface pressed Stop | T15.06 (done) says an interrupted turn changes no lane and leaves Stop to T18.01; one server rule covers card, drawer and session page alike (backend; R-CL-34) | T16.02, T18.01, BUG-100 |
| BUG-098 folded into T16.02: Claude's markdown headings render one level down, capped at h6; `.cc-prose h5, h6` join the 14px rule | one `h1` per page (the session title); WCAG 1.3.1 outline (accessibility) | T16.02 |
| BUG-099 → T16.19: the CLI's `[Request interrupted by user]` line becomes the interrupted result item in the history reader, as on the live path | same files and fake-SDK transcript writer as T16.19 (Claude CLI transcripts) | T16.19 |
| QA16.02-06 / BUG-083: `.cc-prose` lists get disc, circle (nested) and decimal markers; no TR | the canvas has no list reset and keeps `padding-left` for markers, so markers are the design intent (design system port) | T16.02 |
| Area-key focus ring: `focus({ focusVisible: true })` plus a `data-area-focus` marker styled with the existing focus outline | Chromium does not set `:focus-visible` on a script focus after a prevented Ctrl+key; the marker works in every engine (frontend, WCAG 2.4.7) | T16.02 |

## 2026-11-23 · T20.02 code review round 1 and T16.18 review questions (tech lead's calls; Juan can override)
| Decision or call | Why (source; expertise) | Where |
| --- | --- | --- |
| Q2 / CR20.02-01: a stopped session's reason lives on the record, `ClaudeSession.stopped?: { by: 'archive' \| 'delete' \| 'helper-restart' \| 'helper-stop'; at; request? }` (same shape as `Task.session.stopped`, whose `by` also gains the two helper values). `markStopped` writes it for every owner kind; the manager removes it on the next turn. The session page shows C-CHAT-10 (`helper-restart`), C-CHAT-11 (`archive`), C-CHAT-9 (`helper-stop`, T20.03) as the last log row and in the status line. Additive optional field, no schema bump | the new helper has no in-memory log for the dead one, so a log item cannot carry it; the record already reaches the page live through the T16.18 cache; one field serves T20.02, T20.03 and T15.08's archive (data model; R-DATA additive change) | T20.02 (Round 2 fixes), T20.03, architecture §4 |
| Q1 / CR20.02-02: receipts for helper stop and restart are kept, with no new prompt storage: a `waiting` record already holds the oldest request's line in `question`; `markStopped` copies it to `stopped.request`, and T16.03 draws one C-PERM-13 / C-PERM-12 receipt from it before the stopped row. No product change needed | product requires the receipts (`answer-claude.md`, `background-helper.md`); the data is already on disk, so dropping them would cost a product change for no saving | T20.02, T20.03, T16.03 (AC 12a, now depends on T20.02), architecture §5 |
| CR20.02-03 (drawer reason for app sessions) and CR20.02-04 (`ours` cache keyed by session and pid, pruned) taken in T20.02 round 2; CR20.02-05 left to T20.09's `exiting` (logged there) | cheap and in the same files; -05 is already T20.09's AC 5 | T20.02, T20.09 |
| CR16.18-01: delete the dead `fetchSession` and its test in T16.05; the `GET /api/sessions/:id` route stays | no caller and no planned one (T16.13 uses PATCH and the cache) | T16.05 |
| CR16.18-02: one shared `cache.settleSession(session)` in `cache.ts` (`newer()` rev rule); T16.04 and T16.05 (whichever starts first adds it) and T16.12 call it with the create reply before navigating; T16.04 and T16.05 not at the same time | three tickets create then navigate; one helper keeps the rev rule in one place (state management) | T16.04, T16.05 (AC 1a), T16.12 (AC 4a) |
| BUG-101 → new **T16.20** (no-op attribute writes in `SortableCard`, and stop the board re-render on session-only changes); size S, parallel | v2 emits session changes on every turn, so the pre-existing cost grows (R-Q-4) | T16.20 |
| Housekeeping: T14.06, T14.07, T15.07, T15.08, T15.10, T15.11, T15.12, T16.02, T16.18, T16.19 marked done (merged into v2 by the main thread); T14.05 stays in-review for Juan's two hand checks | main thread's merge record | ticket files, STATUS.md |

## 2026-11-24 · T16.05 QA bugs, T20.03 engineer questions, board sync (tech lead's calls; Juan can override)
| Decision or call | Why (source; expertise) | Where |
| --- | --- | --- |
| BUG-104 → new **T16.21**: each turn has one source, as in T16.19. Stream items carry `turn` = their turn's start time (epoch ms, from the manager); the latest `GET /history` page answers `endedTurns` (the last ended turn's start, read before the transcript); the page drops stream items with `turn <= endedTurns`. Depends on T16.05; not with T16.04 (`src/data/sessions.ts`). T16.05 not held for it | the T16.19 cut covers only a turn running at page load; a server-stamped key makes the dedupe independent of arrival order; a start time (not a counter) stays increasing across helper restarts; no fuzzy time or `h:`/`s:` id matching (state management, Claude CLI transcripts) | T16.21, BUG-104, E16 README |
| BUG-105 → **TQ-023** for Juan, recommendation A (C-SES-13's accessible name and T16.05 AC 6 follow the shared `Tabs` Count, no comma). T16.05 ships with that wording pending the answer | a product copy line versus a shared design-system contract; inaudible difference (accessibility, design system) | TQ-023, T16.05 |
| T20.03 (a): ADR-020 and architecture §6 record the Windows pipe DACL (Everyone and ANONYMOUS LOGON read; SYSTEM, Administrators, the user full). Token off the pipe, in `<data>/helper.token` (0600 where modes exist); macOS socket 0600. Another local account can still send `stop`: accepted for v2, hardening path noted (require the token in `stop`) | the engineer's measured DACL (`NamedPipeClientStream.GetAccessControl()`); Node cannot set a pipe DACL; single-user machine; `stop` loses no conversation (local runtime security, R-RUN-2) | ADR-020, architecture §6, T20.03 |
| T20.03 (b): silent uninstall (`/S`) with the helper running exits -1 because electron-builder's running-app check precedes `customUnInit`: accepted and documented, no `customCheckAppRunning` macro. AC 7 and step 5 name the interactive uninstaller (QA, or Juan's hand check if it cannot be driven); T19.01 AC 5 checks it with the helper running; T19.04's README gives the scripted order (`--stop-helper` first) | install, upgrade (installer's `customInit` runs before the old uninstaller) and the interactive uninstall already stop the helper gracefully; the silent failure is safe (nothing removed, data kept); a custom macro would make NSIS own closing window, tray and helper (packaging, ADR-017) | ADR-020, T20.03, T19.01, T19.04 |
| Board sync: T16.20 (merge e233845) and T20.02 (merge fae7eb6) marked done, merged into v2 by the main thread 2026-11-23. T14.05 and T16.05 stay in-review (not merged). STATUS's "In code review" corrected to T16.06 and T20.03 | main thread's merge record; ticket files are the source of truth | ticket files, STATUS.md |

## 2026-11-24 · TQ-023 answered, board sync after merges
| Decision or call | Why (source; expertise) | Where |
| --- | --- | --- |
| TQ-023 = **A** (Juan): the Claude sessions tab's accessible name follows the shared `Tabs` Count, no comma ("Claude sessions 2 waiting for you"). T16.05 AC 6 and Scope updated; BUG-105 resolved; TR-043 asks the product owner to update C-SES-13 and the flow's AC 10 (not sent) | Juan's answer; one wording for every tab (design system) | T16.05, open-questions.md, bugs.md BUG-105, requests.md TR-043 |
| T16.05 (merge ddf3f15) and T16.06 (merge b175719) marked done; T20.03 back in progress (code review round 1, CR20.03-01) | main thread's merge record; ticket files are the source of truth | ticket files, STATUS.md |
| Next up after the merges: T16.03, T16.04, T16.21 (not with T16.04), T16.12, T16.13, T20.07; one free slot while T17.01 and T20.03 run. T16.03 first: it unblocks T16.14 and the tray chain (T20.09) | critical path (build order) | STATUS.md |
