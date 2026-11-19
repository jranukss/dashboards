# Tech lead decisions and REQUIREMENTS.md changes

Juan's own decisions about this agent (2026-10-19):
- v1 stays local; AWS is expertise only.
- Tracking is markdown in `plan/`.
- A ticket goes to in-review after the agent verifies it, and to done only when Juan approves.
- The tech lead owns REQUIREMENTS.md.

Everything below the "Technical decisions" heading is the tech lead's own call, made inside those rules. Answers to TQ-### questions get added here when Juan gives them.

## 2026-10-19 · The ticket pipeline (Juan's decisions, passed on by the coordinator)

| Decision | Applied in |
| --- | --- |
| Pipeline todo → in-progress (senior-engineer) → in-code-review (code-reviewer) → in-qa (qa-engineer) → in-review (Juan) → done | README.md, STATUS.md (one section per stage) |
| One ticket per engineer run. `parallel: true` tickets may run at once, each in its own worktree `dashboards-wt\<id>` on `ticket/<id>` from `v1` | README.md; every ticket gets `branch:` (empty until claimed) |
| The code reviewer only reports findings; the engineer fixes them. QA tests with the automated suites plus the Playwright MCP tools | README.md; every ticket gets empty `## Code review — round 1` and `## QA — round 1` sections |
| A ticket branch merges into `v1` only after Juan approves; the main thread merges | README.md (Status flow) |
| Minor QA issues outside the acceptance criteria pass QA and are logged as bugs | new `bugs.md`; STATUS.md shows the open-bug count |
| After 3 send-back rounds the ticket is blocked for Juan | every ticket gets `rounds: 0`; README.md |
| When the tech lead can't answer an engineer's question, the engineer stops and waits for Juan (TQ) | README.md |

Tech-lead decisions made to support the pipeline:
- **Status lives on `v1`; code only on ticket branches.** Nobody commits `plan/` on a ticket branch, so status never needs merging. Reason: parallel worktrees would otherwise conflict on `STATUS.md`.
- **Test plans for all 79 tickets.** Each has automated tests by name, level and AC; browser steps for QA on named fixture data (or API checks and "no UI" for backend tickets); an exploration focus. Every ticket after T06.02 re-checks drag and drop. The generator appends light/dark, 360 px where the screen has a narrow layout, and console checks.
- **Ports per worktree:** T01.02 now sets `strictPort` and requires `npm run dev -- --port N` to serve exactly on N, with the API reading the real listening port. T01.03's Host check uses that real port. T01.01 (committed first, at Juan's request) gives each `npm run e2e` its own free port and checks `npm ci` in a fresh worktree.
- **Fixture data early:**
  - T01.07 now also delivers `npm run dev:fixtures -- --port N` (temp copies of the fixture Claude folders, stub `claude`, opener log) and `npm run fixture:sim` (drives a fixture session).
  - **New ticket T02.08** adds named fixture stores (`default`, `empty`, `big`) with stable ids, listed in README.md "Fixture data". T04.01 now depends on it, so every QA-visible page ticket has data.
  - Tickets before that say how QA gets data: E01 is backend-only with curl and a temp `CC_DATA`; E02 creates records through `/api/commands`; E03 uses the `/__ds` gallery.
- **T01.01 answers to the engineer** (2026-10-19, recorded in its progress log):
  - The 12 existing prototype lint warnings are silenced by oxlintrc overrides for exactly 6 prototype files, and `--deny-warnings` stays on (T04.01 deletes those files).
  - Dark screenshots are verified by emulation until T03.01 adds dark styles.
  - The shots script starts its own server when none answers; there is a shared `tests/port.ts`.
  - `/api/**` is aborted in the smoke spec and in shots.

## 2026-10-26 · TR-006 accepted, design system 1792968625-1a4f
The ux-designer accepted all 14 gaps. Ports already merged or in flight are corrected by two tickets: T03.13 (Tag, Button, Swatch, Select incl. new read-only, DateInput focus after Clear, Segmented disabled, Field/Combobox aria) and T03.14 (DueRow, MeetingRow, TaskCard clamps, ChatMessage code regions). Menu width and the placement classes go into T03.12. Archived views should use the read-only Select (`readOnly`); `disabled` is for a blocked action with a reason beside it (the Project select while a session is linked).

## 2026-10-25 · BUG-019, Menu placement, delete grace period
- **BUG-019 (Juan, 2026-10-25: "Undo works anyway"):** `task.undoDelete` restores the task even when its project was archived meanwhile; the archived project then holds one more task. Still refused when the project was deleted (400 "That project no longer exists."). New ticket T02.09 (before T04.02).
- **Menu placement:** new ticket T03.12 (portal, flip, viewport clamp), before T03.08 and T06.02. Source: CR T03.06-01. CR T03.06-02 (ChatMessage scrolling code blocks need `tabIndex=0` and a name) is carried into T03.09.
- **Pending deletes and SSE (T02.06 review):** a brief SSE close must not finalize a delete whose Undo toast is showing. A 30 s grace period applies, and the client reuses its connection id on reconnect to cancel it. This lives in T02.06 (server and client connection id), and T04.02 explains a refused Undo ("Couldn't undo: this was already deleted for good."). Reason: Q-047 makes Undo available while its toast shows, and a network blip or sleep must not break that.
- **TR-006** to the ux-designer collects the design-system gaps found while porting (`plan/requests.md`).

