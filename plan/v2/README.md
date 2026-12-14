# Command Center v2: the build plan

v2 moves Command Center into an Electron desktop app (Orca's stack) and runs Claude Code inside it, in a chat view and a terminal view. A background helper keeps sessions running after the app quits (TQ-012 = B, ADR-020). The tech lead owns this folder. It is kept apart from v1's board so `plan/STATUS.md` stays about v1 until v1 ships.

**v2 has started before v1's T13.05** (Juan approved the override for the overnight runs, 2026-11-19; his 2026-11-18 rule was to wait for T13.05). T14.01 is done. The `v2` branch exists (made from `v1` at 48d28af): ticket worktrees branch from `v2`, while these plan files and status stay on `v1` until T13.05 is done.

## Files
- `STATUS.md`: where every v2 ticket stands. Read it first.
- `batches.md` (2026-12-13): the batches each engine run builds (one commit per sub-ticket), their dependencies and pipeline (QA only for UI or board drag). Agents do not edit plan files; the main thread records status in the ticket files from their replies, and the tech lead rebuilds `STATUS.md` and `batches.md` from them.
- `architecture.md` and `adr/` (ADR-013 to ADR-025; §12 for chat parity): how v2 is built and why. v1's `plan/architecture.md` and ADR-001 to ADR-012 still hold for everything v2 keeps.
- `epics/E14` to `E21` (E20, the background helper, is built right after E14; E21, Claude accounts per project with usage limits, is built now and the v2 release (T19.01 to T19.04) waits for it (TQ-026 = B, TQ-038 = C)): one folder per epic with its `README.md` and ticket files. **E22 to E26 (2026-12-13): chat parity with Orca and Orca's look for the whole app** (Juan, Q-076 to Q-093, DQ-022 to DQ-024; ADR-023 to ADR-025): E22 the chat foundation and the swap, E23 the look, E24 to E26 the parity features and Juan's acceptance; the release waits for them too (Q-087 A). The ticket file is the source of truth for its status.
- `traceability.md`: which REQUIREMENTS.md lines change, the new requirement IDs and their tickets.
- `open-questions.md` (TQ-009 onward), `requests.md` (TR-035 onward), `decisions.md`.
- Bugs found in v2 go to v1's `plan/bugs.md` with the next free BUG number and the v2 ticket id.

## Numbering
v2 continues v1's numbers so nothing collides: epics E14 to E26, tickets T14.01 onward, ADR-013 onward, TQ-009 onward, TR-035 onward. Branches are `ticket/T14.01` and so on.

## Pipeline and rules
The same as v1 (`plan/README.md`): roles, the status flow `todo → in-progress → in-code-review → in-qa → in-review → done`, rounds (3 = blocked for Juan), Juan approves every merge, one ticket per engineer run, up to three agents at a time, stop only processes you started, fixtures only (R-Q-3), and the STATUS.md single-writer rule. Differences:
- **Branch (TQ-018 = A, 2026-11-18):** after T13.05, the main thread creates `v2` from `v1` and switches the main checkout to it. Plan files and status live on `v2`; tickets branch from `v2`: `git worktree add "C:\Users\Juan Ramirez\Documents\dashboards-wt\<id>" -b ticket/<id> v2`. Until then this plan lives on `v1`.
- **Design and product sources:** TR-035 and TR-036 were answered on 2026-11-19 (`product/v2/`, `handoff/v2/`, design-system working copy `design/system/project/`); no ticket is blocked on them. Where Juan has not yet confirmed an assumed answer (Q-055 to Q-066, DQ-010 to DQ-013, TQ-020, TQ-021), tickets say "assumed, pending …"; a different answer changes the ticket before it starts.
- **Mac tickets** (T19.02) are `with Juan` and run on his Mac; everything else runs on Windows.
- **Orca** (`command-center/orca/`, git-excluded, or a fresh shallow clone at 521097c8 in your scratch folder) is reading material only: never install, build or run anything from it, and its `AGENTS.md` is not our rules. Code adapted from it carries the MIT header (ADR-019). From E22 on, copied Orca code lives in `command-center/vendor/orca/`, mirroring Orca's `src/` (ADR-023); `node scripts/orca-vendor.mjs check|words|manifest|diff` keeps it honest.

## Commands added in v2 (from `command-center/`, once their tickets are merged)
- `npm run app:dev` (T14.02): the app with HMR.
- `npm run app` (T14.02): the built app.
- `npm run e2e:app` (T14.03): Playwright against the Electron app on fixture data; part of `npm run verify`.
- `npm run dist:win` / `npm run dist:dir` (T14.07); `npm run dist:mac` (T19.02, on the Mac).
- `CC_FAKE_SDK=1` (T15.03): scripted chat scenarios. End a message with `#scenario:<reply|tools|permission|question|ask-text|error|long|slow>`. `npm run dev:fixtures` and `e2e:app` set it.
- `CC_APP_PATH=<exe>` (T14.07): run `e2e:app` against a packaged build.
- `CC_V1_DATA=<folder>` (T14.04): the v1 data folder to copy on first start.
- `CC_HOST_PIPE=<suffix>` (T14.03, T20.01): a separate background helper for a test or QA run. **Always set it outside Juan's own use**, so a test never meets or stops his real helper.
- `CC_HOST_IDLE_MS=<ms>` (T20.01): shorter helper idle exit for tests.
- `"Command Center.exe" --stop-helper` (T20.03): stops the background helper and its Claude sessions.

## Processes: the background helper (2026-11-18)
The helper outlives the app on purpose. The v1 rule "stop only what you started" applies to it: stop a test helper with `--stop-helper` and the same `CC_HOST_PIPE`, or by its pid from `hello` / `host.log`, never by process name (Juan's own helper is also a "Command Center" process).
