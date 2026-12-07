# v2 status

2026-11-25 · 77 tickets in 7 epics · todo 28 · blocked 0 · in-progress 2 · in-code-review 0 · in-qa 0 · in-review 1 · done 46 (counts from the ticket files)

Rebuilt 2026-11-25 (tech lead, second time today) after the ux-designer run (855a25a): **TQ-024 closed** (Juan A; TR-041 and TR-038 were already designed on 2026-11-21, 5963884), so **T16.15 is unblocked**; **TR-044 ruled** (pinned footer as head, scrolling middle and a non-sticky foot; log and dock floors), T16.22 rewritten; **DQ-015 decided by Juan** (Orca's way: Quit and stop Claude always asks), T20.06 and T20.08 updated, with rulings on T20.06's code-review findings (immediate force kill, no grace). New designer questions DQ-020, DQ-021 (non-blocking, assumed A). Earlier today: ten merges and the bug triage (`decisions.md` 2026-11-25).

Pipeline and rules: `README.md` (same as v1's `plan/README.md`). Ticket worktrees branch from `v2`; this board and the plan files are committed on `v2` (worktree `dashboards-wt\v2-main`). Up to three agents at a time; `manager.ts` one ticket at a time.

History: rebuilt 2026-11-18 (TQ-009 to TQ-018), 2026-11-19 (T14.01 spike, TR-035/TR-036 answers, Juan's v2 answers), 2026-11-20 (paused messages Q-067 D, Q-068 A, Q-069 C), 2026-11-21 (Q-070 to Q-073, TR-040), 2026-11-22 (T16.02 rounds, T16.18, T16.19), 2026-11-23 (T20.02 rulings, T16.20), 2026-11-24 (T16.05 bugs, T20.03 rulings, TQ-023, the T16.03/T17.01 findings), 2026-11-25 (ten merges, bug triage, TQ-024; then the designer run, TR-044, DQ-015). Details in `decisions.md`.

**Owed:** one full `npm run verify` on the v2 tip (every merge so far was verified on its own branch, with load-only e2e failures re-run alone). Run it once with the machine quiet; T19.05 makes it trustworthy under load.

## Next up (dependencies all done; in flight: T17.04 and T20.06, both in progress, so one slot is free)
1. **T18.01** Background runs become app sessions: QA passed 2026-12-05, waiting for Juan (critical path to the installer; unblocks T18.06). Holds the `manager.ts` slot: not at the same time as T15.13 or T20.11 until it merges.
2. **T18.02** General-task conversations move to chat sessions (M, parallel; on the installer's path).
3. **T16.15** Port the Composer's paused rows (M, parallel; `src/ds` only). Heads the T16.15 → T16.16 → T16.17 chain the installer needs. Build from the Composer README, `index.d.ts`, `bundle.js` and `handoff/v2/components.md` (see the ticket).
4. **T20.13** crash.spec under load: QA passed, waiting for Juan (S, test-only; BUG-114, BUG-115). Product finding filed as BUG-122: a restarted helper exits 1 under load (the test now reports it by its text).
5. **T19.05** e2e load-only failures (M, test-only; BUG-092, BUG-096). Makes the owed full verify trustworthy; T19.01 depends on it. QA passed 2026-12-06: full verify green, waiting for Juan (branch `ticket/T19.05`, commit ee20572); smoke 5 s to 20 s needs a tech-lead ruling.
6. **T20.07** The sidebar's helper line (S): QA passed 2026-12-06 (ticket/T20.07, commit b897244), waiting for Juan.
7. **T20.05** Whole-window helper pages (M; `electron/helper.ts`): QA passed 2026-12-06 (ticket/T20.05, commit 85a7caa), waiting for Juan. BUG-129 filed (no navigation guard on the startup page); two copy-deck strings for the product owner (CR20.05-01).
8. **T16.24** Invisible Other answer keeps Send answers disabled (S; BUG-110, BUG-091): QA passed 2026-12-06, waiting for Juan (commit 0104330).
9. **T15.13** Archived sessions refused on the server (S; BUG-093): QA passed 2026-12-06 (commit ffa4c8e), waiting for Juan.
10. **T16.26** No sideways scroll at 360 px on the session page (S; BUG-103): QA passed 2026-12-06 (commit 1fe45f5), waiting for Juan. Not with T16.22.
11. **T16.25** Space drop opens no Move menu (S; BUG-086; `@drag` twice): QA passed 2026-12-06 (ticket/T16.25, commit 4bbaf67), waiting for Juan. BUG-128 filed (pre-existing keyboard-drag quirk).
12. **T16.22** Docked cards: heading and footer in view, log and dock floors (M; TR-044 ruled, BUG-111; card markup changes). Not with T16.26. QA passed 2026-12-06 (ticket/T16.22, commit 57b7948), waiting for Juan.

13. **T17.07** No "Stopped by you" after Stop and switch, and the C-PERM-14 receipt (M, parallel; BUG-117, Juan 2026-12-06): QA passed 2026-12-06 (ticket/T17.07, commit 4e9aa18), waiting for Juan. BUG-133 and BUG-134 filed (minor). Touches `switch.ts`, the history route and `Receipts.tsx`; no `manager.ts`.

Ready but held for a merge:
- **T20.04** Sessions keep running after quit (deps done) and **T20.11** one stopped row (deps done): after **T20.06** merges (same quit path and `stopAll`).

Order after that:
1. T20.06 → T20.08 → T20.09 → T20.10 (also T14.05 and T18.05); T20.06 → T20.04, T20.11.
2. T17.04 → T18.03, T18.04 → T18.05; T18.01 → T18.06 (not with T18.03).
3. T16.15 → T16.16 → T16.17.
4. E19 with Juan: T19.01 (after all of the above, T15.13, T16.22, T16.24 to T16.26, T18.06, T19.05 and T20.11) → T19.02, T19.03 → T19.04.
5. v1: T13.05 (v1 release, with Juan) is on v1's board; it does not block v2 work (Juan's waiver on T14.01).

## In progress (senior-engineer)
- **T18.06** Drawer Session details read the app session: QA passed 2026-12-06 (branch `ticket/T18.06`, commit 40e1642), waiting for Juan. No bugs; a session whose record is missing shows Folder and Started only (CR18.06-02, accepted).
- **T18.03** Retire the Claude desktop hand-off: in review, QA passed 2026-12-06 (branch `ticket/T18.03`, commits 7220d86, f5f5278). Not with T18.06; T18.04's scope shrinks (terminal.ts, windowFocus, focusLive deleted here).
- **T20.06** Quit and stop Claude: code review round 2 passed 2026-12-05 (two non-blocking notes), QA passed 2026-12-05 (round 2), now in-review for Juan. Ticket updated 2026-11-25: always ask (DQ-015, Juan), the quitting stop is an immediate force kill with no stdin close and no 3 s grace (new AC 3a), a retry keeps the previous survivors, an alive pid with an unreadable start time counts as alive.

## In code review (code-reviewer)
- **T20.09** The tray shows when Claude needs Juan: code review passed 2026-12-06 (ticket/T20.09, commits 5ddff02, f6ca0c3). Control pipe protocol 2; the crash watch now carries the subscription. Full verify: units green, 30 browser e2e failures under load pass alone, `e2e:app` green after one T20.08 spec moved to the empty store.
- **T20.05** Whole-window helper pages: ready for code review 2026-12-06 (ticket/T20.05, commit 85a7caa). Screenshots: `dashboards-wt\T20.05\command-center\test-results\shots\`. Full `npm run verify` not run (T19.05 was verifying); its parts were.
- **T16.17** (in-review, not merged) Edit a paused or queued message in place: QA passed 2026-12-06 (commit 24ea342). Look: `dashboards-wt\T16.17\command-center\test-results\qa\T16.17\` (01-paused-edit-light, 04-queued-edit-light, 05-queued-edit-dark, 11-toolate-dark-360); `/sessions/s-play-1`: send "go #scenario:slow", queue two, Stop, Edit.

## In QA (qa-engineer)
- (none)

## Waiting for Juan

- **T20.10** (done, merged into v2 2026-12-06) macOS notifications with no window: nothing to see on Windows (main posts nothing there); proved through the test seam (one "Claude needs an answer" / "Claude finished" record windowless, none with a window, none with the switch Off or on win32); screenshots in `dashboards-wt\T20.10\command-center	est-results\qa\T20.10\`. The real macOS check is T19.02.

- **T20.09** (done, merged into v2 2026-12-06) The tray shows when Claude needs Juan: no screenshots (the tray is the OS's); automated tray specs all pass. Still to look at by hand on Windows: the amber dot at 100/150/200% scale on a light and dark taskbar, and clicking the icon. macOS stays in T19.02.

- **T20.08** (in-review, QA passed 2026-12-06, commit 160a61e, not merged) Tray icon and close behaviour (Windows): look at `dashboards-wt\T20.08\command-center\test-results\qa\T20.08\` (overflow-light, menu-light, stop-confirm-light). macOS stays in T19.02. MERGED into v2 2026-12-06.

- **T20.07** (in-review, QA passed, not merged) The sidebar's helper line: look at `dashboards-wt\T20.07\command-center\test-results\qa\T20.07\` (02-two-working-light, 05-two-working-dark, 06-two-working-dark-360). Commit b897244.
- **T16.26** (in-review, QA passed, not merged) No sideways scroll at 360 px on the session page (BUG-103, BUG-126): look at `dashboards-wt\T16.26\command-center\test-results\qa\T16.26\` (mcp-wide-light-360, mcp-wide-dark-360, steps-expanded-dark-360, steps-dark-1440). Commit 1fe45f5. Also confirmed: e38178a fixes T16.05 `project-sessions.spec.ts:78` on the v2 tip.
- **T18.05** (in-review, QA passed, not merged) Settings and Context wording: look at Settings (Permissions row, Notifications On / Off, data folder in the header) and a project Context tab ("Start Claude in Auto mode"). Screenshots in `dashboards-wt\T18.05\command-center\test-results\qa\T18.05\`. No hand checks needed beyond a look.
- **T15.13** (in-review, not merged) Archived sessions refused on the server (BUG-093): QA passed 2026-12-06 (commit ffa4c8e). No UI. Evidence: `dashboards-wtT15.13command-center	est-resultsqaT15.13api-run.txt` (every mutating call 409 C-SES-11, terminal 4001, rev unchanged; unarchive works again). Full verify: unit 3058 pass; e2e 3 load-only failures pass alone; e2e:app 59 pass.
- **T18.04** (in-review, not merged) Retire the external terminal: QA passed 2026-12-06 (commit e860819). Look: `dashboards-wt\T18.04\command-center	est-results\qa\T18.04\` (02-settings-dark, 03-settings-light-360, 01-terminal-view-dark, 01-drawer-dark). Hand check: `?task=t-waiting` on the default fixture, Open conversation, Terminal. CR18.04-02 (R-OS-4, R-OS-30 to R-OS-32 still describe the terminal) waits for the tech lead.
- **T20.11** (in-review, not merged) One stopped row after an app stop: QA passed 2026-12-06 (commit fac9f02). Look: `dashboards-wt\T20.11\command-center\test-results\qa\T20.11\` (ac1-plain-dark, ac1-permission-light-360, ac4-stopped-by-you-light).
- **T20.04** (in-review, not merged) Sessions keep running after quit: QA passed 2026-12-06 (commit bf6b8b2). Look: `dashboards-wt\T20.04\command-center	est-results\qa\T20.04\` (step6-chat-reopened-dark, step6-terminal-reopened-dark, step2-pending-card-light). Optional hand check in `npm run app`: start a chat, quit, reopen, it keeps streaming. Held for a merge after T20.06.
- **T18.03** (in-review, not merged) Retire the Claude desktop hand-off: QA passed 2026-12-06 (commit f5f5278). Look: `dashboards-wt\T18.03\command-center\test-results\qa\T18.03\` (01-chat-light, 03-waiting-drawer-light, 02-cleared-launch-light, 05-settings-dark-360). Merging into v2 conflicts in `tests/e2e/general-chat.spec.ts` ~line 171: keep the branch's `/api/sessions` post expecting 409. Minor BUG-123 to BUG-126 logged.
- **T16.16** (in-review, not merged) Paused messages on the session page: QA passed 2026-12-06 (commit 21aa268). Look: `dashboards-wt\T16.16\command-center\test-results\qa\T16.16\` (s1-paused-light, I-three-dark, I-three-light-360, A-after-send-queued-light); `/sessions/s-play-1`: send "go #scenario:slow", queue two, Stop. Edit is hidden until T16.17 (CR16.16-01, accepted). Minor BUG-121 (360 px log squeezed, older than this ticket). Overlaps T18.02 in `SessionPage.tsx`.
- **T18.02** (in-review, not merged) General-task conversations in chat sessions: QA passed 2026-12-05 (commit 6ffb8d2). Look: `dashboards-wt\T18.02\command-center\test-results\qa\T18.02\` (ac1-drawer-row-light, ac1-session-light, ac6-talk-kevin-light, ac3-fallback-light). BUG-119 (two tabs sending first message at once make two sessions) and BUG-120 (409 text doubled stop, useless Try again) logged, minor.
- **T16.15** (in-review, not merged) Composer paused rows: QA passed 2026-12-05 (commit 2b6b61f). Look: `dashboards-wt\T16.15\command-center\test-results\qa\T16.15\` (03-three-paused-messages-dark, 07-editing-a-queued-row-light, 315-paused-rows-with-long-text-light-360); `/__ds`, section Session frame. Edit shows on every row but does nothing until T16.16 (CR16.15-01, accepted).
- **T17.04** (in-review, not merged) Switch a session between chat and terminal: QA passed 2026-12-05 (commit 36ee84d). Look: `dashboards-wt\T17.04\command-center\test-results\qa\T17.04\` (3-confirm-light/dark, 1-terminal-light, 2-chat-after-terminal-light). Juan decided 2026-12-06: fix BUG-117, no "Stopped by you" after Stop and switch: fix ticket **T17.07** (todo; T17.04 is merged, d4f4867). Was: after Stop and switch the chat history says "Stopped by you" (BUG-117); the flow says it should not.
- **T20.06** (in-review, not merged) Quit and stop Claude: QA passed. Optional look: `dashboards-wt\T20.06\command-center	est-results\qa\T20.06\` (confirm light, dark, 360 px, busy); File → Quit and stop Claude… in `npm run app`. BUG-116 (buttons not full width at 360 px) logged.
- **DQ-020** [answered A by Juan 2026-12-06]: at 360 to 480 px wide with a card waiting, the page scrolls up and down (about 230 px at 360 × 700), never sideways, nothing hidden. B: compact header and composer while a card waits; C: hide the conversation. T16.22 builds A. `open-questions.md`.
- **DQ-021** [answered A by Juan 2026-12-06]: no automatic scroll to a card that arrives below the fold on a too-small window (badge and Respond instead). B: scroll unless Juan is typing or scrolled in the last 5 s; C: always scroll. `open-questions.md`.
- **T14.05** (in-review, not merged) Native folder dialog, opener and notification click: two hand checks in the app, the real folder picker (Browse) and a real Windows toast click that restores the window and opens the drawer (lists in the ticket). Merge only after both. Note: until T18.05, notifications are on from first launch in the app (BUG-095), so the toast check needs no Turn on step.
- **T20.03** (merged, done) optional hand check: double click Stop background helper in the real app; it restarts once and stays on Settings.
- **T20.02** (merged, done) optional hand check: kill the helper in Task Manager during a real working Claude session; the page should say "Stopped because the background helper restarted." and no claude.exe tree of it should remain.
- **T16.19** (merged, done) real-CLI reload check: a long Bash step (`sleep 60`), reload mid-step: each item once; Stop and reload: "Stopped by you", no "You said: [Request interrupted by user]".
- **T17.02** (merged, done) optional look: the terminal pane screenshots in `dashboards-wt\T17.02\command-center\test-results\qa\T17.02\` (`r3-*.png`); the real clipboard and link were checked by QA.
- Product questions open with assumed answers: Q-074 A (terminal turns do not send paused messages; T17.04), Q-075 A (queued edit hold lapses within 2 minutes; T16.17), Q-057 A (sessions without a task on Home and in toasts; T16.14, T16.23, both merged). Designer's DQ-014 B, DQ-016 A, DQ-017 A, DQ-018 A, DQ-019 A (`open-questions.md`). DQ-015 is decided (always ask).
- **Not sent** (product owner not reached from this run; the main thread relays them, `requests.md`): **CR-V2-09** resend (edit box name vs caption; option a recommended: caption "Edit paused message" / "Edit queued message"), **CR-V2-10** (session-view item 1, AC 12, new AC 12a), **TR-043** (C-SES-13 without the comma), **TR-045** (C-TERM-6 "Couldn't copy the selection."), **TR-046** (record DQ-015 always-ask in flows §4a, AC 17, C-HLP-18 n = 0; designer's records too). TR-042 (Segmented disabled options, ux-designer) still open, non-blocking.

## Blocked
- (none)

## Bugs
- Open, not yet triaged: **0** (v2). Triaged 2026-11-25: BUG-085 and BUG-097 → T18.06; BUG-086 → T16.25; BUG-091 and BUG-110 → T16.24; BUG-092 and BUG-096 → T19.05; BUG-093 → T15.13; BUG-094 → T19.04; BUG-095 → T18.05; BUG-102 → T20.11; BUG-103 → T16.26; BUG-111 → T16.22 (TR-044 ruled); BUG-113 fixed (T16.13); BUG-114 and new BUG-115 → T20.13. Earlier: BUG-107 won't fix, BUG-108 → T20.11, BUG-109 → T20.12 (done), BUG-112 fixed (T17.02), BUG-104 → T16.21 (done), BUG-105 resolved (TQ-023 A), BUG-106 fixed, BUG-101 → T16.20, BUG-098 → T16.02, BUG-099 → T16.19, BUG-100 → T18.01, BUG-090 → T15.12, BUG-087 to BUG-089 → T15.09.

## E14 · Electron foundation
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T14.01 | "Spike: versions, native modules and the detached helper on Windows" | done | T13.05 | 2026-11-19 |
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
| T20.04 | Sessions keep running after quit and reconnect on reopen | in-qa | T20.02, T15.07, T17.01 | 2026-11-18 |
| T20.05 | "Whole-window helper pages: couldn't start, keeps stopping, can't tell" | in-review | T20.02, T16.11 | 2026-11-19 |
| T20.06 | Quit and stop Claude | in-review | T20.03, T20.02 | 2026-11-25 |
| T20.07 | The sidebar's helper line | in-review | T20.02, T15.07 | 2026-11-19 |
| T20.08 | A tray icon while the app runs, and Orca's close behaviour per platform | in-qa | T20.06, T20.02, T14.08, T14.07 | 2026-11-25 |
| T20.09 | The tray shows when Claude needs Juan (attention icon, tooltip, Dock badge) | done | T20.08, T15.06, T16.14 | 2026-11-19 |
| T20.10 | macOS notifications while the app runs with no window | done | T20.09, T14.05, T18.05 | 2026-11-25 |
| T20.11 | A session stopped by the app shows one stopped row, never "Stopped by you" (BUG-108) | in-review | T20.03 | 2026-12-06 |
| T20.12 | crash.spec waits for the new helper's origin before navigating (BUG-109) | done | T20.02 | 2026-11-25 |
| T20.13 | crash.spec under load: the restart loop waits on the supervisor, and the launch helper's quit cannot hang (BUG-114, BUG-115) | in-review | T20.12 | 2026-12-06 |

## E15 · Claude sessions in the background helper
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T15.01 | Claude sessions as store records (schema v5) | done | T14.02 | 2026-11-19 |
| T15.02 | Our own Claude process spawner, environment and version check | done | T14.01 | 2026-11-19 |
| T15.03 | A scripted fake SDK for tests and fixtures | done | T14.01 | 2026-11-19 |
| T15.04 | "Chat session manager: start, resume, stream, interrupt, close" | done | T15.01, T15.02, T15.03 | 2026-11-20 |
| T15.05 | Permission and question prompts held until Juan answers | done | T15.04 | 2026-11-20 |
| T15.06 | An app session drives its task's status, toasts and notifications | done | T15.05 | 2026-11-21 |
| T15.10 | The queue pauses after Stop, an error or a crash, and Juan's next turn lifts it (Paused messages in the manager) | done | T15.06, T20.01 | 2026-11-23 |
| T15.07 | Sessions API, chat events and history | done | T15.10 | 2026-11-23 |
| T15.11 | The edit hold on a queued message (the queue waits at it; lapses 2 minutes after the page closes) | done | T15.07 | 2026-11-23 |
| T15.08 | Archiving or deleting stops the Claude sessions it owns | done | T15.07 | 2026-11-23 |
| T15.09 | What Juan approves is complete and clean (prompt summaries, sanitising, every question answered) | done | T15.05 | 2026-11-21 |
| T15.12 | An answer of only invisible characters is refused, and a long tool name cannot stretch the summary | done | T15.09 | 2026-11-23 |
| T15.13 | An archived project's sessions refuse send, stop, settings changes, answers and the terminal on the server (BUG-093) | in-review | T15.07, T16.13 | 2026-12-06 |

## E16 · Chat view
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T16.01 | "v2 tokens, icons and the session atoms (Choice, SessionBadge, Prose, CodeBlock)" | done | none | 2026-11-19 |
| T16.10 | "Menu: radio items, second lines, open upwards, and the v2 focus pattern (re-check the Move menu)" | done | none | 2026-11-19 |
| T16.07 | "Port ActivityGroup, SessionNote, SessionRow and the ChatMessage plain variant" | done | T16.01 | 2026-11-19 |
| T16.08 | Port PermissionCard (with the plan card) and QuestionCard | done | T16.01 | 2026-11-19 |
| T16.11 | Port TerminalPane, StartupNotice and the AttentionPanel request tags | done | T16.01 | 2026-11-19 |
| T16.09 | Port Composer, SessionHeader and SessionLog | done | T16.01, T16.10 | 2026-11-20 |
| T16.15 | Port the Composer's paused rows (Paused tag, Send, Edit, Remove, Resume, Remove all, edit in place on paused and queued rows) | in-review | T16.09 | 2026-12-05 |
| T16.02 | "The session page: history, streaming, send, queue, stop" | done | T16.07, T16.09, T15.07 | 2026-11-23 |
| T16.03 | Docked permission, question and plan cards, and Respond opens them | done | T16.02, T16.08, T15.09, T15.12, T20.02 | 2026-11-24 |
| T16.04 | Start in Claude opens an in-app session | done | T16.02, T16.18 | 2026-11-25 |
| T16.06 | Permission-mode and model pills in the composer | done | T16.02 | 2026-11-24 |
| T16.19 | Reload mid-turn shows each item once (transcript and stream do not overlap) | done | T16.02 | 2026-11-23 |
| T16.18 | Session records in the client cache (lists, Home and the session page read live records) | done | T16.02 | 2026-11-23 |
| T16.05 | The project's Claude sessions tab and New session | done | T16.02, T16.18 | 2026-11-24 |
| T16.12 | General conversations page and New conversation | done | T16.05, T16.18 | 2026-11-25 |
| T16.13 | Rename a session and delete project or general sessions with Undo | done | T16.05, T16.18 | 2026-11-25 |
| T16.14 | "Sessions on Home: Waiting rows with tags, owner lines and counts" | done | T16.03, T16.05, T16.11, T16.18 | 2026-11-25 |
| T16.16 | Paused messages on the session page (Send, Remove, Resume, Remove all; Juan's next turn sends them) | in-review | T16.02, T16.15, T15.07 | 2026-11-25 |
| T16.17 | Edit a paused or queued message in place (the queue waits while a queued message is edited) | in-review | T16.16, T15.11 | 2026-11-25 |
| T16.20 | The board stays still when only a session changes (BUG-101) | done | T16.18 | 2026-11-24 |
| T16.21 | A turn that ends before the session page loads shows once (BUG-104) | done | T16.05 | 2026-11-25 |
| T16.22 | Docked cards keep their heading and buttons in view, and the log keeps a floor above the dock (TR-044, BUG-111) | in-qa | T16.03 | 2026-12-06 |
| T16.23 | Project sessions and general conversations raise the "needs an answer" toast and notification | done | T16.03, T16.14 | 2026-11-25 |
| T16.24 | An Other answer with no visible text keeps Send answers disabled (BUG-110, BUG-091) | in-review | T16.03, T15.12 | 2026-12-06 |
| T16.25 | Dropping a card with Space does not open its Move menu (BUG-086) | in-review | none | 2026-12-06 |
| T16.26 | The session page has no sideways scrollbar at 360 px (BUG-103) | in-review | none | 2026-11-25 |

## E17 · Terminal view
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T17.01 | PTY manager in the helper and the terminal WebSocket | done | T15.02, T15.04, T14.07 | 2026-11-25 |
| T17.05 | Programs started by the app do not inherit ELECTRON_RUN_AS_NODE, and the terminal input cap counts bytes | done | T17.01 | 2026-11-25 |
| T17.02 | The terminal pane (xterm.js in our design) | done | T17.01, T17.05, T16.11, T16.02 | 2026-11-25 |
| T17.03 | Terminal sessions drive task status through hooks | done | T17.01, T14.06, T15.06 | 2026-11-25 |
| T17.04 | Switch a session between chat and terminal | in-review | T17.02, T17.03, T16.02 | 2026-11-25 |
| T17.06 | The terminal app tests for links and copy survive a repaint under load (CR17.02-05) | in-review | T17.02 | 2026-12-06 |
| T17.07 | After Stop and switch the chat shows no "Stopped by you"; a cancelled request leaves its C-PERM-14 receipt (BUG-117) | in-review | T17.04 | 2026-12-06 |

## E18 · Retire the v1 hand-off paths
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T18.01 | Background runs become app sessions | in-review | T16.04 | 2026-12-05 |
| T18.02 | General-task conversations move to chat sessions | in-review | T16.12 | 2026-12-05 |
| T18.03 | Retire the Claude desktop hand-off | in-review | T16.04, T17.04 | 2026-12-06 |
| T18.04 | Retire the external terminal | in-review | T17.04 | 2026-12-06 |
| T18.05 | Settings and project Context wording for v2 | in-review | T18.03, T18.04 | 2026-12-06 |
| T18.06 | The drawer's Session details read the task's app session (BUG-085, BUG-097) | in-review | T18.01 | 2026-12-06 |

## E19 · v2 release
| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| T19.01 | Windows installer and the move from v1, with Juan | todo | T14.04, T14.05, T14.06, T14.07, T15.08, T15.13, T16.06, T16.13, T16.14, T16.17, T16.22, T16.24, T16.25, T16.26, T18.01, T18.02, T18.03, T18.04, T18.05, T18.06, T19.05, T20.03, T20.04, T20.05, T20.06, T20.07, T20.08, T20.09, T20.10, T20.11 | 2026-11-25 |
| T19.02 | macOS .dmg built and checked on Juan's Mac | todo | T14.08, T19.01 | 2026-11-19 |
| T19.03 | Real Claude acceptance with Juan | todo | T19.01 | 2026-11-18 |
| T19.04 | v2 cleanup, notices and README | todo | T19.02, T19.03 | 2026-11-25 |
| T19.05 | The e2e tests that fail only under load pass on a busy machine (BUG-092 and the recurring list) | in-review | none | 2026-12-06 |