## 2026-10-25 · Session linking (T07.02 code review, CR07.02-02 and CR07.02-03)
- The follower back-fills `desktopSessionId` for desktop tasks linked early (by hook or transcript scan) once their record appears. Reason: R-CL-12 needs both ids, and Respond's epitaxy link needs the desktop id.
- Pending launches never expire (Q-024 is Juan's rule).
  - Linking ambiguity is solved by matching the stored prompt against the session's first user message, then by launch order.
  - REQUIREMENTS.md R-CL-11 is reworded.
  - Applied in T07.03.

## 2026-10-21 · REQUIREMENTS.md R-OS-32
Terminal launch counts as successful if the process is alive at about 120 ms or exited with code 0 inside the window; a non-zero exit falls back to the next terminal; `CC_TERMINAL=wt|cmd` allows only that terminal. Source: T01.06 engineer and reviewer (real `wt.exe` is an alias that exits 0 after handing the window off; the strict rule opened Windows Terminal and Command Prompt both). Accepted by the tech lead as the owner of REQUIREMENTS.md.

## 2026-10-20 · Test hygiene rules (from engineer reports)
- **T01.09:** `npm test` must be green on unmodified `v1`. It raises the atomic-write retry budget to about 1 s (helps real saves under antivirus too) and fixes `folders.test.ts` reading the home folder too early. Until it merges, reviewers and QA treat exactly those two tests as known failures.
- **T01.10:** wall-clock budgets never live in `npm test`. They go in `*.perf.test.ts`, run with `npm run perf` (median of 5 after a warm-up). Reason: the T02.07 20 ms counts budget failed 7 of 10 runs on a busy machine. T05.01, T07.03 and T13.01 were updated to follow the rule.

## 2026-10-19 · Answers to T01.02's engineer
- E2E tests that hit POC routes isolate `USERPROFILE`, `HOME`, `APPDATA` and `LOCALAPPDATA` in empty temp folders until fixtures exist (R-Q-3).
- ADR-011 amended:
  - Playwright's shared `webServer` is the dev server.
  - Only `server.spec.ts` builds and spawns the built server.
  - Reason: dev and start share `createApp`, so a build on every e2e run (10 to 20 s per ticket) buys little.
- `AppConfig.port` is a function, filled from `server.address()` by each entry. It lands in T01.02 with a test; T01.03's guard reads it.

## 2026-10-19 · Juan's answers to TQ-001 to TQ-003

| Question | Answer | What it settles | Changed |
| --- | --- | --- | --- |
| TQ-001 | A | The planning folders are committed on `poc`, then branch `v1` is made from `poc`. All ticket work is committed on `v1`. The POC keeps working on `poc`. | open-questions.md, README.md (step 9), STATUS.md, T01.01 (unblocked) |
| TQ-002 | B (not the recommendation) | One knob: the command bar and the calendar refresh use the model chosen in Settings (default Opus), read at each call, like the Assistant. The T09.03 spike still measures speed and cost per model. Juan welcomed a cost display if it is cheap, so T12.06 (size S) adds a 7-day cost line from the existing cost log to Settings. The Settings copy and section name go to the product owner as TR-004. | ADR-006, architecture.md §5.5, REQUIREMENTS.md (R-NB-1, R-MEET-1, R-CMD-1), T09.03, T09.04, T11.01, T12.01, new T12.06, requests.md |
| TQ-003 | A | T13.05 removes the single-file prototype build (`vite-plugin-singlefile`, `--mode single`, `__CLAUDE_PROJECTS__`). | T13.05, open-questions.md |

## 2026-10-19 · REQUIREMENTS.md reconciled with product/ and handoff/

Source for most rows: the stale-line table in `handoff/open-items.md`, plus `product/decisions.md`. Every requirement ID is kept.

| Requirement | Change | Source |
| --- | --- | --- |
| Header | Added an ownership note: `product/decisions.md` wins; changes are logged here; IDs never change | tech-lead.md (Juan, 2026-10-19) |
| R-RUN-2 | Written exception for `POST /api/hooks`: no Origin is allowed, with a valid Host and the per-install token; it only reports events | Q-042 |
| R-RUN-3 | Clarified: lines that only apply to macOS or Linux are LATER with those platforms, but the platform switch in `server/host/` stays | R-RUN-3, section 9 "Not in v1" (internal consistency) |
| R-RUN-5, R-OS-3 | `git` and `gh` removed from v1. Added PowerShell (folder picker, window focus) | Q-002; ADR-008 |
| R-RUN-2 Check | Added the hook endpoint's 403 and 204 cases | Q-042 |
| R-OS-4 | Added `CC_TERMINAL`, `CC_PORT`, and the test-only `CC_CLAUDE_BIN` and `CC_OPENER_LOG` | R-OS-31, R-Q-2, R-Q-3; ADR-011 |
| R-OS-22 | MUST → LATER (Linux only) | R-RUN-3 |
| R-DATA-1, R-DATA-2 | Written exception: Command Center's own hook entries in Claude Code's `settings.json`, backed up first and written atomically. Also names `cc-store.json` and the CLAUDE.md writes from New project | Q-042; flows/install-claude-hooks.md; flows/add-project.md; ADR-002 |
| R-DATA-3 | Reworded from "the file changed → 409" to "the values this change was based on changed → 409". A change on disk is detected and loaded. Status changes from Claude never break an unrelated edit. The goal and what Juan sees are unchanged | ADR-003 (the server-side follower writes every 3 s, so whole-file versions would make tabs return 409 all day) |
| R-PROJ-3 | "Closing" → "Archiving". The folder is remembered once the delete is final; New project on that folder removes it from the list | Q-006, Q-047; flows/delete-project.md |
| R-PROJ-4 | Native folder dialog, typed path, least-used colour | ADR-008, TR-003, Q-035 |
| R-PROJ-7 | Archive and delete rules spelled out (`closedAt`, followed quietly, delete with a count and Undo, archive stops background runs) | Q-006, Q-008, Q-039, Q-047 |
| R-TASK-1 | Priority levels None, Low, Medium, High; `doneAt` for the 7-day window | Q-012, Q-005 |
| R-TASK-3 | Also the command bar's confirmed "add task" | Q-020; flows/add-task.md |
| R-TASK-4 | Added the grip's Move menu | Q-049 |
| R-TASK-5 | (e) now includes older Done tasks hidden behind Show older; (f) → LATER | Q-005, Q-002 |
| R-CL-1 | More options holds only the prompt and Runs in. No header button. General tasks never offer Start in Claude | Q-001, Q-002 |
| R-CL-3 | Background only from More options | Q-001 |
| R-CL-5 | The 15-minute give-up is replaced: never times out, Try again after 2 minutes, moving out of In progress cancels | Q-024, Q-043 |
| R-CL-7 | MUST → LATER | Q-002 |
| R-CL-11 | Applies to pending launches; ties go by launch order; a SessionStart hook links at once | Q-024, Q-031; flows/start-task-with-claude.md |
| R-CL-13, R-CL-14, R-CL-15 | MUST/SHOULD → LATER | Q-031 |
| R-CL-20 | Archived projects are followed quietly | Q-039 |
| R-CL-22 | Top of the new lane; manual moves stick until new activity; a hook permission event replaces the 45 s guess | Q-004; SPEC (top of lane); ADR-005 |
| R-CL-25 | The in-app notification is the question toast (merged, waits behind action toasts); the finished toast; a Windows notification through the browser API, asked only from Settings | Q-025, Q-046, Q-050, CR-012, TR-002 |
| R-CL-27 | SHOULD, opt-in → MUST, installed automatically on first run; removal sticks | Q-042, Q-044 |
| R-CL-30 | Home shows one button, Respond | Q-003 |
| R-CL-31 | "Open a copy in Claude"; "Open in a terminal" when Settings says so; desktop sessions always open in the desktop app | CR-001, CR-003 |
| R-CL-40 | The default is always Accept edits; "Allow commands" (`auto`) per project only; Settings lists those projects | Q-041, Q-045 |
| R-CL-43 | Includes `code/new`. "Fails" means no handler registered, or the opener erroring | TR-001 (accepted) |
| Section 5 Check | "Run with Claude" → Start in Claude; Background through More options; "Link a session" → LATER; added the Try again and cancel check | Q-001, Q-024, Q-031, Q-043 |
| R-GIT-1 to R-GIT-6 | MUST → LATER; section 6 note added | Q-002 |
| R-MEET-1 | Refreshes every 10 min while a tab is open (and at once on a stale cache); "Now" meetings; no prep | Q-026; ADR-006; memory (no meeting prep) |
| R-CMD-1 | Full action set; Reading… and the 20 s limit; nothing happens before Juan confirms; archived projects never offered | Q-019, Q-020 |
| R-Q-2 | Added the Move menu and the stub through `CC_CLAUDE_BIN` | Q-049; ADR-011 |
| R-Q-5 | Spelled out the WCAG 2.2 points the handoff relies on (2.2.1, 2.2.2, 2.5.7, 1.4.10) | handoff/design-spec.md; Q-018, Q-047, Q-048, Q-049 |
| R-Q-6 | "In CI" → in `npm run verify`. The repo has no remote, checked 2026-10-19 | `git remote -v` is empty |
| Section 9 "Not in v1" | Added cloud hosting, branches and PRs, session linking, and network binding | Juan 2026-10-19 (v1 local); Q-002; Q-031 |
| Open decisions 1, 2, 3, 4, 6 | Closed with their answers | Q-042, Q-044; Q-041, Q-045; Q-001, Q-002; memory 2026-10-14 (JSON store); Q-024, Q-043 |

`SPEC.md`: only a note at the top, pointing to `product/`, `handoff/`, `REQUIREMENTS.md` and `plan/` as current.

## 2026-10-19 · Technical decisions (ADRs)

| Decision | Record | Expertise |
| --- | --- | --- |
| One Node process. A shared handler serves both `npm run dev` and `npm start`; the server is built with Vite's SSR build; Node ≥ 22.12 | ADR-001 | backend, local runtime |
| One JSON file, `data/cc-store.json`, at schema version 4, with migrations and backups. The POC's `store.json` is imported and left untouched | ADR-002 | data |
| The server owns the data. Changes are typed commands with field-level conflict checks, pushed to tabs over SSE | ADR-003 | data, frontend state |
| The design system is ported to typed TSX, keeping its CSS. Fonts are self-hosted. Tailwind is only for layout | ADR-004 | frontend |
| A follower on the server polls every 3 s, and hook events nudge it. The status function is pure. Manual moves stick until new activity | ADR-005 | AI engineering |
| Background runs are tracked child processes (pid stored, stopped with taskkill /T). One helper runs every `claude -p` call, with presets and a cost log | ADR-006 | AI engineering, Windows |
| Deep links fall back to a terminal when the failure is one we can detect | ADR-007 | Windows, Claude desktop |
| Browse opens the native Windows folder dialog through PowerShell | ADR-008 | Windows, platform limits |
| Hooks are marked entries that run a Node script, and post to an endpoint that needs a token | ADR-009 | AI engineering, security |
| One toast queue. Windows notifications use the browser Notification API | ADR-010 | frontend, accessibility |
| Tests: Vitest and Testing Library, Playwright and axe, fixture Claude folders, a stub `claude` | ADR-011 | quality |
| Routing with react-router 7, a cache on the client, the drawer in the URL | ADR-012 | frontend |
| CSS `:has()` for the card focus ring, with no fallback. The targets are current Edge, Chrome and Firefox on Windows 11 | architecture §6 (handoff open item 10) | frontend |
| The `auto` permission mode exists in the Claude CLI (2.1.304), checked with `claude --help` | ADR-006 | AI engineering |

## 2026-10-19 · Standing approval for the ticket pipeline (Juan)
Juan asked the main thread to run tickets non-stop. When code review and QA both pass and nothing needs his decision, the main thread approves on his behalf, merges `ticket/<id>` into `v1`, and records `approved by Juan (standing approval) · main thread` in the progress log. The main thread still stops and asks Juan when a ticket is blocked, reaches 3 rounds, raises a question for him, or is a `with Juan` ticket.

## 2026-10-20 · Design follow-ups from T03.02 review (Juan)
- **IconButton tooltip: hover only.** Keep the native `title` tooltip on hover; the accessible name covers keyboard and screen-reader users. The product owner relaxes `product/components/atoms/IconButton.md` to match (CRT03.02-01). No Tooltip component in v1.
- **Tag ellipsis goes into the design system.** The ux-designer adds the Tag overflow-ellipsis rule (as ported in `command-center/src/ds/styles/cc.css`) to the design system's bundle.css, so the port and the source don't drift (CRT03.02-02). The same ux-designer run also fixes the Button press reduced-motion gap in bundle.css (QAT03.02-01).

## 2026-10-26 · T05.01: classifier injection and the server log (tech lead)
- **The importer and the folder routes take an injected `classify`** (default `notProjectKind`, unchanged). Every fixture and sandbox folder is created under %TEMP%, which `notProjectKind` correctly calls temp (R-PROJ-2), so a positive import test needs a seam, not a weaker rule. Rejected: reading home and temp from the fixture env (would touch T01.05 and T01.07, and put test switches into a production safety check). Drove it: testing strategy (ADR-011) and keeping the R-PROJ-2 check free of test hooks. QA's positive case uses a folder in the worktree's git-ignored `test-results/`, outside %TEMP%.
- **`POST /api/folders/check` reports used-by-project before temp/home**, so the New project dialog can say "‹project› already uses this folder" for any folder a project holds.
- **`server/host/log.ts`** implements architecture §7's `data/logs/server.log` (append, 1 MB rotation to `.1`, queued, never rejects; same pattern as `costlog.ts`). Introduced in T05.01 because the import job is the first server-side job; other modules adopt it when a ticket touches them.

## 2026-10-26 · Board housekeeping (tech lead)
- **CR11.01-01: the archived marker carries the id.** The `archived` result becomes `{result:'archived', projectId, projectName}` with an id checked against the store; T11.01 AC 2's "never the id" is narrowed to ids that do not exist. Rejected: Unarchive by name lookup in T11.02, because project names are not unique (nothing in product/ requires it) and two archived projects with the same name would be ambiguous. Second finding from T11.01's eval: archived projects are not in the prompt (product/flows/command-bar.md step 2: active projects only), so Claude never names one and the marker never fired. The server therefore detects a named archived project itself (whole-word, case-insensitive match on Juan's text when Claude answers not understood or gives no project; most recently archived wins on a name tie); the prompt stays active-only, so no product change is needed. New ticket T11.03; T11.02 depends on it and sends `project.unarchive` with the marker's id. Drove it: data integrity (act on ids, never on display names) and AI engineering (do not ask the model for what it cannot see). CR11.01-02: `reason` stays on the wire for diagnostics; T11.02 never shows it.
- **BUG-022 and one list of app folders.** New ticket T05.09: `appFolders(dataDir)` (configured and `realpath.native` form, whole data folder) used by `POST /api/commands` (`resolveFolders`), the importer and `/api/folders/check`. This also covers the T05.01 engineer's note that `resolveFolders` calls `notProjectKind` with the raw `[dataDir]`, and makes the importer's narrower `conversations`/`notebooks` list match R-PROJ-2 ("the app's own data/ folders"). T05.03 depends on T05.09 and gets AC 7 (check on blur and create agree). Drove it: Windows paths (8.3 short names and junctions, R-OS-10, R-OS-12) and one source of truth for a safety check.
- **T03.07 ProjectCard accessible name: the port's deviation stands.** No aria-label; the link's name is its visible text in order (name, folder, summary), the StatusBar aria-hidden. WCAG 2.2 AA (2.5.3 Label in Name) and the no-exclusions axe suite outrank the contract's "‹name›, ‹summary›" wording, as in TR-005. TR-007 asks the ux-designer to update handoff/components.md and the design system (not sent: the ux-designer was not reachable). If it picks another option, that becomes a follow-up ticket. Drove it: accessibility.
- **Status rebuilt** from the ticket files: T07.03, T03.14, T03.12 done (3b8cd6d); T03.08 unblocked by T03.12 and now in Next up; T06.02 still waits on T05.02. Epic statuses in the READMEs brought in line (E01, E02 done; E03, E05, E07, E11 in progress).
- **T13.02 AC 6: axe on real pages with no rule excluded** (2026-10-26, from the T03.09 code review). `landmark-unique` is disabled only for the `/__ds` gallery in a11y.spec.ts and ds-panels.spec.ts, because the gallery repeats panels on one page. T13.02 now requires every real route and overlay to run axe with no disabled or excluded rule, the `/__ds` exception scoped and commented, and a grep in Evidence to prove it. TR-007 sent to the ux-designer by the main thread; awaiting the answer.

## 2026-10-26 · Board contract: the board's handlers and lane status win (tech lead, from the T03.08 code review)
- **The ported DS `Board` overrides per-task props, unlike bundle.js.** Every card gets its lane's `status`; board-level `onOpenTask`/`onTaskAction` win over a task's `onOpen`/`onAction` (the task's are only a fallback when the board has none); with `onMove` and not `readOnly`, the board builds the Move menu and ignores a task's `moveMenu`; `readOnly` is board OR task. All other card props pass through. The bundle's `Object.assign` let the task win. Accepted, because the Board README says the Board provides these handlers and reports moves with the lane, so a card claiming another status or handler would contradict the lane it sits in. Recorded in plan/architecture.md §6 "Board owns its cards' handlers and status". Drove it: frontend (one source of truth for a card's lane and handlers; no per-card closures on 500-task boards, R-Q-4).
- **Page tickets pass handlers at board level only.** Notes added to T05.02, T05.07, T06.02, T06.03, T06.04, T06.06, T07.04, T07.06 and T07.08: card props built from store tasks never set `onOpen`, `onAction`, `status` or `moveMenu`; card actions go through `onTaskAction(task)` dispatching on `task.action`.
- **CR T03.08-01 (missing precedence test) goes to T05.02 as AC 7**, not to T03.08: T03.08 is already in QA with a passing review, and T05.02 is the Board's first consumer and adds the test to `src/ds/organisms/Board.test.tsx` without changing Board.tsx. Rejected: a new AC on T03.08 (would send an approved ticket back for a non-blocking finding) and a separate follow-up ticket (one test does not justify a pipeline run).

## 2026-10-26 · Bug triage, test sandboxes and STATUS.md edits (tech lead)
- **Bugs BUG-001 to BUG-028 triaged** (outcome next to each in `bugs.md`). New tickets, all `parallel: true`, size S: T01.11 tooling hygiene (BUG-002, 004, 009, 011, CR05.09-01; README lines for BUG-001 and BUG-003), T01.12 `npm start` robustness (BUG-005, 006), T02.10 store file robustness (BUG-012, 013), T02.11 pending-delete edge cases (BUG-020, 021), T03.15 Combobox and ChatPanel port fixes (BUG-017, 026), T07.11 question detection and parsing edge cases (BUG-008, 015, 016, 024). Merged: BUG-010 and BUG-025 into T04.01 (AC 8, it already removes `--color-app`), BUG-023 into T06.01 (AC 7, client-side check is enough because the dialog lists only active projects). Won't fix: BUG-001 (hand-set duplicate port only), BUG-014 (matches the DateInput contract; nothing wrong is saved). BUG-018 was already fixed by T03.13. BUG-027 and BUG-028 stay open on TR-008 and TR-009 because the wording and the loading state come from the design system. Grouped by file so no two of the new tickets touch the same file; drove it: ticket sizing for agents and keeping drag and feature tickets free of unrelated fixes.
- **BUG-016: `？` (U+FF1F) counts as `?`.** A reading of R-CL-23 ("a question in the last 300 characters"), not a change: Claude answers in the language Juan writes in. Drove it: AI engineering.
- **BUG-015: a code fence opens only at the start of a line** (CommonMark), so an inline ``` in prose no longer hides a question. Drove it: AI engineering (transcript parsing).
- **CR05.09-01: a tiny ticket, not a fold-in.** The next config-touching tickets (T04.01, T05.02) are large and on the critical path; a stray test fix there widens their scope. T01.11 adds `tests/fixtures/sandbox.ts` (folders under the git-ignored `test-results/sandbox/`, outside %TEMP% so the real classifier accepts them) and a `/.T*-*/` `.gitignore` safety net. It waits for T05.09 because it edits that ticket's test file. Drove it: testing strategy (ADR-011) and R-Q-3.
- **STATUS.md has one writer for counts** (from the engineers' note). Engineers, reviewers and QA change only their own ticket's lines in STATUS.md (its stage list entry and its epic-table row); the header counts, Next up and the Bugs line are rebuilt only by the tech lead from the ticket files. Written into `README.md`. Drove it: several agents committing STATUS.md on `v1` at once kept colliding on the counts line.

## 2026-10-26 · T08.01 code review follow-ups (tech lead)
- **CR08.01-01, -02, -03 go to a new ticket T08.03, not into T08.02.** They are server fixes in `conversation.ts`; T08.02 is a UI ticket and already size M. T08.03 runs in parallel with T08.02 (different files). CR08.01-01 refuses only **starting** a conversation on a project task, because the product keeps a moved task's conversation (general-task-conversation.md AC 4); whether it stays usable is TQ-004 (non-blocking, planned as A: usable). Drove it: ticket sizing and AI engineering (failure handling of an in-flight `claude -p` reply).
- **T08.02 disables the composer while a reply is pending** (AC 6), matching T08.01's 409. A stray 409 keeps the text and shows no failure.
- **T08.01 QA step 4 corrected:** there is no `fx-chat.jsonl` fixture; `t-steven` already has no transcript.

## 2026-10-26 · TR-008, TR-009, TR-010 answered (tech lead)
- The ux-designer accepted all three, option A (design system `1793050119-adb8`, canvas `1793050199-53c8`, commit 32302ac). New port ticket **T03.16** (ChatMessage "Your message with code…", AttentionPanel aside empty while loading) closes BUG-027 and BUG-028. **TR-010** matches what T03.15 already builds (`tabindex="-1"` on the open list), so T03.15's scope and criteria stand; only its Context line changed.
- **No typecheck baseline failure:** 32302ac does not touch `design/system/project/components/index.d.ts`, which is all `src/ds/ds.types.test.ts` compares, so `npm run typecheck` stays green and T03.16 does not need to jump the queue. Drove it: the README rule on design-system updates.

## 2026-10-26 · TQ-004 answered (Juan)
- **Option A:** a general task moved into a project keeps its conversation usable; the composer stays, and Start in Claude is offered as for any project task. Starting a **new** conversation on a project task is still refused (T08.03). Landed in T08.02 (Scope line, AC 5) and T08.03 (Context, `send` rule no longer assumed).

## 2026-10-26 · Perf and Windows test flakiness (tech lead)
- **New ticket T01.13, after T01.11, not folded into it.** T01.11 already has seven small items and owns `medianMs` and the sandbox helper; T01.13 builds on both. Budgets stay as they are (T02.07's 20 ms for all counts and the others): a perf test re-measures once on a miss and fails only when both medians are over, so a real regression still fails. Test cleanup uses `maxRetries`/`retryDelay` and warns instead of failing; process-spawning tests in parse.test.ts and fixtures.test.ts get 20 s, the global 5 s stays. Drove it: quality (a budget that flakes trains people to ignore it, but loosening it would hide regressions) and Windows file locking (EBUSY, as in T01.09).

## 2026-10-26 · T03.10 contract departures (tech lead, from the T03.10 code review)
- **Accepted:** (1) Drawer is a `div role="dialog" aria-modal="true"`, not an `aside`, because axe forbids role=dialog on `aside` (aria-allowed-role) and the no-exclusions axe rule (T13.02 AC 6) outranks the element choice. (2) The AppShell top bar is a `<header>`. (3) Modality is a Tab trap + `aria-modal` + the scrim, not the `inert` attribute: Menu lists portal into `main` and toasts must stay clickable over an open drawer, and `inert` would break both; Dialog.md AC 3 ("Tab never reaches the page behind it") is still proved by the Tab test. (4) The `/__ds` gallery shows AppShell in iframes of `/__ds?shell=wide|narrow|open`, dev only. No `index.d.ts` change. Drove it: accessibility (WCAG 2.2 AA, axe with no exclusions) and frontend (portals and the toast region).
- **Handoff:** I can't edit `handoff/`; TR-011 asks the ux-designer to write these into components.md (not sent: unreachable; text in `requests.md`).
- **Open risk CR T03.10-03 (with CR T03.12-04):** a Menu or other portalled list opened inside a Dialog or Drawer renders outside the `aria-modal` subtree, which some screen readers then skip. Note: the drawer's "More options" is a button that opens a dialog, not a Menu; the lists at risk are any Menu and any portalled list in a modal. T06.04 gets AC 8 (every list inside the drawer is reachable by keyboard and in the accessibility tree, Escape closes only the list), an e2e test, an axe check and QA step 13a; T06.05 re-checks it (step 7a); T07.05 notes the Dialog-over-Drawer focus order. If T03.10's fix (portal into the open modal) lands first, AC 8 is the regression check. Context notes added to T04.01, T06.04, T06.05 and T07.05.

## 2026-10-26 · CR02.10-01, CR T03.10-03 fixed, CR T03.16 (tech lead)
- **CR02.10-01 → new tiny ticket T02.12** (after T02.10), not T02.11: T02.11 touches the commands, and the fix belongs in `backups.ts`, which only exists on `v1` once T02.10 merges. Per-file failures are logged and skipped so `pruneBackups` always prunes (R-DATA-7). Drove it: Windows file locks and keeping parallel tickets on separate files.
- **CR T03.10-03 is fixed in T03.10 round 2** (Menu draws inside the nearest `[aria-modal="true"]`, else `main`, else body). T06.04 AC 8 stays as the regression check, and T06.04 adds the missing gallery e2e for a Menu inside a Drawer (T03.10 tested only the Dialog). T07.05's note says Menus in the More options dialog render inside it.
- **CR T03.16 (the 60 s `dev:fixtures` startup wait in fixture-stores.spec.ts flaked under load) folded into T01.13** (AC 4a): 120 s, 500 ms polling, and the child's last output lines on failure.

## 2026-10-26 · T02.12 follow-ups, load flakes, process hygiene (tech lead; BUG-034 by Juan)
- **BUG-034 won't fix (Juan accepted):** a temp that stays locked logs one line per load or prune; rare, short-lived, and the lines help find the lock. T02.12's QA steps now use temp names that match the app's pattern.
- **CR02.12-01 folded into T02.11** (AC 6): `pruneBackups` deletes old backups per file and logs failures instead of rejecting. T02.11 now depends on T02.12 because both change `backups.ts`; a separate ticket for one `allSettled` was not worth a pipeline round.
- **BUG-033 merged into T06.05:** deleting a task from its drawer removes the opener card, so QA step 3 checks focus lands on `main#cc-main`, not the body. Gallery-only otherwise.
- **New ticket T01.14 (after T01.13)** for the e2e flakes T01.13 listed: `CC_E2E_WORKERS` sets Playwright's workers, `expect` timeout 10 s, `test.slow()` only on `/__ds` axe specs, and two-tabs.spec.ts waits on the value, not on time; if its race is in app code it becomes a bug. Rejected: raising the global test timeout (would slow every real failure) and forcing 1 worker always (the suite would take several minutes on an idle machine). Drove it: testing strategy.
- **README rule: stop only the processes you started** (after an engineer ran `taskkill /F /IM node.exe`, which ended other worktrees' servers and the Playwright MCP server). Kill by PID only; never by process name.

## 2026-10-26 · T04.02 unblocked: the no-prototype test is narrowed (tech lead)
- **Answer:** `tests/no-prototype.test.ts` meant "the POC's feature files are gone", not "no `src/features` folder ever". T04.02 narrows it to the eight deleted top-level files (`src/features/{AddTaskDialog,CloseProject,CommandBar,NewProjectDialog,RunClaudeDialog,TaskChat,TaskCode,TaskDrawer}.tsx`) by exact path, not by name, because T06.01, T06.04 and T11.02 reuse those names inside subfolders. T04.02 may edit that one test file (Scope line, AC 8). Every later ticket that adds `src/features/<subfolder>/` (T05.03, T06.01, T06.02, T06.04, T07.05, T07.10, T11.02) is covered. Rejected: a separate ticket (one line, and T04.02 cannot pass verify without it).
- **Same test, next collision found ahead:** its "no `localStorage` in `src/`" check (BUG-007) would block T06.04's details drafts. T06.04 narrows it to the POC key `command-center:v3` and `/api/data`. Drove it: tests should check the intent, not a stand-in that later work must break.
- **Bugs:** BUG-035, 036, 037 → new ticket T04.04 (shell and sidebar, avoids `AppLayout.tsx`, which T04.02 and T04.03 change); BUG-038 → T01.14 AC 6 (wait for theme and fonts, reduced motion, before dark axe).
- **T02.11 QA steps corrected after the fact** (UUID ids; folders under `test-results/sandbox/`, since fixture folders are under the OS temp folder).

## 2026-10-26 · CR04.03-01: every saving control uses useCanSave (tech lead)
- **Rule:** any control that saves or sends reads `useCanSave()` (`src/data/useCanSave.ts`, T04.03); while it is false the control is disabled with `title` = `CANNOT_SAVE_REASON` and no request fires; it recovers without a reload (product/screens/home.md "Actions that save are disabled"; handoff/screens/home.md "disabled with the reason"). Nothing checks reachability another way.
- **Added** a Scope line, an AC and a component test to the 21 todo tickets that add saving controls: T05.03, T05.05, T05.06, T05.07, T05.08, T06.01, T06.02, T06.03, T06.04, T06.05, T06.06, T07.04, T07.05, T07.06, T07.07, T08.02, T10.03, T10.04, T11.02, T12.01, T12.05; each now depends on T04.03 (the hook lives on its branch until it merges). Beyond the reviewer's list: T05.06 (project edits in the side cards), T10.03 and T10.04 (notes and the Assistant), and **T06.02 drag**, where no drag starts while unreachable and a new `@drag` e2e proves drag still works once the server is back.
- **Not changed:** T05.02 (in progress, adds no saving control of its own), T04.02 (in progress; its toast Undo saves, so the main thread should pass the rule to its engineer or it becomes a follow-up), read-only tickets (T06.07, T09.x, T10.05, T12.06).

## 2026-10-26 · T05.02 code review follow-ups (tech lead)
- **Loading counts `00` (TR-012) and PageHeader Tab order (TR-013) go to the design system first**, because both are in its components (BoardColumn, PageHeader) and the handoff's keyboard path is the designer's. Port ticket T03.17 is queued as `blocked` until both answers (not sent: unreachable). Meanwhile T05.02 keeps its stopgap for the counts, and **QA step 9 accepts the current order** (crumb, CLAUDE.md link, Add task, Archive project); T03.17 restores the handoff order. Rejected: changing the AC to the current DOM order for good (it would contradict the handoff and WCAG 2.4.3's meaningful order without the designer's say). Drove it: accessibility and ownership of the design system.
- **CR05.02-01 → T05.05** (AC 8): refresh `useFolderFacts` after save, create and folder change. **CR05.02-02 confirmed:** T06.01 wires the header's Add task (its dialog submit uses `useCanSave`), T05.07 wires Archive project (button and confirm use `useCanSave`); both now say so in Scope. **CR05.02-03 → T05.07** (AC 8): an archived project's header has no actions; Unarchive is in the banner (handoff/screens/archived-project.md).
- **T04.02's Undo and `useCanSave` → new ticket T04.05**, after T04.02 and T04.03: Undo disabled with the reason while unreachable, Ctrl+Z does nothing then; View and Open stay enabled.

## 2026-11-01 · QA04.02-01: where focus goes after a toast closes (tech lead)
- **Sources checked:** product/components/molecules/Toast.md, product/screens/dialogs.md, handoff/screens/dialogs-and-toasts.md, handoff/components.md (Toast), handoff/design-spec.md, design/system/project/components/Toast/README.md. All say only "toasts never take focus"; none says where focus goes after a toast Juan Tabbed into closes. So it is a build-level accessibility rule, mine to set; TR-014 asks the ux-designer to record it (not sent: unreachable).
- **Decision:** the region remembers the element focus came from when it entered the region (`focusin` `relatedTarget`). When the toast holding focus leaves the DOM for any reason and focus is then on BODY (or a disconnected node), focus returns to that element if it is still connected, enabled and not inert or hidden; else `main#cc-main`; else the first `main`. An action that moves focus itself keeps it. Focus never goes into the next toast and never moves when it was not inside the removed toast.
- **Why:** WCAG 2.4.3 Focus Order (focus lost to BODY restarts the Tab order at the top), the standing T03.03 ruling that focus dropping to BODY after a control removes itself is blocking, and consistency with Dialog.md ("focus returns to the control that opened it") and the ModalLayer and BUG-033 fallback to `main#cc-main`. A toast has no opener, so "the element Juan came from" is the closest equivalent.
- **Rejected:** focus to the next toast (contradicts "never takes focus"); always `main#cc-main` (loses Juan's place); leaving it to the browser (BODY, the bug).
- **Landed in:** T04.02 Scope bullet, AC 9 to 13, test plan and QA steps 9 to 12. T04.02 stays in-progress, rounds 1. T13.02 already lists "focus lost after a toast action" as an exploration area and re-checks it.

## 2026-11-01 · T04.05: Toast action disabled while unreachable (tech lead)
- **Question (senior-engineer):** the design-system Toast cannot disable its action or give it a title, product Toast.md says "Disabled: n/a", and T04.05's Scope named only ToastRegion.tsx.
- **Sources:** handoff/screens/home.md "Server unreachable ... buttons that save are disabled with the reason"; product/screens/home.md "Actions that save are disabled"; CR04.03-01 (2026-10-26, every saving control uses `useCanSave`). Toast.md's "Disabled: n/a" describes the toast surface (it is never disabled as a whole); its action is a Button, which has a disabled state in the design system.
- **Decision:** Toast gains optional `actionDisabled?: boolean` and `actionTitle?: string`, passed to the action Button as native `disabled` and `title`; defaults change nothing for existing callers; no new CSS. ToastRegion sets them for Undo while `useCanSave()` is false. Ported first, because it implements an already-specified rule with an existing look; TR-015 asks the ux-designer to record it (not sent: unreachable). Not a question for Juan: no scope or look changes.
- **Rejected:** rendering the action outside Toast in ToastRegion (duplicates the molecule's markup and lets the two drift); waiting for the designer (the rule is already in the handoff).
- **Landed in:** T04.05 Scope, AC 4-5, tests, QA steps 5-6; status back to in-progress, rounds 0.

## 2026-11-01 · T05.03: the three server gaps (tech lead)
- **Question (senior-engineer, T05.03 blocked):** the ticket needs three server pieces it did not define: whether a folder has a CLAUDE.md, a PUT for CLAUDE.md, and the folder-pick route.
- **Sources:** product/screens/dialogs.md (New project), product/flows/add-project.md (Failures: "Writing CLAUDE.md fails → the project is created; warning toast"), handoff/screens/dialogs-and-toasts.md, handoff/open-items.md item 9, TR-003, ADR-008, REQUIREMENTS R-OS-61 and R-PROJ-6, plan/architecture.md API table, T05.01, T05.04, T05.05, T09.01, server/routes/folders.ts and projects.ts, server/store/commands (project.create answers `projects`).
- **1. CLAUDE.md check, approved option A:** `claudeMd: boolean` on the plain ok answer of `POST /api/folders/check` only (usedBy and notProject answers make the dialog refuse the folder anyway). A shared `hasClaudeMd` in new `server/projects/claudeMd.ts`, also used by the existing GET. Rejected B (a second call per check: two requests, two answers that can disagree). Security: the answer reveals only that a file exists in a folder the caller named, on the guarded localhost API; architecture's "no arbitrary read" line updated.
- **2. PUT claude-md, approved with additions:** create-only PUT `{text}`, max 1,000,000 UTF-8 bytes, flag `wx`, text exactly as given; 200 `{ok}`, 400, 404, 409 (exists), plus **422 `{error, reason}`** when the project's folder fails `resolveFolder` (R-OS-61: write only inside a validated folder) and 500 for other write errors; no process spawned. **How T05.05 builds on it:** same route and module; a PUT without `expectMtime` stays create-only (what Context's Create CLAUDE.md sends), a PUT with `expectMtime` overwrites with the mtime check and 409 `{diskText, mtime}`; T05.05 puts its line-ending rule inside `createClaudeMd` so both create paths write the same file. T05.05 now depends on T05.03.
- **3. folders/pick, approved with one addition:** unset → 501, `error` → 500, other → `{path}` (the dialog checks it), **plus `cancel` → `{cancelled:true}`**, the answer T05.04's picker gives on Cancel, so the dialog's Cancel handling is built and tested here and T05.04 only replaces the 501 branch. The env is read per request through an injected `env`.
- **Minor choices, approved:** "Choose a folder for the project." for an empty Folder and "Type the folder's full path." for `not-absolute` (assumed wording, TR-016 to the ux-designer, not sent); first 5 suggestions as full-path buttons, hidden when empty; one dialog provider in AppLayout behind `useNewProjectDialog()`, which T09.01 calls (T09.01 now depends on T05.03); no-spawn proven by a server unit test spying on `node:child_process` plus no `.git` in the folder. The archived-folder message's Unarchive runs `project.unarchive`, opens that board and toasts "Unarchived ‹project›" (product toast list).
- **Not for Juan:** no scope or look change; all three implement rules already in product/ and handoff/.
- **Landed in:** T05.03 Scope, AC 3 to 6 and 9 to 13, tests, QA steps (status back to in-progress, rounds 0); T05.05 (Scope line, depends on T05.03); T05.04 (Scope note); T09.01 (Scope note, depends on T05.03); T05.01 (log note); plan/architecture.md API table and security line.

## 2026-11-01 · CR06.02-02: vertical autoscroll while dragging (Juan)
- **Decision (Juan, via the coordinator):** add document-only vertical autoscroll while dragging a card in a lane taller than the window: the page scrolls when a card is held near the top or bottom edge; the lanes themselves do not autoscroll; sideways autoscroll stays as T06.02 built it.
- **Why a follow-up and not T06.02:** T06.02 is in QA and limited autoscroll to sideways-scrolling elements because dnd-kit's default scrolled the page when a card hung below the window, shifting measured slots so drops found nothing. Fixing that safely is its own change with its own tests; T06.02's status is untouched.
- **Landed in:** new T06.08 (E06, depends on T06.02, not parallel with T06.03 since both edit DragBoard.tsx). Its AC require a drop to land in the chosen slot after the page scrolls, no scroll at pick-up for a tall card, no lane scrolling, keyboard drag unchanged, and three green serial runs of the `@drag` suite. Traceability R-TASK-4 → T06.02, T06.08.

## 2026-11-01 · BUG-042: narrow autoscroll edge bands, folded into T06.08 (tech lead)
- **Source:** BUG-042 (QA on T06.02); the coordinator relayed that drag and drop is a hard requirement (memory, 2026-10-15) and 1400 px is a normal laptop width, so this is not a cosmetic bug.
- **Decision:** dnd-kit's default edge band (20 percent of the scroll container) is too deep: at 1280 to 1400 px it covers the last visible lane, and once T06.08 lets the document scroll vertically it would be 180 px on a 900 px window. Every autoscroll band is at most 64 px deep, on both axes, at every window size. Sideways autoscroll is kept (narrowed, not removed), so CR06.02-02's "sideways stays" holds in substance; this is a drop-correctness fix under R-TASK-5 (a). Expertise: frontend (dnd-kit `autoScroll.threshold` is a fraction, so it is computed from the board width and window height).
- **Landed in:** T06.08 (same `autoScroll` option in DragBoard.tsx, same `@drag` suite), new AC 8 to 13 with real-mouse tests at 1280, 1400 and 1800 px; size S to M. Not a new ticket: two tickets editing the same option would have to run one after the other anyway. Traceability R-TASK-5 → T06.02, T06.08.

## 2026-11-01 · QAT05.05-01: focus after a project tab switch; T05.05 follow-ups (tech lead)
- **1. QAT05.05-01 is T05.05's, blocking.** Sources: handoff/screens/project-context.md keyboard path "Header → Tabs → CLAUDE.md editor", project-board.md "… → Tabs → each card", handoff/components.md Tabs (links with `aria-current="page"`), the standing T03.03 ruling (focus dropping to BODY when the focused control unmounts is blocking) and QA04.02-01 above. The handoff names no focus target for a tab switch, but its keyboard path only holds if focus stays on the tab strip. T05.05 introduces the Context tab, extracted the shared ProjectHeader and owns the leave dialog's Discard navigation, so the fix is in its files. **Decision:** after switching between Board and Context of one project (click, Enter, or Discard in the leave dialog), focus is on the now-active tab link. Preferred build: a `projects/:id` layout route renders ProjectHeader once with an Outlet, so the strip never unmounts; fallback: the strip focuses its active link after a tab-to-tab navigation when focus is on BODY. No focus move on fresh loads or sidebar links (those keep `main#cc-main`). Expertise: frontend (React Router layout routes), accessibility (WCAG 2.4.3). Rejected: a separate app-wide route-change focus ticket with T05.05 passing (the broken path is on this ticket's own screen; other route changes are explored in T13.02). **Landed in:** T05.05 Scope, AC 9 to 12, tests, QA steps 11 and 12; status stays in-progress, rounds 2.
- **2. Confirmed:** the BUG-040 widening on T05.05 (ProjectHeader hides the CLAUDE.md tag and link while the folder is missing, on both tabs): bugs.md said to decide it with T05.05, the change is small and tested; now T05.05 AC 12. Also confirmed: T04.05's `ds.types.test.ts` Omit of `actionDisabled`/`actionTitle` (keeps every other Toast prop strictly compared); TR-015's port drops it (noted in requests.md).
- **3. CR05.05-03 (Back and navigation by code not guarded) gets its own ticket, T05.10.** product/screens/project-context.md asks before leaving "the tab or page" while dirty, and Back silently loses typed text. The fix needs a data router (`createBrowserRouter` + `useBlocker`), an app-shell change too large for a T05.05 round 3. Also in T13.02's Exploration focus (T13.02 now depends on T05.10).
- **4. T06.08 wording (CR06.08-01, -02):** AC 4, the test line and QA step 5 now say "one slot away" (the automated test moves up, since the slot below a hanging card is off screen); Evidence "Known behaviour" corrected: after the page has reached its end, holding still in the corner does not scroll sideways until the pointer moves. Accepted as is, not an AC. No code or status change.
- **5. Triage:** BUG-043 and BUG-044 (New project dialog, T05.03 done) → new T05.11 (agent, S, parallel); BUG-043 is fixed locally, never in `.cc-nav`.
- **6. T05.11 AC 2 (Folder width at 360 px).** Sources: handoff/screens/dialogs-and-toasts.md ("Below 768px the dialog is a bottom sheet"), handoff/design-spec.md (bottom sheets with controls filling the row), BUG-044 (expected: "wide enough to see and edit a path"). The 280 px figure was the plan's own, not the handoff's. **Decision:** AC 2 now asks the Folder input to match the Name input's edges (about 278 px with today's `ds` padding), with no bleed; the engineer's `-mx-1 md:mx-0` comes out. Rejected: (a) accept the bleed (field misaligned with Name, a negative-margin hack against the dialog's own padding); (c) a `ds` padding ticket (the sheet padding matches the handoff and serves every dialog; 2 px is not worth it). Expertise: frontend (Tailwind layout), design-system boundaries. Send-back does not count toward T05.11 `rounds:`.

## 2026-11-01 · T10.01: duplicate ClientNotes region names fixed now (TR-017)
- Source: T10.01 Evidence (senior-engineer), handoff/components.md (ClientNotes "Named by the client"), handoff/screens/weekly-sync-notes.md (Previous weeks show ClientNotes), T13.02 AC 6 (no axe exclusions on real routes).
- Decision: T10.01 AC 6. Optional `label` prop on the port's ClientNotes (default `client`); past weeks are named "‹client›, ‹week range›". ds.types.test omits `label` until the design system has it. TR-017 to the ux-designer, not sent.
- Rejected: page-level wrapper regions (axe landmark-unique still sees duplicate names); a documented exception (only `/__ds` has one); deferring to T13.02 (the test would hide a real failing state meanwhile).
- Expertise: frontend accessibility (ARIA region naming, axe), design-system boundaries.

## 2026-11-01 · Bug triage: BUG-041, BUG-045, BUG-046, BUG-047; TR-018
- Sources: `plan/bugs.md` (QA of T04.02, T06.08, T05.10), product/screens/project-context.md ("Unsaved changes and Juan leaves the tab or page" asks first), `src/features/claudeMd/ClaudeMdCard.tsx` on v1 (`onDirtyChange(changed)` vs caption `changed || creating`), this file 2026-11-01 item 4 (CR06.08-01 accepted), T06.03 code review CR06.03-01.
- BUG-041 won't fix: gallery-only, same ruling as BUG-033. BUG-045 won't fix: already accepted; a fix would drive dnd-kit's autoscroller by hand in the drag layer, a risk to the drag hard requirement for a pointer no hand holds perfectly still. BUG-046 won't fix: not a human action, no edits lost.
- BUG-047 raised to major and ticketed as T05.12 (agent, S, parallel): unsaved content the card labels "Unsaved changes" is dropped silently. Data loss is never minor.
- CR06.03-01 recorded as TR-018 (ux-designer, not sent): the design system's grip Space order blocks keyboard drag with a move menu; the port already fixed it.
- Expertise: frontend (React state, React Router blockers, dnd-kit autoscroll internals), quality (severity by user impact).

## 2026-11-01 · Bug triage BUG-048 to BUG-051, drag-test hardening (tech lead)
- BUG-048: ticket wording only; T07.08 browser step 3 corrected to `needs-input`. No ticket.
- BUG-049 + CR10.04-01: new T10.06 (agent, S, after T10.04). The system prompt goes by `--system-prompt-file` (temp file under the data dir, removed after the call) instead of argv, so neither quote doubling nor text saved before the 20,000 cap can pass the Windows ~32,000-character command line. Chosen over clipping on read (silently cuts Juan's text) and refusing on send (blocks the chat for text he already saved). Source: third-party CLI references list the flag as print-only; T10.06 starts by confirming it in `claude --help`.
- BUG-050: raised to major (silent loss of a user edit), new T06.10: flush the pending Due on unmount and `pagehide`; Escape still reverts. BUG-051 merged into T06.10 (same fields grid).
- Drag suite: new T06.09 (agent, S, tests only). The T06.08 autoscroll drops failed under load 4 times on 2026-11-01 because they release after fixed 150/300 ms waits; they will wait on scroll stability and the drag live region's "Moved to ..., position N of M" instead. No assertion may be removed or loosened; a load-dependent drag test would hide a real regression of a hard requirement.
- BUG-052 merged into T10.06 (same cause). BUG-053 merged into T10.05 (note line breaks shown and copied). BUG-039 (left untriaged since T05.02) merged into T05.07, which wires the header actions.
- T10.05 now depends on T10.04 (both change the Weekly page); avoids colliding branches.
- Expertise: local runtime (Windows command-line limits, child processes), AI engineering (Claude CLI flags), quality (sync points over wall-clock waits, severity by user impact).

## 2026-11-01 · QA05.06-01: disabled swatches show the reason (tech lead)
- **Ruling:** upheld. AC 6 and the CR04.03-01 rule put `title` = `CANNOT_SAVE_REASON` on each saving control; a swatch's own `title` (its colour name) wins over the wrapper's, so the reason never shows. The send-back counts (T05.06 rounds: 1): the ticket was right, the code missed it, and the component test read the wrapper.
- **Fix:** design-system port-first change, same pattern as TR-015/TR-017: Swatch optional `title` (tooltip only; accessible name stays the colour), SwatchGroup optional `disabledTitle` passed to every swatch while disabled; `ds.types.test.ts` Omits with a TR-019 comment; TR-019 to the ux-designer, not sent. The browser exposes the title as the swatch's accessible description, so no aria-describedby is needed.
- **Rejected:** (a) setting the title from a ref/DOM: React does not own it, so a re-render or a re-port can silently undo it and tests would pin a hack; (b) wrapper-only plus relaxed AC: breaks the one rule every other saving control (Segmented, Select, Toast action) already meets; passing the reason as Swatch `label` would rename every swatch to the reason.
- **BUG-054 (CR05.06-02)** merged into T05.06 as AC 7: refused colour / Background runs saves show their error under that control. Same file, ticket already reopened; cheaper than a new ticket.
- Expertise: frontend (accessible names vs descriptions, React attribute ownership), design-system port rules.

## 2026-11-02 · T10.06: `--system-prompt-file` confirmed as the transport (answer to senior-engineer)
- **Question:** `claude --help` (2.1.316) lists `--system-prompt-file` only inside the `--bare` text (`--system-prompt[-file]`); the ticket said stop if not listed.
- **Ruling:** proceed. The help text names it, and `claude -p --system-prompt-file /nonexistent/x.txt hi` fails with `System prompt file not found` (not `unknown option`), so the CLI parses and reads it. The ticket's first step becomes one manual live check with the real CLI (UTF-8 file, accents, quotes, emoji, 25,000 `"`), recorded in Evidence; the stub mirrors the real missing-file error and gains a reject switch; a rejected flag fails loudly with 'update Claude Code' (AC 6); UTF-8 round trip is AC 7.
- **Rejected:** argv fallback for short text (two transports, double the tests, same failure class when it overflows); `--append-system-prompt-file` (keeps Claude Code's default system prompt, breaking the lean preset R-NB-1 and ~1.9K-token budget); instructions in the user message or stdin (mixes Juan's rules with chat text, changes prompt semantics); capping or clipping (breaks the 2026-11-01 decision not to cut Juan's saved text).
- Expertise: AI engineering (Claude Code CLI flags, lean preset), backend (Windows command-line limits, temp-file lifecycle).

## 2026-11-02 · Housekeeping: BUG-055/056, CR10.05-01/02, e2e under load (tech lead)
- **BUG-055 → T10.07 (new, E10, S, parallel).** Startup sweep of `<dataDir>/tmp/prompt-*.txt` older than 60 s plus one more sweep 60 s later (no single-instance lock exists, so a fresh file may belong to another live server's call; the CLI reads it within seconds), and Juan's unanswered last message marked `failed` at startup (nothing is in flight then) so Try again works. Rejected: sweeping everything at startup (could break a second server's call); a lock file (larger change for a rare case).
- **BUG-056 merged into T10.07:** the Assistant's log lines carry an error kind and exit code, never CLI output; messages shown to Juan and `MAX_REASON_CHARS` unchanged. Cheaper than a separate ticket: same files, same review.
- **CR10.05-01 → TR-020** (ux-designer, not sent): `.cc-notes__text { white-space: pre-line; }` in `src/ds/styles/cc.css`, built as A.
- **CR10.05-02:** architecture.md module map: the week report is `shared/report.ts`, not `server/notebook/report.ts`.
- **Full-suite stability:** no new ticket. T01.14 already gives `CC_E2E_WORKERS`, 10 s expect and `test.slow()` for `/__ds` axe; on a 24-core machine Playwright's default is 12 workers, which is what overloads it. Rule added to plan/README.md ("Full verify under load"): `CC_E2E_WORKERS=2` when the machine is busy; a failure is load noise only if it is outside the change, passes alone with `--last-failed`, and is recorded; repeats become BUGs. No timeouts, retries or assertion changes. Revisit with a ticket only if failures recur with 2 workers.
- Expertise: backend (temp-file lifecycle, crash recovery), security (private text on disk and in logs), quality (Playwright worker scaling, flake policy).

## 2026-11-02 · Rulings T06.06, Juan's T10.03 and T05.06 decisions, BUG-057 to BUG-059 (tech lead)
- **T06.06 lane Add label:** "Add task to General tasks" confirmed. Source: handoff/components.md ("Add task to ‹project›"); BoardColumn's visible text is "Add task" and `addLabel` is its accessible name, so the handoff's "Add general task" fails WCAG 2.5.3 (axe `label-content-name-mismatch`). Ticket Scope, AC 6 and QA step 2 fixed; TR-025 asks the ux-designer to change handoff/screens/general-tasks.md.
- **T06.06 Claude tag and Open conversation on cards:** T08.02 scope (its Scope and AC 4), as T06.06's Out of scope already said. QA step 2 and the Scope line no longer expect them; AC 7 makes their absence explicit.
- **T10.03 receipt Undo while unreachable (Juan):** stays enabled in T10.03 (fails safely with a warning toast). Follow-up **T10.08** gates it with `useCanSave` through new ChatMessage `undoDisabled`/`undoTitle` (TR-022) and makes the `ds.types.test.ts` comments name TR-021 and TR-022. **TR-021** registers the T10.03 ChatPanel additions (sendDisabled, sendTitle, New message pill and scroll-follow, receipt-only ChatMessage), not sent.
- **T05.06 Change folder (Juan):** no leave guard on a half-typed form; Archive (already so in T05.07) and Delete project are disabled while it or other unsaved work is open. T05.08 (in progress) gains a Scope line and AC 7; the engineer is told.
- **BUG-057 + BUG-058 → T10.09** (one CSS ticket: `overflow-wrap: anywhere` on note text, bubble and receipt; code blocks keep their scroll). TR-023, not sent.
- **BUG-059 → T13.06 + T13.07, T13.02 AC 7.** Button/IconButton `disabledReason` (aria-disabled, focusable, described) first with Archive/Delete project, then every other call site (28 files today). Not folded into T13.02 alone: a component contract change plus 28 files is more than one sweep ticket. T13.02 now depends on T13.07. Assumed A pending TQ-005; TR-024, not sent.
- Expertise: frontend accessibility (WCAG 2.5.3, 1.4.10, ARIA disabled-control focusability, CSS overflow-wrap in flex items), ticket design (separating a design-system contract change from a mechanical migration).

## 2026-11-02 · Background runs and the Archive/Delete dialogs, T09.03 follow-ups, TQ-005, BUG-062 (tech lead)
- **CR05.08-01/02 (risk):** the Archive (T05.07, merged) and Delete (T05.08, in QA) dialogs say "N background runs stop", and nothing stops them until T07.09. **Today the claim cannot show:** no v1 screen starts a background run (only T07.05 adds one; `src/` has no caller of `/api/run`), so `archiveFacts` counts 0 and the sentence is left out. The risk starts the moment T07.05 merges. **Ruling:** move the bare kill into T07.05 (new Scope line and AC 8: `project.archive`/`project.delete` call `runs.stop` per live background run; a failed stop never fails the command), so no merged build ever shows a stop that does not happen; T07.09 keeps the task line, failure toasts, banner, unarchive Respond and Undo, and is next in lane A right after T07.05 (ahead of T07.06). T07.09 gained delete AC 6 to 8, Cancel AC 9 and one source for count and stops (AC 10). Rejected: (a) T07.09 next alone (it cannot start: T07.04 → T07.05 come first, and the window between T07.05 and T07.09 merging would be real); (b) a wording stop-gap ticket (changes product text for a sentence that cannot show today); (c) asking Juan (no money is at risk in any build he can run). Stays true only while no other path starts a background run before T07.05: the POC `/api/run` route has no caller in `src/`.
- **T09.03 re-run (QA05's question):** blocks T09.04 (its parser, all-day filter and ordering need real timed events, join links and offsets), not T09.05 directly (built on fixture cache data; it waits on T09.04 anyway). New T09.06 (agent: BUG-061 script fix plus `--repeat`) and T09.07 (with Juan: busy-day run, Haiku twice); T09.04 depends on T09.07. T09.03 Evidence corrected in place with a dated note (cache write 53K to 63K per call).
- **TQ-005 = A (Juan):** a disabled button stays reachable by Tab and reads its reason; no look change. T13.06, T13.07, T13.02 AC 7 and TR-024 stand as planned.
- **BUG-062 (QA note on T06.07):** the intended rule (DragBoard `settle()`, R-TASK-5(a)) is "below a card's centre lands below it", so "one slot above" is a bug, major until disproved (drag is a hard requirement). T06.11 reproduces first (real-mouse `@drag`, 10 repeats, two sizes, under load), fixes if it fails, closes as not reproduced if not.
- Expertise: backend (process lifecycle, command side effects that must not fail the write), AI engineering (CLI transcript duplication, prompt-cache cost), frontend (dnd-kit collision and stale layout after a lane hop), planning (closing a truthfulness gap by moving one line of scope earlier rather than reordering a chain).

## 2026-11-08 · T08.02: ChatPanel `typeWhileBusy` accepted (answer to senior-engineer)
- **Question:** ChatPanel disables its textarea while `busy`, but T08.02's Scope and AC 6 (2026-10-26, from the T08.01 review) need the text editable while "Claude is replying…". The engineer built option A: an optional `typeWhileBusy` prop.
- **Ruling:** accept A. Default off, so the handoff's ChatPanel state ("composer disabled") still holds for AssistantChat and every other caller; with it, only the textarea's `disabled` is lifted, and Send and Enter stay blocked because `cannotSend` includes `busy`. Keeping the textarea enabled also keeps focus in the composer (a disabled element drops focus to BODY), which the handoff's "Focus stays in the composer after sending" needs.
- **Rejected:** `busy` off plus `sendDisabled` (TR-021) with a hand-made busy line (duplicates ChatPanel's busy text and log, and gives a replying state the CANNOT_SAVE_REASON `title`); a composer outside ChatPanel (forks the component contract).
- **TR-026** (ux-designer, not sent) asks to record the prop and the state; the `ds.types.test.ts` Omit stays until then. The ticket's progress log carries the ruling and four checks for the code reviewer.
- **STATUS refresh:** T09.06 and T10.08 done and merged; T09.07 ready (with Juan); T13.06 ready (T05.08 merged); T05.04 in code review pending Juan's hand check; T06.11 in progress.
- Expertise: frontend (React controlled inputs, design-system contract compatibility), accessibility (focus retention, WCAG 2.4.3).

## 2026-11-08 · T06.11: AC 3 vs AC 5, one T06.08 drag test corrected (answer to senior-engineer)
- **Question:** with the centre rule applied in one lane (AC 3), T06.08 "BUG-042 slow drop near the bottom of the window does not scroll the page" fails: it releases 6 px below the target's top (above its centre) and expects the card below the target, which only held because of `arrayMove`.
- **Ruling: A.** The test encoded the bug; its purpose is autoscroll. AC 5 amended for that test only: release 8 px below the target's centre, everything else unchanged, the release point asserted to be inside the same bottom band, no-scroll and landing assertions word for word. Ticket unblocked (in-progress).
- **Rejected B** (arrayMove kept in one lane): in-lane upward reorder just below centre stays wrong, against AC 3, R-TASK-5(a) and the hard drag requirement.
- The one in-lane miss in 80 runs must be rerun and recorded before hand-off (AC 4: no hidden flake).
- Expertise: frontend (dnd-kit sortable reordering), quality (tests assert the rule, not past behaviour).

## 2026-11-08 · Spike T12.02 applied to the hooks plan (tech lead)
- **Source:** T12.02 Evidence and code review rounds 1 and 2 (TL-1 to TL-6, CRT12.02-03/04); Juan approved T12.02 and it is done (coordinator, 2026-11-08; separate QA skipped).
- **TL-1 resolved:** desktop Code sessions fire `SessionStart`, `UserPromptSubmit` and `Stop`; `session_id` = the record's `cliSessionId`, `cwd` = the record's `cwd`. R-CL-11 reworded: a hook event makes the record match happen at once; **a hook never links by folder alone** (new rule, tech lead: otherwise a terminal session in the same folder could take a desktop launch; the record appeared about 4 s before `SessionStart`, so the follower re-reads records on the event and retries 4 x 250 ms). Paths compared with the existing `sameFolder` (case, slash direction).
- **TL-2:** the script picks `{hook_event_name, session_id, cwd, transcript_path, notification_type, source}` and sends nothing else; `prompt` and `last_assistant_message` never leave Claude (R-OS-51). The endpoint picks the same fields and ignores unknown keys (never 400 for extras). ADR-009 amended; T12.04 AC 6, AC 10.
- **TL-3:** hooks reach running sessions on install and removal. The first event of any type from an unseen session is its start (T12.04 AC 7). Flow step 4 says otherwise: TR-027 to the product owner (not sent).
- **TL-4:** Git Bash parses the hook command. T12.03 builds it in `hookCommand()` with bash escaping of `$`, backticks and a backslash before them or before the closing quote, tests it through `bash -c` (AC 7), and keeps the spike's entry shape (`matcher: ""`, `timeout: 10`). Escaping chosen over refusing such paths, which would need new copy.
- **TL-5:** only `notification_type === "permission_prompt"` sets "Approve the step in Claude" (T12.04 AC 5, negative for other types). R-CL-27 states it.
- **TL-6:** events for sessions with no task are accepted (204) and only nudge (T12.04 AC 8; R-CL-27 note).
- **Open items carried:** desktop `Notification` is unobserved (the desktop session ran in `auto`): T12.04 QA step 8 with Juan if present, else T13.04's new hooks checklist line; the 45 s stall rule stays as fallback. Hook time with node start-up is unmeasured: T12.04 AC 9 (20 runs, p95 under 1 s, else stop and ask).
- Files: plan/adr/ADR-009-claude-code-hooks.md, plan/architecture.md (5.2, 5.6), REQUIREMENTS.md (R-CL-11, R-CL-27), T12.03, T12.04, T12.05 (exploration focus only), T13.04 (checklist, Covers), plan/traceability.md, plan/requests.md (TR-027). T13.02 unaffected (no hooks UI beyond T12.05, which it already sweeps).
- Expertise: AI engineering (Claude Code hook payloads, desktop session records), security (secrets and conversation text out of logs), backend (Git Bash quoting on Windows), quality (negative tests for each finding).


## 2026-11-08 · Plan refresh after today's merges; T07.05 review items, BUG-065/066/068, CR07.04-02, CR12.04-03 (tech lead)
- **STATUS rebuilt** from the ticket files: 118 tickets (T06.12 new), 99 done, 19 todo. Next up ordered for **one agent at a time** (Juan, 2026-11-08): T07.09 → T07.06 → T06.12 → T11.02, then T07.07 → T07.10 → T12.01 → T12.05 → T09.02 → T12.06 → T13.01 → T09.04 → T09.05 → T13.07 → T13.02 → T13.04 → T13.05. With Juan: T09.07 now; T13.03, T13.04, T13.05 later.
- **Failed background run → T07.07** (T07.05 code-review ruling): optional `TaskSession.failed {at, reason, exitCode}` set by `runs.ended` on a non-zero or signal exit when not stopped; reason from the stream's error result, else stderr, else "Claude exited with code N"; drawer line "Couldn't start Claude: ‹reason›". Destination assumed per **TQ-006 A** (open, non-blocking); Waiting copy TR-030. Additive field, no migration.
- **BUG-068 → T07.07, not T07.10:** T07.07 builds the failure line and edits the same start code (`startClaude.ts`); the rule is one surface and one live region per failure (dialog, else drawer line; one toast only from the Add task checkbox), matching start-task-with-claude.md ("inline under the banner").
- **Dead runs counted by Archive/Delete → T07.09 AC 11** (the main thread's assignment; the T07.05 log had said T07.07): the count belongs with T07.09's one-source rule (AC 10). Dead stored pids are cleared at server start; their card's destination stays T07.07/TQ-006.
- **BUG-066 → T12.05 AC 6:** new `REASON.shape` "settings file isn't in the format Claude Code uses"; the flow has no row for it, so the copy is the product owner's: TR-028 (not sent; built as suggested).
- **CR07.04-02 cut note → T07.07 AC 11:** "Cut to fit Claude desktop. The full details stay on the task."; product copy, TR-029 (not sent; built as suggested).
- **BUG-065 → new T06.12** (agent, S, depends on T06.11; T13.05 depends on it). Not T13.01 (waits on T09.02; budgets, not the drop rule) nor T13.02 (accessibility).
- **CR12.04-03 → T12.05 Scope and AC 7:** `noEventsSince` covers linked tasks only; no UI text may claim every session is watched. Flow wording TR-031 (not sent).
- **TR-027** recorded as accepted (option A) from product/decisions.md.
- Files: STATUS.md, requests.md, open-questions.md (TQ-006), bugs.md, traceability.md, T07.07, T07.09, T12.05, T13.05, new T06.12, E06 and E13 READMEs.
- Expertise: backend (child-process exit handling, pid reuse after restart), accessibility (one live region per message, WCAG 4.1.3), frontend (dnd-kit release against the resting layout), AI engineering (CLI error results in stream-json).

## 2026-11-09 · Housekeeping: bug and review-note triage, polish ticket T13.08, TR-032 to TR-034 (tech lead)

- **New T13.08 "Polish: small bugs and review notes"** (E13, agent, M, no dependencies, ready now; T13.05 now depends on it). One ticket for the cheap items, each a few lines: BUG-075 (failure line by status: Pending "Couldn't start Claude", Waiting "... Respond to continue.", any other "Claude stopped with an error: ‹reason›."; no server change, same rule as `shared/runs.ts` `failedStart`), BUG-076 / CR12.01-03 (Settings hash effect keys on the location key too), BUG-071 (`postCommand` 30 s timeout → unreachable), BUG-072 (Dialog `closeReason` → IconButton `disabledReason` while busy), BUG-060 (empty "No due date" line, copy assumed), plus hygiene CR07.10-01 (LF), CR07.10-02 and CR07.10-03 (comments), CR09.02-03 (format), CR12.01-02 (`rerender` test), CR13.01-02 and -03 (perf.spec.ts text). BUG-072 not folded into T13.07: T13.07's out-of-scope forbids new disabled states and it waits on T09.05 (Juan).
- **Closed:** BUG-063 (fixed in T08.02 round 2), BUG-074 (fixed in T07.07, a783212).
- **Deferred to T13.04 (with Juan, real CLI):** BUG-073 (failed reply moves the task to In progress; likely the stub writing the user line before failing) and CR07.07-02 (50-line poll page could leave a gap during a busy run). A failure there becomes its own bug ticket.
- **Won't fix, with reason:** CR07.07-01 (two tool-sentence tables; no user effect, share them when a new tool is added), CR07.07-03 (Waiting with a failure stays Waiting until a dashboard reply: intended under TQ-006 A, copy says "Respond to continue"), CR07.07-06 (order of two state updates; both orders correct), CR12.01-01 (native select cuts its label at 360 px; full text in the open list and the option name), CR12.05-02 (the "added its hooks" notice after Remove then Install is true), CR12.06-01 (future-dated calls count; accepted default, the fixture relies on it), CR12.06-02 (missing kind shows nothing, no crash). Already done: CR07.07-04 became BUG-075; CR07.07-05 was fixed in T07.07 by the `prepended` prop; CR13.01-01 corrected in T13.01 Evidence by the tech lead.
- **TR-032 (ux-designer, not sent):** ChatPanel `prepended`. Port: no ticket now, since the Omit can only go once the design system's index.d.ts has the prop; when the designer answers the open batch (TR-014 to TR-026, TR-032, TR-033) one E03 design-system sync ticket drops every listed Omit. **TR-033 (ux-designer, not sent):** Dialog `closeReason`. **TR-034 (product owner, not sent):** BUG-060 copy. **TR-030 amended** (not sent) with the BUG-075 wording.
- **T09.07:** the 2026-11-09 22:11 attempt returned 0 events (night); not counted, rerun on a workday in daytime.
- Files: bugs.md, requests.md, traceability.md, STATUS.md, new T13.08, T13.01 (Evidence correction), T13.04 (deferred checks), T13.05 (depends on T13.08), T09.07 (log), E13 README.
- Expertise: frontend (React Router location key for same-URL navigation, ChatPanel state), accessibility (focusable disabled controls, WCAG 2.4.3 and 4.1.2), backend/runtime (fetch timeouts with keepalive), AI engineering (CLI resume failures vs the fixture stub).

## 2026-11-09 · T09.07 done on a dry run by Juan's decision (tech lead)

- **Juan's decision (2026-11-09, late night):** a dry run is enough for T09.07; the pipeline continues. T09.07 marked done without code review or QA (no code, live check only).
- **What the dry run showed (Haiku, one call, three test events on 2026-11-10):** 3 events with exact titles in order, `start`/`end` as ISO 8601 with offset (`2026-11-10T10:00:00-06:00`), a join link from the conference data (Meet) and one from the description only, none for the event without a link, location in `meta`, one `list_events` call, 12.2 s, $0.0148, valid JSON.
- **Accepted risk:** Haiku only (no Sonnet/Opus comparison); test events, not a real busy day; no started-but-not-ended or cross-time-zone case; the repeat-call cache saving is not established (the 22:11 `--repeat 2` calls did different work), so the daily cost is known only without a saving: about $0.014 to $0.015 a call, $0.85 to $0.90 a day at 60 calls. The Sonnet/Opus and repeat-cost checks are optional and deferred to T13.04 or later if Juan wants.
- **T09.04 Scope and AC 7 to 10 updated:** parse with the offset and sort by instant; accept a non-Meet `https:` join link (it may come from the description); a response with no `list_events` tool call in the transcript is a failure, not an empty day (one retry, then stale with "The calendar was not checked"), because the 22:11 first call returned `[]` without calling the calendar.
- The three test events stay on Juan's calendar until he says to delete them.
- Files: T09.07 (status, Evidence, log), T09.04 (Scope, AC, test plan, log), STATUS.md.
- Expertise: AI engineering (model tool-use is not guaranteed; verify the tool call in the transcript before trusting an empty structured answer), backend (ISO 8601 offsets, URL scheme allow-list), cost estimation.

## 2026-11-10 · T13.07 unblocked: composites and form fields stay native disabled (tech lead)
- **Source:** senior-engineer's two questions in T13.07 Evidence (WIP 3fc324d); code check in the worktree: Swatch, Segmented, Menu items and the native form fields use native `disabled`, contrary to the ticket's Scope line.
- **Ruling (engineer's option B for both):** Swatch, Segmented and Menu items stay native `disabled` with their existing group-level reason (no keyboard-model or design-system contract change). The native form fields (drawer Details, Due date, status and project selects, Settings Terminal and Model selects, ProjectCard Name) stay native `disabled` and keep their `CANNOT_SAVE_REASON` title; the ConnectionBanner (`role="alert"`) gives the reason. AC 1 and AC 3 narrowed to Button, IconButton and design-system inner buttons; AC 6 added (fields and composites unchanged). T13.02 AC 7 narrowed to match and now confirms the banner announcement.
- **Why no Juan question:** TQ-005 = A is about buttons ("a disabled button stays reachable by Tab and reads its reason"). Fields have no action to press, and WCAG does not require disabled controls to be focusable. A focusable disabled radio or menu item would change arrow-key order, which the ticket forbids. No follow-up ticket: the remaining gap (a field's title is mouse-only) is covered by the banner.
- Files: T13.07 (Scope, AC 1, 3, 6, test plan, exploration, status), T13.02 (AC 7, log), STATUS.md.
- Expertise: frontend accessibility (ARIA composite widgets, native disabled semantics, WCAG 2.2 AA).

## 2026-11-11 · T13.02 done; CR13.02-03 docs only; verify flakes before release (tech lead)
- **Source:** T13.02 code review rounds 2 and 3 and QA round 1; merge 205e0d1 under Juan's standing approval; design/review/findings.md F-108.
- **CR13.02-03:** resolved by the ux-designer as docs only. Intended Home Tab order = visual order; handoff/screens/home.md lists it. No code change. A strict-order test goes into T13.05 (AC 4), the next agent-buildable work before release; it moves to a stability ticket if Juan approves one.
- **Flakes seen:** server/claude/runs.test.ts `adopt` (3 tests fail at the 5 s vitest timeout on v1 in the reviewer's run; passed in QA's run; earlier single timeouts in T06.12 and T09.02 Evidence). Cause from the code: these tests use the real `processStartTime`, which spawns PowerShell `Get-Process` per pid on Windows, slow under load. Playwright load flakes: T06.02 @drag "no drag while the server is unreachable" (drag.spec.ts:299) and T07.05 "Stop on a slow run" (more-options.spec.ts:151), both pass alone.
- **Proposal, not created (flagged to the main thread):** one small agent ticket T13.09 before T13.05, because T13.05 AC 1 needs a green `npm run verify` and a red verify on v1 hides real failures. Not created without Juan.
- Files: T13.02 (status, log), T13.05 (Scope, AC 4, test, log), STATUS.md.
- Expertise: quality (test stability, timeouts under load), Windows process APIs.

## 2026-11-18 · T13.09 test stability created (tech lead)
- **Source:** Juan's approval (2026-11-18, through the main thread) of the stability ticket proposed 2026-11-11.
- **Ticket:** T13.09 (agent, S, depends on T13.02 and T13.08, both done), before T13.05. Adopt tests in `server/claude/runs.test.ts` get a fake start-time lookup (the real `processStartTime` stays tested once in `server/host/processes.test.ts`); the T06.02 @drag unreachable test and T07.05 "Stop on a slow run" are fixed by waiting on observable state, with no retries, no global timeout change and no assertion removed; an app-code cause becomes a bug, not a widening. Done when three `npm run verify` runs in a row pass and @drag is green.
- **Moved:** the strict Home Tab-order test (CR13.02-03, F-108) from T13.05 AC 4 to T13.09 AC 6, as planned on 2026-11-11. T13.05 now depends on T13.09.
- **Recorded:** the F-108 doc edits by the ux-designer are on v1 as f98d263 (Juan approved). DQ-006 stays as is (assumed A), per Juan.
- Files: T13.09 (new), T13.05 (depends_on, Scope, AC, test plan, log), E13 README, STATUS.md, traceability.md.
- Expertise: quality (test isolation from slow OS calls, waiting on state rather than time), Windows process APIs.

## 2026-11-18 · T13.04 findings triaged: BUG-077 deferred, BUG-078 → T13.10; REQUIREMENTS notes (tech lead)
- **Source:** T13.04 Evidence (live run with Juan, 2026-11-18); code check of `server/claude/runs.ts` (`reply`) and `server/claude/follower.ts` (`transition`, `write`, `pendingLinks`); Juan's v2 decision (Electron, Claude sessions in the app, 2026-11-18, project memory).
- **BUG-077 (desktop records gone):** deferred to v2, no v1 code (assumed, pending TQ-008). The loop works through hooks (and the transcript-scan fallback); Respond's `claude://resume?session=<cli id>` fallback opened the same conversation. REQUIREMENTS.md: dated notes on R-OS-2 (records may be absent; "not installed" is then wrong), R-CL-11 (links through the hook or transcript scan with the CLI id only), R-CL-12 (the desktop id may never exist), R-CL-30 (Respond falls back to the resume link). Rules and IDs unchanged; no product rule changed, so no TR.
- **BUG-078 (bounce after a drawer reply):** ticket T13.10 (agent, S, depends on T13.09 because both touch `runs.test.ts`). Fix: `session.repliedAt` set by the reply; the follower ignores a transcript whose last activity is not newer. `manualMoveAt` not reused, because `failed` treats it as Juan's move (TQ-006 A). Before T13.05 only if Juan answers TQ-007 A.
- **At risk, accepted by Juan (2026-11-18):** not run with the real CLI: unregistered `claude:` handler → terminal fallback, BUG-073, CR07.07-02 (T13.04); real terminal-window focus (T13.03).
- Files: plan/bugs.md, T13.10 (new), T13.04 (log), E13 README, traceability.md, open-questions.md (TQ-007, TQ-008), REQUIREMENTS.md, STATUS.md.
- Expertise: AI engineering (Claude desktop and CLI session files, hooks, resume links), backend (follower polling race against a starting child process).

## 2026-11-18 · TQ-007 and TQ-008 answered (Juan, through the main thread)
- **TQ-007 = A:** T13.10 (BUG-078) goes before the release; order T13.09 → T13.10 → T13.05. T13.05 depends_on gains T13.10.
- **TQ-008 = A:** BUG-077 stays deferred to v2; Settings → Machine keeps "not installed" in v1; the REQUIREMENTS.md notes of the earlier entry stand. "Assumed, pending TQ-008" is now decided.
- Files: open-questions.md, bugs.md (BUG-077, BUG-078 triage lines), T13.05 (depends_on, log), T13.10 (log), E13 README, REQUIREMENTS.md (R-OS-2 note), STATUS.md.

## 2026-11-19 · T13.11 e2e flake hunt (tech lead, overnight run; Juan can override)
- Source: the main thread's assumption that T13.09 merged without its AC 8 (T13.09 "QA — round 1": six verify runs, 2 green, each red run a different single e2e test; 6 workers did not help).
- New ticket T13.11 (agent, M) before T13.05: T13.05 depends_on gains T13.11. Done when `npm run verify` is green three runs in a row; causes fixed, never retries, global timeouts or fewer workers. T12.04's token test first (2 of 6 runs; lead: a second writer or a non-atomic write of `data/hooks/config.json`).
- Small app-code fixes (one module, about 20 lines) are allowed inside T13.11 only with a unit test that fails first; anything larger becomes a BUG and its own ticket. Reason: unlike T13.09, some of these causes may be app defects (the token 403), and a one-session ticket should be able to close them.
- BUG-079 and BUG-080 merged into T13.11 (AC 3). Traceability: R-Q-2 and R-Q-6 add T13.11.
- v2 plan files stay on v1 until T13.05 (Juan's approval to start v2 early); `plan/STATUS.md` v2 line updated.
- Files: epics/E13-quality-release/T13.11-e2e-flake-hunt.md (new), T13.05 (depends_on, log), E13 README, bugs.md, traceability.md, STATUS.md.
