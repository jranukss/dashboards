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

### BUG-002 · shots follows a `//host` route off the dev server and screenshots an outside site
- Found on: T01.01 (QA round 2); same as code review finding CR01.01-05
- Steps: 1. In `command-center/` (Git Bash), run `MSYS_NO_PATHCONV=1 npm run shots -- //example.com`.
- Expected: refused with exit 1, like a file-path route; shots only ever loads the local dev server.
- Actual: exit 0. It wrote `test-results/shots/example-com.png`, a screenshot of the real example.com fetched from the internet. `new URL(route, baseURL)` treats `//` as protocol-relative.
- Evidence: test-results/qa/T01.01/r2-bash-example-com.png (in the T01.01 worktree)
- Suggested severity: minor (only someone typing the command can trigger it, but the script leaves localhost)
- Status: open

### BUG-003 · In Windows PowerShell, a mistyped shots option with a bare `--` gives a light shot and exit 0
- Found on: T01.01 (QA round 2); same as code review finding CR01.01-04 (ruled non-blocking)
- Steps: 1. In Windows PowerShell 5.1, from `command-center/`, run `npm run shots -- / --drak`.
- Expected: `Unknown option --drak` with exit 1, as cmd, Git Bash and the quoted `'--'` form do; or at least a warning in the README's PowerShell line.
- Actual: npm swallows `--drak` and the script writes `root.png` (light) with exit 0. The name and the printed `prefers-color-scheme: light` show it, but nothing flags the typo, and the README does not mention it.
- Evidence: test-results/qa/T01.01/r2-ps-root.png (in the T01.01 worktree)
- Suggested severity: minor
- Status: open

### BUG-004 · shots' file-path message blames Git Bash when the path was typed in cmd or PowerShell
- Found on: T01.01 (QA round 2); same as code review finding CR01.01-06
- Steps: 1. In cmd or PowerShell, from `command-center/`, run `npm run shots -- C:\x --dark`.
- Expected: a message that says routes start with `/`; Git Bash is mentioned only when the route is Git's install folder.
- Actual: `"C:\x" is a file path, not a route. Git Bash rewrites a leading / into its install folder: run with MSYS_NO_PATHCONV=1…`, which is wrong advice in cmd and PowerShell. Exit 1, no image (correct).
- Evidence: the command output in the T01.01 ticket's QA round 2 table
- Suggested severity: cosmetic
- Status: open
