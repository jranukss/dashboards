# v2 status

2026-12-13 (late) · 224 tickets in 13 epics, **66 batches** for the work left (`batches.md`) · todo 135 · in-progress 3 · in-code-review 0 · in-qa 0 · in-review 0 · blocked 1 · done 85 (counts from the ticket files) · open bugs not triaged: 0

Rebuilt 2026-12-13 late (tech lead) from the ticket files on `v2` (tip 22198c14), after Juan approved the simplified pipeline (`plan/README.md` "Simplified pipeline"). **Scope is unchanged** (Juan): the v2 release waits for all of E21, E22 to E26 and the Orca look.
- **Batches:** small tickets grouped, one engineer run per batch, one commit per sub-ticket; every acceptance criterion kept. 66 batches: 53 go review → QA → merge (UI or board drag), 10 go review → merge (no QA), 3 are with Juan.
- **Agents do not edit plan files.** The main thread records status in the ticket files from the agents' replies; the tech lead rebuilds this file and `batches.md` from them.
- Merged since the last rebuild: T21.02 (8d3fe8f4), T21.03. Started: T21.04, T21.05, T22.01.
- New: **T19.07** (e2e flake hunt), **T19.08** (verify runs every step; vitest Module.load trace; spawn.ts CRLF), **T19.09** (unit tests under load, BUG-135). BUG-135 to BUG-138 triaged (BUG-137 won't fix).

Pipeline and rules: `README.md` and `plan/README.md` (simplified pipeline). Ticket worktrees branch from `v2`. Up to three agents at a time.

History: rebuilt 2026-11-18, 11-19, 11-20, 11-21, 11-22, 11-23, 11-24, 11-25 (twice), 12-06 (twice), 12-07, 12-13 (E21), 12-13 (chat parity) and 12-13 late (batches). Details in `decisions.md`.

**Owed (agents, no Juan needed):** one full `npm run verify` on the v2 tip after B19.02 lands (it then reports every step); the rest of `traceability.md`'s older v2 changes into `REQUIREMENTS.md` (tech lead).

## Next up, by batch (three lanes)
**In progress now:** B21.01 (T21.04), B21.02 (T21.05), B22.01 (T22.01 spike). Three agents are busy.

**Ready next (every dependency done), in this order:**
1. **B21.03** (T21.12, usage limits; review only).
2. **B19.02** (verify runs every step, vitest trace, spawn.ts LF; review only): small, and it makes every later verify honest. Do it early.
3. **B23.01** (e2e selectors by role and name; review only, tests only).
4. **B19.01** (flake hunt and unit tests under load; review only).

**Then, as dependencies land:**

| Lane | Chain |
| --- | --- |
| 1 · E21 | B21.03 → B21.04 (after B23.07 project pages and B23.08 Settings) → B21.05 (after B23.06 board) → B21.06 with Juan |
| 2 · chat foundation (critical path) | B22.01 → B22.02 → B22.03 → B22.04 → B22.05 (needs B21.03) → B22.06 → B22.07 → B22.08 and B22.09 → **B22.10 swap** |
| 3 · look and tests | B19.02, B23.01, B19.01 → after B22.03: B23.02 → B23.03 → B23.04 → B23.05, B23.06, B23.07; B23.08 (Settings, after B22.04); B23.09 after B22.10 |
| after B22.10 | E24 to E26 batches three at a time (`batches.md`), B23.10 sweep, then **B26.12** and **B21.06** with Juan |

Then with Juan, in order: B21.06 (T21.10, real accounts, Windows) and B26.12 (T26.27, parity side by side with Orca) → **T19.01** → **T19.02** → **B21.07** (T21.09) and **T19.03** → **T19.04**; **T20.17** after T19.02. Not scheduled: **T20.18** (TQ-025 = B).

## In progress (senior-engineer)
- B21.01: T21.04 (branch ticket/T21.04)
- B22.01: T22.01 (branch ticket/T22.01)

## In code review (code-reviewer)
- B21.02: T21.05 (branch ticket/T21.05, commit 9379645f)

## In QA (qa-engineer)
- (none)

## Waiting for Juan

In review:
- (none)

Questions
- None open for E21 or chat parity. **TQ-025** (non-blocking): schedule T20.18? Recommendation B.
- Copy: TR-048 (accounts) and TR-051 (parity strings, CP-30 placement) not yet relayed to the product owner; tickets proceed with placeholders and Orca's English.

Assumed answers on record (no action unless Juan wants to change them): Q-074 A, Q-075 A, Q-057 A; DQ-014 B, DQ-016 to DQ-019 A, DQ-020 A and DQ-021 A. Requests still marked not sent in `requests.md`: CR-V2-09, CR-V2-10, TR-042, TR-043, TR-045, TR-046, TR-048, TR-051; the designer's CR-V2-11 to CR-V2-13.

## Blocked
- **T20.15** The sidebar stays in view (BUG-127): absorbed by T23.06 (batch B23.04); closes when it merges.

## Bugs
- Open, not triaged (v2): **0**.
- Triaged 2026-12-13: BUG-135 → T19.09; BUG-136 and BUG-138 → T19.07; BUG-137 won't fix (zero-delay key bursts only). The other flakes seen in E21 runs (tray-attention T20.09, helper-line T20.07, stop.spec T20.03, drag.spec T16.28 line 1054, hooks-ui T12.05) → T19.07.

## Batches (from `batches.md`)
See `batches.md` for the full table (sub-tickets, dependencies, pipeline, units, status).

## E14 · Electron foundation
| Ticket | Title | Status | Batch | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| T14.01 | Spike: versions, native modules and the detached helper on Windows | done | - | T13.05 | 2026-11-19 |
| T14.02 | The app opens in an Electron window, served by the v1 server in a helper process | done | - | T14.01 | 2026-11-19 |
| T14.03 | Playwright runs the Electron app on fixture data | done | - | T14.02 | 2026-12-07 |
| T14.04 | Data in the app's folder, with a one-time copy of v1's store | done | - | T14.02 | 2026-11-20 |
| T14.05 | Native folder dialog, opener and notification click | done | - | T14.03 | 2026-12-06 |
| T14.06 | Claude hooks run through the app's executable | done | - | T14.03 | 2026-11-23 |
| T14.07 | Windows package builds and the unpacked app starts | done | - | T14.03 | 2026-11-23 |
| T14.08 | Host code ready for macOS (PATH, process groups, menu, folders) | done | - | T14.02 | 2026-11-19 |

## E20 · Background helper
| Ticket | Title | Status | Batch | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| T20.01 | The helper runs detached, is adopted on app start and survives quitting | done | - | T14.03 | 2026-11-21 |
| T20.02 | Helper crash recovery and orphan cleanup | done | - | T20.01, T15.02 | 2026-11-24 |
| T20.03 | Stop the helper, version changes and installers | done | - | T20.01, T14.07, T20.02 | 2026-11-24 |
| T20.04 | Sessions keep running after quit and reconnect on reopen | done | - | T20.02, T15.07, T17.01 | 2026-12-06 |
| T20.05 | Whole-window helper pages: couldn't start, keeps stopping, can't tell | done | - | T20.02, T16.11 | 2026-12-06 |
| T20.06 | Quit and stop Claude | done | - | T20.03, T20.02 | 2026-12-06 |
| T20.07 | The sidebar's helper line | done | - | T20.02, T15.07 | 2026-12-06 |
| T20.08 | A tray icon while the app runs, and Orca's close behaviour per platform | done | - | T20.06, T20.02, T14.08, T14.07 | 2026-12-06 |
| T20.09 | The tray shows when Claude needs Juan (attention icon, tooltip, Dock badge) | done | - | T20.08, T15.06, T16.14 | 2026-12-06 |
| T20.10 | macOS notifications while the app runs with no window | done | - | T20.09, T14.05, T18.05 | 2026-12-06 |
| T20.11 | A session stopped by the app shows one stopped row, never "Stopped by you" (BUG-108) | done | - | T20.03 | 2026-12-06 |
| T20.12 | crash.spec waits for the new helper's origin before navigating (BUG-109) | done | - | T20.02 | 2026-11-25 |
| T20.13 | crash.spec under load: the restart loop waits on the supervisor, and the launch helper's quit cannot hang (BUG-114, BUG-115) | done | - | T20.12 | 2026-12-06 |
| T20.14 | crash.spec kills a restarted helper only after the app adopted it, and a helper that fails to start leaves a line in host.log (BUG-122) | done | - | T20.13 | 2026-12-07 |
| T20.15 | The sidebar stays in view, so Settings and the helper and CLI lines are always visible on tall pages (BUG-127) | blocked (absorbed by T23.06) | - | none | 2026-12-06 |
| T20.16 | The helper's startup pages cannot be navigated away to another page (BUG-129) | done | - | none | 2026-12-07 |
| T20.17 | A clicked macOS notification always lands somewhere real - the task when there is no app session, and the session once the helper is back (BUG-131, BUG-132) | todo | - | T19.02, T20.10 | 2026-12-06 |
| T20.18 | Find where the app's 20 s exit goes on a busy machine, and remove any of it that is ours | todo | - | none | 2026-12-07 |

## E15 · Claude sessions in the background helper
| Ticket | Title | Status | Batch | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| T15.01 | Claude sessions as store records (schema v5) | done | - | T14.02 | 2026-11-19 |
| T15.02 | Our own Claude process spawner, environment and version check | done | - | T14.01 | 2026-11-19 |
| T15.03 | A scripted fake SDK for tests and fixtures | done | - | T14.01 | 2026-11-19 |
| T15.04 | Chat session manager: start, resume, stream, interrupt, close | done | - | T15.01, T15.02, T15.03 | 2026-11-20 |
| T15.05 | Permission and question prompts held until Juan answers | done | - | T15.04 | 2026-11-20 |
| T15.06 | An app session drives its task's status, toasts and notifications | done | - | T15.05 | 2026-11-21 |
| T15.07 | Sessions API, chat events and history | done | - | T15.10 | 2026-11-23 |
| T15.08 | Archiving or deleting stops the Claude sessions it owns | done | - | T15.07 | 2026-11-23 |
| T15.09 | What Juan approves is complete and clean (prompt summaries, sanitising, every question answered) | done | - | T15.05 | 2026-11-21 |
| T15.10 | The queue pauses after Stop, an error or a crash, and Juan's next turn lifts it (Paused messages in the manager) | done | - | T15.06, T20.01 | 2026-11-23 |
| T15.11 | The edit hold on a queued message (the queue waits at it; lapses 2 minutes after the page closes) | done | - | T15.07 | 2026-11-23 |
| T15.12 | An answer of only invisible characters is refused, and a long tool name cannot stretch the summary | done | - | T15.09 | 2026-11-23 |
| T15.13 | An archived project's sessions refuse send, stop, settings changes, answers and the terminal on the server (BUG-093) | done | - | T15.07, T16.13 | 2026-12-06 |

## E16 · Chat view
| Ticket | Title | Status | Batch | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| T16.01 | v2 tokens, icons and the session atoms (Choice, SessionBadge, Prose, CodeBlock) | done | - | none | 2026-11-19 |
| T16.02 | The session page: history, streaming, send, queue, stop | done | - | T16.07, T16.09, T15.07 | 2026-11-23 |
| T16.03 | Docked permission, question and plan cards, and Respond opens them | done | - | T16.02, T16.08, T15.09, T15.12, T20.02 | 2026-11-24 |
| T16.04 | Start in Claude opens an in-app session | done | - | T16.02, T16.18 | 2026-11-25 |
| T16.05 | The project's Claude sessions tab and New session | done | - | T16.02, T16.18 | 2026-11-24 |
| T16.06 | Permission-mode and model pills in the composer | done | - | T16.02 | 2026-11-24 |
| T16.07 | Port ActivityGroup, SessionNote, SessionRow and the ChatMessage plain variant | done | - | T16.01 | 2026-11-19 |
| T16.08 | Port PermissionCard (with the plan card) and QuestionCard | done | - | T16.01 | 2026-11-19 |
| T16.09 | Port Composer, SessionHeader and SessionLog | done | - | T16.01, T16.10 | 2026-11-20 |
| T16.10 | Menu: radio items, second lines, open upwards, and the v2 focus pattern (re-check the Move menu) | done | - | none | 2026-11-19 |
| T16.11 | Port TerminalPane, StartupNotice and the AttentionPanel request tags | done | - | T16.01 | 2026-11-19 |
| T16.12 | General conversations page and New conversation | done | - | T16.05, T16.18 | 2026-11-25 |
| T16.13 | Rename a session and delete project or general sessions with Undo | done | - | T16.05, T16.18 | 2026-11-25 |
| T16.14 | Sessions on Home: Waiting rows with tags, owner lines and counts | done | - | T16.03, T16.05, T16.11, T16.18 | 2026-11-25 |
| T16.15 | Port the Composer's paused rows (Paused tag, Send, Edit, Remove, Resume, Remove all, edit in place on paused and queued rows) | done | - | T16.09 | 2026-12-06 |
| T16.16 | Paused messages on the session page (Send, Remove, Resume, Remove all; Juan's next turn sends them) | done | - | T16.02, T16.15, T15.07 | 2026-12-06 |
| T16.17 | Edit a paused or queued message in place (the queue waits while a queued message is edited) | done | - | T16.16, T15.11 | 2026-12-06 |
| T16.18 | Session records in the client cache (lists, Home and the session page read live records) | done | - | T16.02 | 2026-11-23 |
| T16.19 | Reload mid-turn shows each item once (transcript and stream do not overlap) | done | - | T16.02 | 2026-11-23 |
| T16.20 | The board stays still when only a session changes (BUG-101) | done | - | T16.18 | 2026-11-24 |
| T16.21 | A turn that ends before the session page loads shows once (BUG-104) | done | - | T16.05 | 2026-11-25 |
| T16.22 | Docked cards keep their heading and buttons in view, and the log keeps a floor above the dock (TR-044, BUG-111) | done | - | T16.03 | 2026-12-06 |
| T16.23 | Project sessions and general conversations raise the "needs an answer" toast and notification | done | - | T16.03, T16.14 | 2026-11-25 |
| T16.24 | An Other answer with no visible text keeps Send answers disabled (BUG-110, BUG-091) | done | - | T16.03, T15.12 | 2026-12-06 |
| T16.25 | Dropping a card with Space does not open its Move menu (BUG-086) | done | - | none | 2026-12-06 |
| T16.26 | The session page has no sideways scrollbar at 360 px (BUG-103) | done | - | none | 2026-12-06 |
| T16.27 | v2 polish - full-width confirm buttons at 360 px, "Waiting for you" on a migrated waiting conversation, no desktop states in the gallery, not-allowed cursor on a disabled Choice (BUG-116, BUG-123, BUG-124, BUG-130) | done | - | none | 2026-12-07 |
| T16.28 | A keyboard drag moves the first card down past a long, truncated neighbour (BUG-128) | done | - | none | 2026-12-07 |

## E17 · Terminal view
| Ticket | Title | Status | Batch | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| T17.01 | PTY manager in the helper and the terminal WebSocket | done | - | T15.02, T15.04, T14.07 | 2026-11-25 |
| T17.02 | The terminal pane (xterm.js in our design) | done | - | T17.01, T17.05, T16.11, T16.02 | 2026-11-25 |
| T17.03 | Terminal sessions drive task status through hooks | done | - | T17.01, T14.06, T15.06 | 2026-11-25 |
| T17.04 | Switch a session between chat and terminal | done | - | T17.02, T17.03, T16.02 | 2026-12-06 |
| T17.05 | Programs started by the app do not inherit ELECTRON_RUN_AS_NODE, and the terminal input cap counts bytes | done | - | T17.01 | 2026-11-25 |
| T17.06 | The terminal app tests for links and copy survive a repaint under load (CR17.02-05) | done | - | T17.02 | 2026-12-06 |
| T17.07 | After Stop and switch the chat shows no "Stopped by you", and a cancelled request leaves its C-PERM-14 receipt (BUG-117) | done | - | T17.04 | 2026-12-06 |
| T17.08 | Closing a terminal leaves no conhost.exe behind on Windows (BUG-118) | done | - | none | 2026-12-07 |
| T17.09 | Two switches in a row on one session run one after the other, so "back to chat" right after a forced switch works (BUG-133) | done | - | T17.08 | 2026-12-07 |

## E18 · Retire the v1 hand-off paths
| Ticket | Title | Status | Batch | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| T18.01 | Background runs become app sessions | done | - | T16.04 | 2026-12-06 |
| T18.02 | General-task conversations move to chat sessions | done | - | T16.12 | 2026-12-06 |
| T18.03 | Retire the Claude desktop hand-off | done | - | T16.04, T17.04 | 2026-12-06 |
| T18.04 | Retire the external terminal | done | - | T17.04 | 2026-12-06 |
| T18.05 | Settings and project Context wording for v2 | done | - | T18.03, T18.04 | 2026-12-06 |
| T18.06 | The drawer's Session details read the task's app session (BUG-085, BUG-097) | done | - | T18.01 | 2026-12-06 |
| T18.07 | A general task gets one conversation even when two tabs send at once, and a stale "Talk to Claude" page leads to the existing one (BUG-119, BUG-120) | done | - | none | 2026-12-07 |

## E19 · v2 release (waits for E21 and E22 to E26, Q-087 A)
| Ticket | Title | Status | Batch | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| T19.01 | Windows installer and the move from v1, with Juan | todo | - | T14.04, T14.05, T14.06, T14.07, T15.08, T15.13, T16.06, T16.13, T16.14, T16.17, T16.22, T16.24, T16.25, T16.26, T18.01, T18.02, T18.03, T18.04, T18.05, T18.06, T19.05, T20.03, T20.04, T20.05, T20.06, T20.07, T20.08, T20.09, T20.10, T20.11, T21.10, T23.19, T26.27 | 2026-12-13 |
| T19.02 | macOS .dmg built and checked on Juan's Mac | todo | - | T14.08, T19.01 | 2026-11-19 |
| T19.03 | Real Claude acceptance with Juan | todo | - | T19.01 | 2026-12-13 |
| T19.04 | v2 cleanup, notices and README | todo | - | T19.02, T19.03, T21.09 | 2026-12-13 |
| T19.05 | The e2e tests that fail only under load pass on a busy machine (BUG-092 and the recurring list) | done | - | none | 2026-12-06 |
| T19.06 | The terminal link and copy tests and crash.spec "dies 4 times" pass on a busy machine (BUG-125, the T17.02 clipboard flake, BUG-114; test-only) | done | - | T20.14 | 2026-12-07 |
| T19.07 | e2e flake hunt: tray-attention, session-page T16.21, helper-line, stop.spec, drag.spec T16.28, hooks-ui, sessions-status | todo | B19.01 | none | 2026-12-13 |
| T19.08 | `npm run verify` runs every step even when one fails; the vitest Module.load stack trace; spawn.ts line endings | todo | B19.02 | none | 2026-12-13 |
| T19.09 | Unit tests that fail only under load pass on a busy machine (BUG-135) | todo | B19.01 | none | 2026-12-13 |

## E21 · Claude accounts per project, with usage limits
| Ticket | Title | Status | Batch | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| T21.01 | Accounts, project and session account fields (schema v6), account homes and the resolver | done | - | none | 2026-12-13 |
| T21.02 | Each account home shares Juan's settings, memory and history (Orca's provisioning) | done | - | T21.01 | 2026-12-13 |
| T21.03 | Chat, terminal and lean calls launch on the session's account | done | - | T21.01 | 2026-12-13 |
| T21.04 | Hooks in every home; hook events and transcripts map back to session, project and account | in-code-review | B21.01 | T21.02, T21.03 | 2026-12-13 |
| T21.05 | Sign in an account with the real Claude login, and know when it is signed out (helper side) | in-code-review | B21.02 | T21.01 | 2026-12-13 |
| T21.06 | Settings → Accounts: list, add, rename, remove, global default | todo | B21.04 | T21.03, T21.05, T22.04, T23.13 | 2026-12-13 |
| T21.07 | The project's Claude account on its Context page | todo | B21.04 | T21.06, T23.12 | 2026-12-13 |
| T21.08 | Account shown on the board, cards, session header, session lists and the new-session page | todo | B21.05 | T21.07, T23.10, T23.12 | 2026-12-13 |
| T21.09 | macOS, each account's Keychain login (read for usage, cleared on removal) | todo | B21.07 | T21.05, T21.06, T21.12, T21.13, T19.02 | 2026-12-13 |
| T21.10 | Real-account acceptance on Windows with Juan, before the v2 release tickets | todo | B21.06 | T21.04, T21.08, T21.13 | 2026-12-13 |
| T21.12 | The helper reads each account's usage limits the Orca way (OAuth usage endpoint), plus live chat reports | todo | B21.03 | T21.03 | 2026-12-13 |
| T21.13 | Usage limits on Settings → Accounts and next to every account label | todo | B21.05 | T21.12, T21.08 | 2026-12-13 |

## E22 · Orca's chat in the app (foundation and the swap)
| Ticket | Title | Status | Batch | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| T22.01 | Spike: cut Orca's chat out of its app (import walk, stubs, node:sqlite in the helper, SDK pin, a fake conversation on Orca's surface) | in-progress | B22.01 | none | 2026-12-13 |
| T22.02 | The vendored Orca tree, its build settings, the new dependencies and THIRD_PARTY_NOTICES.md | todo | B22.02 | T22.01 | 2026-12-13 |
| T22.03 | Orca's words: `t()` returns English with Command Center's substitutions and our settled strings | todo | B22.02 | T22.02 | 2026-12-13 |
| T22.04 | Orca's UI kit (shadcn on Radix, lucide) and its tokens, scoped to Orca's components | todo | B22.03 | T22.02, T22.03 | 2026-12-13 |
| T22.05 | Orca's zustand store, cut to the chat, with chat settings kept by the helper (schema v7) | todo | B22.04 | T22.02, T22.03, T21.01 | 2026-12-13 |
| T22.06 | The `window.api` bridge: one RPC endpoint, one multiplexed stream, and Electron-only calls through preload groups | todo | B22.04 | T22.02 | 2026-12-13 |
| T22.07 | The helper passes every SDK message to the adapter, and the fake SDK gets one-file scenarios for parity | todo | B22.05 | T22.01, T21.12 | 2026-12-13 |
| T22.08 | Orca's journal translation in the helper, served live on `agentSession.subscribe` | todo | B22.05 | T22.06, T22.07 | 2026-12-13 |
| T22.09 | The chat journal is kept in `chat-journal.sqlite`, and older conversations are imported from Claude's transcript | todo | B22.06 | T22.08 | 2026-12-13 |
| T22.10 | The adapter serves send, stop, status and the feature seams (`withQuery`, `onTurn`, `relaunch`) | todo | B22.06 | T22.08 | 2026-12-13 |
| T22.11 | The adapter serves the queue, permission and question answers, and session options | todo | B22.07 | T22.10 | 2026-12-13 |
| T22.12 | Orca's chat surface on the session page, behind a flag, under our header and rules | todo | B22.07 | T22.04, T22.05, T22.09, T22.11 | 2026-12-13 |
| T22.13 | Orca's composer with the Tiptap editor: type, send, queue, drafts and disabled reasons | todo | B22.08 | T22.12 | 2026-12-13 |
| T22.14 | The permission card, Orca's way | todo | B22.09 | T22.12 | 2026-12-13 |
| T22.15 | The question card, Orca's way | todo | B22.09 | T22.12 | 2026-12-13 |
| T22.16 | The plan card: approve, "Send and keep planning", or tell Claude what to change | todo | B22.09 | T22.14 | 2026-12-13 |
| T22.17 | Orca's chat becomes the session page; the old chat view is removed | todo | B22.10 | T22.13, T22.14, T22.15, T22.16 | 2026-12-13 |

