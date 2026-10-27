# E01 · Foundations: tooling and local runtime

Status: in-progress

## Goal
Command Center runs as one local Node process for dev and daily use, behind the localhost guard, with test tooling, OS helpers and fixture Claude folders ready for every later ticket.

## What Juan can verify when it is done
- `npm start` serves the app at http://127.0.0.1:5280 and `npm run dev` still works.
- `npm run verify` runs typecheck, lint, unit and end-to-end tests and passes.
- A request from another site or with a foreign Host header gets 403 (try `curl -H "Host: evil.example" http://127.0.0.1:5280/api/health`).
- `GET /api/machine` lists where Command Center found the Claude CLI, its home, the desktop app data and a terminal.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T01.01](T01.01-test-tooling.md) | Test and verify tooling | — | agent | S | no |
| [T01.02](T01.02-server-split.md) | One request handler for dev and `npm start` | T01.01 | agent | M | no |
| [T01.03](T01.03-request-guard.md) | Localhost request guard and JSON bodies | T01.02 | agent | S | yes |
| [T01.04](T01.04-host-paths-and-machine-report.md) | Where Claude lives: paths, executables and the machine report | T01.02 | agent | M | yes |
| [T01.05](T01.05-resolve-folder-and-files.md) | Folder validation and safe file helpers | T01.02 | agent | S | yes |
| [T01.06](T01.06-opener-terminal-processes.md) | Opening URLs, folders and terminals; starting processes | T01.04, T01.05 | agent | M | no |
| [T01.07](T01.07-fixtures-and-stub-claude.md) | Fixture Claude folders and a stub `claude` for tests | T01.01, T01.04 | agent | M | yes |
| [T01.08](T01.08-claude-cli-helper.md) | One helper for `claude -p` calls, with timeouts and a cost log | T01.06, T01.07 | agent | S | yes |
| [T01.09](T01.09-atomic-write-retry-budget.md) | Atomic-write retry budget and host test fixes (green npm test on Windows) | T01.05 | agent | S | yes |
| [T01.10](T01.10-perf-tests-out-of-npm-test.md) | Timing budgets run in `npm run perf`, not in `npm test` | T01.01 | agent | S | yes |
| [T01.11](T01.11-tooling-hygiene.md) | Tooling hygiene: shots stays on localhost, sandbox folders under test-results, real DST and median in tests | T05.09 | agent | S | yes |
| [T01.12](T01.12-npm-start-robustness.md) | `npm start` survives a vanished static file and refuses a bad CC_PORT clearly | — | agent | S | yes |
| [T01.13](T01.13-windows-test-flakiness.md) | Steady test runs on a busy Windows machine: perf re-measure on a miss, cleanup retries, process-test timeouts | T01.11 | agent | S | yes |
| [T01.14](T01.14-e2e-under-load.md) | End-to-end tests stay green while other worktrees are busy: worker count, slow axe specs, no fixed waits | T01.13 | agent | S | yes |
