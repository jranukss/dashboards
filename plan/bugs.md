# Bugs

Minor problems that QA found outside a ticket's acceptance criteria. They pass QA (Juan's decision, 2026-10-19) and are recorded here.

- **QA** appends each one with the next free number.
- **The tech lead** triages them into a new ticket, a merge into an existing ticket, or "won't fix" with a reason, and records the outcome next to the bug.

Format:

```
### BUG-001 · <title>
- Found on: T##.## (QA round n)
- Steps: 1. … (start URL, fixture store)
- Expected: …
- Actual: …
- Evidence: test-results/qa/<id>/…png
- Suggested severity: minor | cosmetic
- Status: open | ticket T##.## | merged into T##.## | won't fix (reason)
```

### BUG-001 · Two worktrees on the same CC_PORT silently test each other's server
- Found on: T01.01 (QA round 1)
- Steps: 1. In two worktrees' `command-center/`, start `CC_PORT=5293 npm run e2e` in both at the same time (Git Bash, `DEBUG=pw:webserver`).
- Expected: the second run fails because its own dev server could not start, or it waits for the port, so it never tests another worktree's code.
- Actual: both report `1 passed` and exit 0. The second log shows `[WebServer] Error: Port 5293 is already in use`, but Playwright still ran its test against the first worktree's server. Both runs checked the port before either server was listening, so `reuseExistingServer: false` did not catch it.
- Evidence: test-results/qa/T01.01/explore-same-ccport-a.log and explore-same-ccport-b.log (in the T01.01 worktree)
- Suggested severity: minor (needs the same CC_PORT set by hand in two places; the default free-port path is fine)
- Status: open