## E23 · Orca's look across the app
| Ticket | Title | Status | Batch | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| T23.01 | e2e specs find elements by role and name, not `cc-` classes (board, drawer, Home, dialogs, command bar) | todo | B23.01 | none | 2026-12-13 |
| T23.02 | e2e specs find elements by role and name (Settings, project pages, Weekly sync, General, helper, DS gallery specs) | todo | B23.01 | none | 2026-12-13 |
| T23.03 | The app's tokens, type and motion become Orca's, with our two deltas | todo | B23.02 | T22.04 | 2026-12-13 |
| T23.04 | Atoms on Orca's kit and lucide (Button, IconButton, inputs, Select, Choice, Swatch, Badge, Kbd, Skeleton) | todo | B23.02 | T23.03 | 2026-12-13 |
| T23.05 | Menus (incl. the Move menu), Combobox, Tabs, Segmented, Dialog and the toast queue on Orca's kit and sonner | todo | B23.03 | T23.04 | 2026-12-13 |
| T23.06 | The app frame, the full-height sidebar with its pinned footer (absorbs T20.15), the narrow Sheet and the command bar | todo | B23.04 | T23.05 | 2026-12-13 |
| T23.07 | Orca's own title bar: 36 px bar, window options per platform, overlay colours and height kept in step | todo | B23.04 | T23.06 | 2026-12-13 |
| T23.08 | The 36 px bar in every height: shell, sheets, dialogs, docked chat cards re-measured | todo | B23.04 | T23.07 | 2026-12-13 |
| T23.09 | Home in Orca's look | todo | B23.05 | T23.06 | 2026-12-13 |
| T23.10 | The board, lanes and cards in Orca's look, on our dnd-kit drag (highest regression risk) | todo | B23.06 | T23.06 | 2026-12-13 |
| T23.11 | The task drawer (Sheet) and task dialogs in Orca's look | todo | B23.07 | T23.06 | 2026-12-13 |
| T23.12 | Project header, tabs, Context, archived project and the Claude sessions tab in Orca's look | todo | B23.07 | T23.06 | 2026-12-13 |
| T23.13 | Settings in Orca's layout: section list and one pane, search, deep links (DQ-022 A) | todo | B23.08 | T23.05 | 2026-12-13 |
| T23.14 | Settings → Appearance: theme, zoom, reduce visual effects, and the Chat UI group | todo | B23.08 | T23.13, T22.05 | 2026-12-13 |
| T23.15 | Settings → Machine and Claude rows in Orca's row look | todo | B23.08 | T23.13 | 2026-12-13 |
| T23.16 | Weekly sync, Due dates, General tasks and Conversations in Orca's look | todo | B23.05 | T23.06 | 2026-12-13 |
| T23.17 | Session header, new-session page, session lists and the terminal pane frame in Orca's look | todo | B23.09 | T23.06, T22.17 | 2026-12-13 |
| T23.18 | Startup and helper pages: Orca's variables inlined and the title-bar drag strip | todo | B23.09 | T23.03, T23.07 | 2026-12-13 |
| T23.19 | Sweep: delete unused `src/ds`, settle the gallery, contrast audit at 360 and 320 px | todo | B23.10 | T23.07, T23.08, T23.09, T23.10, T23.11, T23.12, T23.14, T23.15, T23.16, T23.17, T23.18 | 2026-12-13 |

