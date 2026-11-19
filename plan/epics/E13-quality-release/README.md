# E13 · Quality and release

Status: todo

## Goal
Command Center v1 meets its performance and accessibility bars, the core Claude flow is checked end to end with the real desktop app, and daily use is one command.

## What Juan can verify when it is done
- `npm start` on Juan's machine shows his real data; README explains daily use.
- Every page passes axe and its keyboard path in light and dark; nothing scrolls sideways at 360 px except board lanes.
- Start in Claude → send → question → Respond → In review works with the real desktop app.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T13.01](T13.01-performance-500.md) | Performance with 500 tasks and 50 projects | T06.06, T06.07, T09.02 | agent | S | no |
| [T13.02](T13.02-accessibility-sweep.md) | Accessibility sweep of every page | T09.05, T10.05, T11.02, T12.05, T05.08, T07.09, T05.10, T13.07 | agent | M | no |
| [T13.03](T13.03-terminal-window-focus.md) | Bring a running terminal session to the front (SHOULD) | T07.06 | with Juan | S | yes |
| [T13.04](T13.04-end-to-end-real-claude.md) | End-to-end check with the real Claude desktop app | T07.10, T12.05, T09.02 | with Juan | M | no |
| [T13.05](T13.05-release-and-cleanup.md) | Release: daily use, README and POC cleanup | T13.01, T13.02, T13.04, T06.12, T13.08, T13.09, T13.10, T13.11 | with Juan | S | no |
| [T13.06](T13.06-disabled-reason-button.md) | A disabled button's reason reaches keyboard and screen-reader users (BUG-059) | T05.08 | agent | S | yes |
| [T13.07](T13.07-disabled-reason-everywhere.md) | Every control disabled with a reason uses the focusable pattern | T13.06, T08.02, T07.04, T07.09, T09.05, T10.08, T11.02, T12.05, T05.10 | agent | M | no |
| [T13.08](T13.08-polish-small-bugs-and-review-notes.md) | Polish: small bugs and review notes before release (BUG-060, -071, -072, -075, -076) | — | agent | M | yes |
| [T13.09](T13.09-test-stability.md) | Test stability: `npm run verify` reliably green on v1, strict Home Tab order | T13.02, T13.08 | agent | S | yes |
| [T13.10](T13.10-no-bounce-after-drawer-reply.md) | A drawer reply never bounces the card back to Waiting for the old question (BUG-078) | T13.09 | agent | S | no |
| [T13.11](T13.11-e2e-flake-hunt.md) | e2e flake hunt: `npm run verify` green three runs in a row (T13.09 AC 8, BUG-079, BUG-080) | T13.09 | agent | M | no |
