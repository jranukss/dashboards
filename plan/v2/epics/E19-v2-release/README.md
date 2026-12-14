# E19 · v2 release

Status: in progress (2026-12-07: T19.05 merged 17ccc3c, T19.06 merged 6b3e8873 (load bar = QA load A, Juan); T19.01 to T19.04 todo, with Juan)

**2026-12-13:** the release waits for E21 (TQ-038 = C) and for all of chat parity and Orca's look, E22 to E26 (Q-087 A). T19.01 follows T21.10 and T26.27; T19.02 and T19.03 gained parity checks (title bar, speech module, Git checkpoints, real-CLI parity).

## Goal
Juan installs Command Center v2 on Windows with his real data, builds and opens it on his Mac, and has checked the real Claude flows himself.

## What Juan can verify when it is done
- The Windows installer installs per-user; first start shows his v1 projects and tasks; uninstall keeps his data.
- The arm64 `.dmg` built on his Mac opens and finds `claude`.
- Chat, permission and question cards, terminal, switching, and quitting with sessions kept running by the background helper all work with his real `claude` and login.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T19.01](T19.01-windows-installer-with-juan.md) | Windows installer and the move from v1, with Juan | T14.04 to T14.07, T15.08, T15.13, T16.06, T16.13, T16.14, T16.17, T18.01 to T18.06, T19.05, T20.03 to T20.11, T21.10, T23.19, T26.27 | with Juan | M | no |
| [T19.02](T19.02-macos-dmg-with-juan.md) | macOS .dmg built and checked on Juan's Mac | T14.08, T19.01 | with Juan | M | no |
| [T19.03](T19.03-real-claude-acceptance-with-juan.md) | Real Claude acceptance with Juan | T19.01 | with Juan | M | no |
| [T19.04](T19.04-v2-cleanup-and-docs.md) | v2 cleanup, notices and README | T19.02, T19.03, T21.09 | agent | S | no |
| [T19.05](T19.05-e2e-load-flakes.md) | The e2e tests that fail only under load pass on a busy machine (BUG-092, BUG-096; test-only) | none | agent | M | yes |
| [T19.06](T19.06-terminal-and-crash-specs-under-load.md) | The terminal link and copy tests and crash.spec "dies 4 times" pass on a busy machine (BUG-125, T17.02 clipboard flake, BUG-114; test-only) | T20.14 | agent | M | yes |
| [T19.07](T19.07-e2e-flake-hunt.md) | e2e flake hunt (tray-attention, T16.21, helper-line, stop.spec, drag.spec:1054, hooks-ui, sessions-status) | none | agent | M | yes |
| [T19.08](T19.08-verify-runs-every-step.md) | `npm run verify` runs every step; vitest Module.load trace; spawn.ts LF | none | agent | S | yes |
| [T19.09](T19.09-unit-tests-under-load.md) | Unit tests that fail only under load (BUG-135) | none | agent | M | yes |

## Batches (2026-12-13)
Juan approved the simplified pipeline: one engineer run per batch, one commit per sub-ticket, every acceptance criterion kept; QA only for batches with UI or board drag. Scope unchanged. Full table: `../../batches.md`.

| Batch | Sub-tickets | Depends on | Pipeline |
| --- | --- | --- | --- |
| B19.01 | T19.07, T19.09 | none | review → merge (no QA) |
| B19.02 | T19.08 | none | review → merge (no QA) |