## E24 · Chat parity: the transcript
| Ticket | Title | Status | Batch | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| T24.01 | Replies: math, headings one level below the page, and paced streaming | todo | B24.01 | T22.17 | 2026-12-13 |
| T24.02 | Code blocks: Shiki highlighting, language label, Copy code, Wrap lines | todo | B24.01 | T22.17 | 2026-12-13 |
| T24.03 | HTML code blocks: an inert Preview and View code | todo | B24.01 | T24.02 | 2026-12-13 |
| T24.04 | Juan's long messages fold; row actions: time, Copy message, Scroll to top | todo | B24.02 | T22.17 | 2026-12-13 |
| T24.05 | Thinking as a closed "Thought for ‹n› s" row | todo | B24.02 | T22.17 | 2026-12-13 |
| T24.06 | The turn status line: Working for, Worked for, Interrupted, Failed, Compacting, Rate limited | todo | B24.02 | T22.17 | 2026-12-13 |
| T24.07 | Tool lines: icon, verb and target, exit code and time, Show full output, open the file | todo | B24.03 | T22.17 | 2026-12-13 |
| T24.08 | Tool runs grouped, with call, failed and interrupted counts | todo | B24.03 | T24.07 | 2026-12-13 |
| T24.09 | Diff cards for each edit, with Copy diff and truncation marks | todo | B24.04 | T24.07 | 2026-12-13 |
| T24.10 | Turn diff roll-up: "‹n› changed files" after a turn | todo | B24.04 | T24.09 | 2026-12-13 |
| T24.11 | Hide a card kind everywhere, with a toast that says where to turn it back on | todo | B24.04 | T24.10, T22.05, T23.13 | 2026-12-13 |
| T24.12 | Claude's to-do list docked above the box ("To-dos") | todo | B24.05 | T22.17 | 2026-12-13 |
| T24.13 | Background commands in the helper: state, output and Stop | todo | B24.06 | T22.17 | 2026-12-13 |
| T24.14 | Background commands in the chat: status, output, Stop one or all | todo | B24.06 | T24.13 | 2026-12-13 |
| T24.15 | Subagents in the helper: messages, roster, Stop | todo | B24.07 | T22.17 | 2026-12-13 |
| T24.16 | Subagents strip and sheet | todo | B24.07 | T24.15 | 2026-12-13 |
| T24.17 | Compaction rows and `/clear`: "Context compacted", "Context cleared", the task follows | todo | B24.05 | T22.17 | 2026-12-13 |
| T24.18 | Notice rows with Copy error, Details, Dismiss; the Auto-mode denial row | todo | B24.08 | T22.17 | 2026-12-13 |
| T24.19 | Delivery state on every message: not confirmed, not sent, Edit, Dismiss | todo | B24.08 | T22.17 | 2026-12-13 |
| T24.20 | File links and file cards that open the file; "File not found | todo | B24.09 | T24.07 | 2026-12-13 |
| T24.21 | Web link preview on hover or focus | todo | B24.09 | T22.17 | 2026-12-13 |
| T24.22 | Images in replies: local tiles, remote behind Orca's gate | todo | B26.04 | T26.08 | 2026-12-13 |
| T24.23 | Inline visuals in the helper: directive, file checks | todo | B24.10 | T22.17 | 2026-12-13 |
| T24.24 | Inline visuals drawn in a sandboxed frame, source a click away | todo | B24.10 | T24.23, T24.03 | 2026-12-13 |
| T24.25 | Reply to a message: "Replying to …" strip, quote chip, "Replied to … | todo | B24.11 | T22.13 | 2026-12-13 |
| T24.26 | Fork in the helper: a new project session or general conversation up to a turn | todo | B24.11 | T22.17 | 2026-12-13 |
| T24.27 | Fork from this response, `/fork`, "Fork ·" in lists, "Forked from" row | todo | B24.12 | T24.26, T25.05 | 2026-12-13 |
| T24.28 | Git checkpoints: a snapshot per chat turn as hidden refs | todo | B24.13 | T22.10, T22.09 | 2026-12-13 |
| T24.29 | Git checkpoints: restore with preflight, the busy fences, clean-up | todo | B24.13 | T24.28 | 2026-12-13 |
| T24.30 | Rewind to here (chat): drop a message and all after it, message back in the box | todo | B24.14 | T22.17, T22.13 | 2026-12-13 |
| T24.31 | Also rewind workspace files" in the Rewind dialog | todo | B24.14 | T24.29, T24.30 | 2026-12-13 |

