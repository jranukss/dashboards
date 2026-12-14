# Command Center v1: the build plan and the ticket pipeline

This folder is the technical plan for Command Center v1. The tech lead owns it. Four agents and Juan move tickets through one pipeline. Every session reads `STATUS.md` first.

## Files
- `STATUS.md`: where every ticket stands, by pipeline stage.
- `architecture.md` and `adr/`: how v1 is built and why.
- `epics/E##-<slug>/`: one folder per epic, with a `README.md` and its ticket files `T##.##-<slug>.md`. The ticket file is the source of truth for its status.
- `traceability.md`: maps every requirement, screen, flow and component to tickets.
- `bugs.md`: minor problems QA found outside acceptance criteria (BUG-###). The tech lead triages them.
- `decisions.md`, `open-questions.md` (TQ-###), `requests.md` (TR-###).

## Who does what (Juan's decisions, 2026-10-19)
| Role | Does | Never |
| --- | --- | --- |
| **tech-lead** | Writes and fixes tickets, test plans and the architecture. Answers questions from the engineer, reviewer and QA. Triages bugs. Opens a TQ when an answer needs Juan | Writes app code, widens a ticket in an answer |
| **senior-engineer** | Builds one ticket per run in its own worktree: code, the automated tests from the test plan, verification, Evidence | Marks a ticket in-qa, in-review or done; merges; edits plan files other than its ticket and `STATUS.md` |
| **code-reviewer** | Reviews the ticket branch against the ticket, the architecture and the handoff. Reports findings; the engineer fixes them | Changes code |
| **qa-engineer** | Runs the automated suites, then the ticket's browser steps with the Playwright MCP tools on fixture data, then explores. Logs minor issues as bugs | Fixes code or tests |
| **Juan** | Approves tickets in review and answers questions (through the main thread) | |
| **main thread** | Starts the agents. After Juan approves, merges `ticket/<id>` into `v1` and removes the worktree. Records approvals | |

## Status flow
```
todo → in-progress → in-code-review → in-qa → in-review → done
            ↑______ changes requested / QA failed ______|      (each send-back: rounds + 1)
any stage → blocked (reason + what unblocks it)
```
- `todo` → `in-progress`: the engineer claims it. All `depends_on` tickets must be `done`.
- `in-progress` → `in-code-review`: the engineer's verification passed and Evidence is filled.
- `in-code-review` → `in-qa` when the reviewer approves. Otherwise it goes back to `in-progress` with findings and `rounds + 1`.
- `in-qa` → `in-review` when QA passes. Otherwise it goes back to `in-progress` with failures and `rounds + 1`. QA fixes go back through code review.
- **Rounds:** when `rounds:` reaches **3**, the ticket is `blocked` with "3 rounds; needs Juan". Nobody starts a fourth round.
- `in-review` → `done` **only after Juan approves**. Then the main thread:
  1. merges `ticket/<id>` into `v1` (`git merge --no-ff ticket/<id>`);
  2. removes the worktree and the branch;
  3. sets `status: done`;
  4. adds `- <date> · approved by Juan; merged <hash> · main thread` to the progress log;
  5. updates `STATUS.md`.
- `blocked` always says why and what unblocks it (a ticket, a TQ, or Juan).
- **Questions:** the engineer, reviewer and QA ask the tech lead. If the tech lead can't answer from the plan, it opens a TQ-###. The asker sets the ticket `blocked`, commits any work in progress on its ticket branch, and stops until Juan answers.

## Branches, worktrees and where status lives
- **`v1`** in the main checkout `C:\Users\Juan Ramirez\Documents\dashboards` holds the plan and the merged code. **All status changes are committed on `v1`:** ticket files, `STATUS.md`, `bugs.md`. Nobody commits code on `v1` (only the main thread's merges).
- **Code lives only on ticket branches.** Each ticket gets `ticket/<id>`, branched from `v1`, in its own worktree:
  `git worktree add "C:\Users\Juan Ramirez\Documents\dashboards-wt\<id>" -b ticket/<id> v1`
  then `npm ci` in its `command-center/`. Nobody commits `plan/` on a ticket branch.
- **One ticket per engineer run.** Tickets marked `parallel: true` may run at the same time, each in its own worktree on its own branch. Two tickets that touch the same files are never both `parallel: true` at the same moment; the tech lead keeps that true when writing tickets.
- **Processes: stop only what you started (2026-10-26).** Never run `taskkill /F /IM node.exe`, `Stop-Process -Name node`, `pkill node` or anything that kills processes by name: other worktrees' dev servers and test runs, Juan's `npm start` and the Playwright MCP server are node processes too. Note the PID of each server or loop you start (`$p = Start-Process … -PassThru`, or `echo $!` in Git Bash) and stop only those (`taskkill /PID <pid> /T /F`). If a port is stuck, find its owner with `netstat -ano | findstr :<port>` and stop it only if it is yours. When another worktree is running tests, run e2e with fewer workers (`CC_E2E_WORKERS=2`, from T01.14).
- **Ports:** each worktree uses its own dev-server port in the range 5281 to 5299: `npm run dev -- --port N`, or `npm run dev:fixtures -- --port N --store <name>`. The dev server uses `strictPort`, so a port already in use fails loudly instead of moving. `npm run e2e` picks a free port by itself. Port 5280 is for Juan's own `npm start`.
- No remote, no push. Commit messages start with the ticket id (`T03.02: …`) and end with the attribution lines the session gives.

## Test data: fixtures only (R-Q-3)
Nobody points the app at Juan's real `data/`, `~/.claude` or project folders. The commands below exist once their tickets are merged:
- `npm run dev:fixtures -- --port N [--store default|empty|big]` (T01.07; `--store` from T02.08)
  - Copies the fixtures to fresh temp folders and sets `CC_DATA`, `CC_CLAUDE_HOME`, `CC_CLAUDE_DESKTOP`, `CC_CLAUDE_BIN` (the stub `claude`) and `CC_OPENER_LOG`.
  - Starts the dev server and prints every path.
- `npm run fixture:sim -- <transcript id> <work|ask|needs-input|finish|stall>` (T01.07) makes a fixture Claude session work, ask or finish while QA watches.
- **Before T01.07 and T02.08 are merged:**
  - E01 tickets are backend only. QA uses `curl` with `CC_DATA` set to a new empty temp folder.
  - E02 tickets before T02.08 create their own records with `POST /api/commands`.
  - E03 tickets need no data: the `/__ds` gallery.

### Fixture data (store `default`, T02.08)
- **Projects:**
  - `p-playground` Playground (cobalt, sandbox folder with no CLAUDE.md)
  - `p-dashboards` Dashboards (violet, CRLF CLAUDE.md)
  - `p-acme` Acme Portal (green, folder missing)
  - `p-oldsite` Old Site (archived 2026-10-10)
- **Playground tasks:**
  - Pending:
    - `t-onboarding` "Write onboarding checklist" (due tomorrow, High)
    - `t-login-copy` "Fix login copy"
    - `t-long-title` (180-character title)
    - `t-overdue` "Renew the staging certificate" (due yesterday)
  - In progress: `t-working` "Wire calendar refresh" (background, transcript `fx-working`)
  - Waiting:
    - `t-waiting` "Pick a date library" (desktop, `fx-asked`, 2,000-character question)
    - `t-needs-input` "Choose a retry policy" (background, `fx-needs-input`)
  - In review:
    - `t-review-1` "Tidy the README" (desktop, `fx-finished`)
    - `t-review-2`, `t-review-3`
  - Done: `t-done-today`, and `t-done-old` (8 days ago)
- **Dashboards:** `t-dash-review` (In review), `t-dash-due-today` (Pending, due today).
- **Old Site:** `t-old-stopped` (Waiting, background run stopped by archiving), `t-old-pending`.
- **General tasks:**
  - `t-kevin` "Give Kevin feedback about undocumented Jira tickets" (Pending)
  - `t-steven` "Help Steven understand the Agent SDK" (In progress, conversation `fx-chat`)
  - `t-general-done` (Done)
- **Weekly sync:**
  - Clients: Acme Corp, Globex, Initech, Umbrella Health, plus the removed Hooli Old with one past note.
  - This week: Acme 1 note, Globex 2.
  - Last week: 2 notes.
- **Calendar cache:** a meeting now, one in 25 min with a join link, one later without a link.
- **Other stores:** `empty` has no projects, no tasks and no clients. `big` has 500 tasks across 50 projects, with 30 linked sessions.

## Instructions per role (short; each agent file has the full rules)
- **Engineer:**
  1. Claim the ticket on `v1`: set `status: in-progress` and `branch: ticket/<id>`, and commit `<id>: start`.
  2. Create the worktree and run `npm ci`.
  3. Read every link in the ticket.
  4. Write the tests the ticket's **Test plan** names, then implement inside Scope.
  5. Run `npm run verify`, every Verification command, and the browser steps yourself on a free port.
  6. Fill Evidence, set `in-code-review` on `v1`, and update `STATUS.md`.
- **Reviewer:** read `git diff v1...ticket/<id>`. Write `## Code review — round <n>` in the ticket on `v1`. Approve to `in-qa`, or send back with findings (`rounds + 1`).
- **QA:**
  1. In the ticket's worktree, run `npm run verify` and `npx playwright test --grep @drag`.
  2. Run every browser step with the Playwright MCP tools on fixture data, then explore for ten minutes.
  3. Write `## QA — round <n>` on `v1`.
  4. Pass to `in-review`, or fail back (`rounds + 1`).
  5. Log minor issues outside the acceptance criteria in `bugs.md`; they don't fail QA.
- **Everyone:** change the ticket file and `STATUS.md` together, in one commit on `v1`.
- **STATUS.md has one writer for counts (2026-10-26).** Several agents commit on `v1` at once, so whole-file STATUS.md edits collide. The engineer, reviewer and QA edit **only their own ticket's lines**: its entry in the stage lists (In progress, In code review, In QA, Waiting for Juan) and its row in the epic table. They never touch the header counts, Next up, the Bugs line or other tickets' lines. The tech lead rebuilds those from the ticket files. Before committing, `git pull`-style care applies locally: re-read STATUS.md, change your lines, and `git add` only the files you changed (never `git add -A` on `v1`).

## STATUS.md rules
- **Header:** a line with the date, counts per status and the number of open bugs.
- **Sections:** Next up (tickets whose dependencies are all `done`, in ticket order), In progress, In code review, In QA, Waiting for Juan (`in-review` tickets plus open questions), Blocked (reason and what unblocks it), Bugs, then one table per epic.
- **When they disagree,** rebuild it from the ticket files: `grep -r "^status:" plan/epics`.
- **Epic status** in its README:
  - `todo` until one of its tickets starts;
  - `in-progress` while any ticket isn't done;
  - `done` when all are.

## Bugs (`bugs.md`)
- **Who writes them:** QA appends `BUG-###`, using the next free number. Each one has a title, the ticket it was found on, steps, expected, actual, evidence, suggested severity and `Status: open`.
- **Triage (tech lead, when asked):** each bug becomes one of three things, recorded next to it:
  - a new ticket, with a test plan, in the right epic;
  - a merge into an existing ticket;
  - `won't fix`, with a reason.

## Commands (from `command-center/`)
- `npm run dev -- --port N`: the dev server.
- `npm run dev:fixtures -- --port N --store default`: the dev server on fixture data.
- `npm start`: the built server on 5280, for Juan's daily use (from T01.02).
- Design-system updates: `src/ds/ds.types.test.ts` compares our prop types with `design/system/project/components/index.d.ts`, so a design-system update committed on `v1` turns `npm run typecheck` red until its port ticket merges. The tech lead queues that port ticket first and says so in STATUS.md; until then engineers record the named `ds.types.test.ts` errors as a known baseline failure and fix nothing outside their scope.
- `npm run typecheck`, `npm run lint` (zero warnings), `npm test`, `npm run e2e`.
- `npm run verify`: all four.
- `npm run perf`: timing budgets (`*.perf.test.ts`), kept out of `npm test` so verify stays green on a busy machine (from T01.10). Tickets with a speed budget run it too.
- `npx playwright test --grep @drag`: the drag-and-drop suite. It must always stay green.
- **Full verify under load (2026-11-02).** When other worktrees or agents are testing, run `CC_E2E_WORKERS=2 npm run verify` (T01.14). An e2e failure counts as load noise only if all three hold: the spec is outside the ticket's changed files and their neighbours, it passes on `CC_E2E_WORKERS=1 npx playwright test --last-failed`, and the Evidence lists it (spec, test name, both results). A test that fails again alone is a real failure. A test recorded as load noise in two tickets' Evidence becomes a BUG in `bugs.md` for the tech lead to ticket. Never raise a timeout, add a retry or `test.slow()`, or loosen an assertion to make a run pass.
- `npm run shots -- <route> [--dark] [--narrow]`: screenshots to `test-results/shots/`.

## Harness principles (2026-12-13, after reading "Unhobbling agent harnesses")
Juan asked for an audit of this workflow against Anthropic's guidance on agent harnesses. What we changed, and why:
- **Verify once, then trust the hash.** The engineer runs the full `npm run verify` once per commit and records the hash. The reviewer and QA were still told to repeat it (three full runs per ticket, and the machine-load flakes the rules below work around). They now run only the ticket's specs plus `@drag` when the hash matches. This is what Juan approved on 2026-11-01; the agent files had drifted from it.
- **Review where it earns its cost.** Code review stays on every ticket (it has found real defects, for example CR17.06-01, the link cursor miss). QA's browser pass is for tickets whose Test plan has browser steps. A ticket with no browser steps goes from code review straight to `in-review`; the reviewer says so in its verdict.
- **Goal, reasons and completion criteria over scripts.** Agents get the ticket (goal, scope, acceptance criteria) and the reasons for each rule. The step lists in the agent files are a default order, not a contract: an agent may reorder or skip a step that makes no sense for the ticket, and says so in its reply. Rules that came from incidents stay hard: never kill by process name, fixtures only, never skip `@drag`, never weaken a test, merges only after Juan approves, 3 rounds then blocked.
- **No boosters.** New or edited prompts do not use IMPORTANT, CRITICAL or ALWAYS/NEVER capitals to get effort; if work is shallow, raise `effort` first.
- **Say what the limits are.** Agents are told the real constraints: three at a time, the 5-hour usage window, and that a long job may be paused and resumed. They save work in progress to the ticket branch and ticket file so a stop costs nothing.
- **Unattended problems have a channel.** An agent that finds a broken tool, a missing file or a check that fails silently lists it under "Problems" in its reply (even when the ticket passes). The main thread logs it in the overnight report.
- Not measured: we have not run an eval of the old against the new workflow. Compare rounds per ticket, wall time per ticket and escaped bugs (BUG-### found after merge) over the next 10 tickets, and revert any change that makes them worse.

## Simplified pipeline (2026-12-13, Juan approved all five suggestions)
1. QA only for tickets with UI or that touch board drag; everything else is code review, then merge.
2. Agents do not edit plan files; the main thread records status from their replies and the tech lead rebuilds `STATUS.md` from the ticket files.
3. Small tickets are grouped into batches, one engineer run per batch.
4. Scope is unchanged (Juan, 2026-12-13): the v2 release still waits for E21 and all of chat parity (E22 to E26) and the Orca look. Only the process is simplified.
5. The e2e flakes are ticketed and `npm run verify` no longer stops at the first failing step.