## E25 · Chat parity: message box, requests and queue
| Ticket | Title | Status | Batch | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| T25.01 | Code blocks in the box: pick the language and the fence is rewritten | todo | B25.01 | T22.13 | 2026-12-13 |
| T25.02 | The round primary button with key hints, composer notices, and the draft-not-saved mark | todo | B25.01 | T22.13 | 2026-12-13 |
| T25.03 | `@` file mentions: picker and "File: ‹name›" pills | todo | B25.02 | T22.13 | 2026-12-13 |
| T25.04 | The `/` command catalog in the helper: Claude's commands and the folder's `.claude/commands` | todo | B25.02 | T22.17 | 2026-12-13 |
| T25.05 | The `/` commands menu and commands that act on the chat | todo | B25.02 | T25.04, T25.03 | 2026-12-13 |
| T25.06 | Skills in the `/` menu and "Skill: ‹name›" pills | todo | B25.03 | T25.05 | 2026-12-13 |
| T25.07 | Attachments in the helper: intake, JPEG conversion, limits, sending images | todo | B25.04 | T22.17 | 2026-12-13 |
| T25.08 | Attach files: +, drop, paste image, numbered chips, conversion ring; files on a question answer | todo | B25.04 | T25.07, T22.15 | 2026-12-13 |
| T25.09 | Large paste becomes a "Pasted text" pill; 256 KB per message | todo | B26.05 | T22.13, T26.10 | 2026-12-13 |
| T25.10 | Prompt suggestion as ghost text; Tab accepts | todo | B25.05 | T22.13 | 2026-12-13 |
| T25.11 | Permission picker with descriptions and Full access; mode-next-message row; Plan chip | todo | B25.05 | T22.17 | 2026-12-13 |
| T25.12 | Model combobox with search, effort, Fast mode, Thinking | todo | B25.05 | T22.17, T21.03 | 2026-12-13 |
| T25.13 | Context ring: tokens used of the window, with a card on hover | todo | B25.03 | T22.17 | 2026-12-13 |
| T25.14 | Goal mode in the helper: `/goal`, journaling, pause, resume, clear | todo | B25.06 | T22.17 | 2026-12-13 |
| T25.15 | Goal banner and chip: Pursuing goal, Pause, Resume, Clear | todo | B25.06 | T25.14, T25.05 | 2026-12-13 |
| T25.16 | Side chat (`/btw`) in the helper: a fork beside the chat | todo | B25.07 | T24.26 | 2026-12-13 |
| T25.17 | Side chat (`/btw ‹question›`) beside the chat | todo | B25.07 | T25.16, T25.05 | 2026-12-13 |
| T25.18 | Dictation, local engine: `transcribe-cpp`, model catalog, download and cache (Electron main) | todo | B25.08 | T22.06 | 2026-12-13 |
| T25.19 | Dictation, cloud source: OpenAI-compatible client and its key store | todo | B25.08 | T25.18 | 2026-12-13 |
| T25.20 | Settings → Voice: dictation mode and shortcut, microphone and test, speech model, the OpenAI-compatible service | todo | B25.09 | T23.13, T25.18, T25.19 | 2026-12-13 |
| T25.21 | The mic button: tap or hold, the listening pill, the shortcut, text at the caret | todo | B25.09 | T25.20, T22.13 | 2026-12-13 |
| T25.22 | Trust this folder?" when Claude Code asks | todo | B25.10 | T22.14 | 2026-12-13 |
| T25.23 | Sign-in requested by a tool: open in the system browser, Decline, finished | todo | B25.10 | T22.14 | 2026-12-13 |
| T25.24 | Steer: send a message now while Claude keeps working | todo | B25.11 | T22.17, T25.02 | 2026-12-13 |
| T25.25 | Interrupt & send: stop the turn and send this message now | todo | B25.11 | T25.24 | 2026-12-13 |
| T25.26 | Reorder queued messages by drag or Up and Down keys | todo | B25.11 | T25.25 | 2026-12-13 |

## E26 · Chat parity: viewport, media, usage, MCP, session; acceptance
| Ticket | Title | Status | Batch | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| T26.01 | Find in chat, helper side: search the whole transcript, also unloaded history | todo | B26.01 | T22.17 | 2026-12-13 |
| T26.02 | Find in chat: Ctrl+F bar, matches, Previous and Next, folded rows open | todo | B26.01 | T26.01 | 2026-12-13 |
| T26.03 | Very long chats stay fast: rows drawn near the viewport | todo | B26.01 | T26.02 | 2026-12-13 |
| T26.04 | A "New" marker at the first unseen row | todo | B26.02 | T22.17 | 2026-12-13 |
| T26.05 | Rail of Juan's messages beside the transcript | todo | B26.02 | T22.17 | 2026-12-13 |
| T26.06 | Select text, "Add to chat" quotes it into the box | todo | B26.02 | T22.13 | 2026-12-13 |
| T26.07 | Right-click menu on the transcript (copy, reply, fork, rewind, open) | todo | B26.03 | T24.25, T24.27, T24.31, T24.20, T26.24 | 2026-12-13 |
| T26.08 | Image thumbnails and the gallery viewer | todo | B26.04 | T22.17 | 2026-12-13 |
| T26.09 | Image menu: Copy image, Download | todo | B26.04 | T26.08 | 2026-12-13 |
| T26.10 | Text and file attachment preview: Copy contents, Save file, Open in editor | todo | B26.05 | T22.17 | 2026-12-13 |
| T26.11 | Notes on an image: box or pin a spot, numbered notes sent with the message | todo | B26.06 | T26.08, T25.08 | 2026-12-13 |
| T26.12 | Notes on a video frame (capture frame) | todo | B26.06 | T26.11 | 2026-12-13 |
| T26.13 | Usage-limit card docked above the box | todo | B26.07 | T22.17, T21.12 | 2026-12-13 |
| T26.14 | Auto-continue at the reset, on by default, cancellable | todo | B26.07 | T26.13, T23.13 | 2026-12-13 |
| T26.15 | Switch account in the helper: copy the conversation, rebind the session | todo | B26.08 | T26.13, T21.03, T21.05 | 2026-12-13 |
| T26.16 | Switch account on the usage-limit card; "Moved to ‹account›" divider | todo | B26.08 | T26.15, T21.06 | 2026-12-13 |
| T26.17 | `/usage`: the account usage dialog for this chat's account | todo | B26.08 | T21.12, T25.05 | 2026-12-13 |
| T26.18 | Continue after an interruption | todo | B26.07 | T22.17 | 2026-12-13 |
| T26.19 | MCP servers in the helper: status, reconnect, toggle, sign-in | todo | B26.09 | T22.17 | 2026-12-13 |
| T26.20 | `/mcp` tray on the box's top edge | todo | B26.09 | T26.19, T25.05 | 2026-12-13 |
| T26.21 | MCP apps in the helper: resources, tool calls, asks | todo | B26.10 | T26.19 | 2026-12-13 |
| T26.22 | MCP apps in a sandboxed frame in the reply | todo | B26.10 | T26.21, T24.03 | 2026-12-13 |
| T26.23 | Not signed in row; Claude Code not installed card and strip | todo | B26.11 | T22.17, T21.05 | 2026-12-13 |
| T26.24 | Chat settings in the session header (text size, width, Reset) and Copy session ID | todo | B26.03 | T23.14 | 2026-12-13 |
| T26.25 | `/resume` opens Session History; "Replace this chat? | todo | B24.12 | T25.05 | 2026-12-13 |
| T26.26 | Automatic chat title made by Claude | todo | B26.11 | T22.17 | 2026-12-13 |
| T26.27 | Chat parity acceptance with Juan, side by side with Orca | todo | B26.12 | T22.17, T23.19, T24.31, T24.24, T24.22, T24.21, T24.19, T24.18, T24.17, T24.16, T24.14, T24.12, T24.11, T24.08, T24.06, T24.05, T24.04, T24.01, T25.01, T25.06, T25.09, T25.10, T25.11, T25.12, T25.13, T25.15, T25.17, T25.21, T25.22, T25.23, T25.26, T26.03, T26.04, T26.05, T26.06, T26.07, T26.09, T26.12, T26.14, T26.16, T26.17, T26.18, T26.20, T26.22, T26.23, T26.25, T26.26 | 2026-12-13 |
