# Open items

| # | Item | Owner | Blocks the build? |
| --- | --- | --- | --- |
| 1 | Q-050 (decided A, 2026-10-19): a question toast waits behind any toast with an action | resolved | — |
| 2 | Q-051 (decided A, 2026-10-19): dots already in their state are steady when a page opens; only a change while open pulses | resolved | — |
| — | Q-046 to Q-049 and DQ-005 | Juan answered on 2026-10-19 (design/decisions.md) | closed |
| — | Archived Context tab; R-OS-24 note | drawn on 2026-10-19 | closed |
| 8 | Raw px values in bundle.css to map to tokens while porting (design-spec.md) | Tech lead | No |
| 9 | Browse opens the native Windows folder dialog (tech lead, TR-003). While it is open, Browse is `loading`. On close, focus returns to Browse and a picked path replaces the field. A failed start shows the Field error "Couldn't open the folder picker. Type or paste the folder path instead." | Tech lead (agreed with designer) | No |
| 12 | Windows notifications row in Settings → Claude (TR-002/TR-003): On; Off with "Turn on notifications"; Blocked with how to fix it; caption "Shown while Command Center is open in a browser tab." The product owner accepted TR-002; drawn on the Settings artboard (canvas 1792466428-2036). The button label is "Turn on notifications" (CR-016 accepted; settings.md matches). | done | No |
| 10 | `:has()` draws the card's focus ring; if unsupported, put the ring on the title button | Tech lead | No |
| 11 | Deep links (`epitaxy`, `resume?session`, `code/new`) are undocumented (R-CL-43); the fallback copy is designed | Tech lead | No |

## Stale lines in SPEC.md and REQUIREMENTS.md
These contradict `product/decisions.md`, which wins. Not edited here; the owner is Juan or the product owner. They block nothing as long as the build follows product/, but they should be fixed before anyone reads them as current.

| File, line | Says | Decided instead |
| --- | --- | --- |
| SPEC.md 32 | Task has `owner ('human' \| 'claude')` | No owner (2026-10-16) |
| SPEC.md 60 to 69 "Claude and Git" | Branch, worktree, PR, Merge, Ask Claude to fix | LATER (Q-002) |
| SPEC.md 73 to 74 | Archiving hides "the PR card" | No PR card |
| SPEC.md 78 to 79 | Archiving "pauses" sessions; "Open PRs stay open" | Background runs stop; desktop conversations keep running (Q-008) |
| SPEC.md 146, 153 | "Waiting for human" | "Waiting for you" |
| SPEC.md 148 | Polling every ~15 s; "Claude-owned tasks" | Every 3 s (R-CL-20); no owner |
| SPEC.md 158, 171 | Human-owned tasks; owner filter | No owner |
| SPEC.md 170 | Dropping on In progress opens Run with Claude | It just moves (R-CL-1) |
| SPEC.md 177 to 180 | "Run task with Claude" button | Removed; More options in the drawer (Q-001) |
| SPEC.md 193 | Open/resume a session is "Open later" | In v1 (R-CL-30, R-CL-31) |
| SPEC.md 57, REQUIREMENTS.md R-PROJ-3 | "closed" / "Closing" | Archive / Unarchive |
| REQUIREMENTS.md R-RUN-2 | Refuse state-changing requests without Origin | Written exception for the hook endpoint (Q-042) |
| REQUIREMENTS.md R-DATA-1, R-DATA-2 | Writes nothing outside data/ and CLAUDE.md; never writes Claude's files | Exception: Command Center's own hook entries in Claude Code's settings.json, plus its backup (Q-042) |
| REQUIREMENTS.md R-RUN-5, R-OS-3 | Starts and looks up `git`, `gh` | Not in v1 (Q-002) |
| REQUIREMENTS.md R-TASK-5(f) | PR merge on drop into Done | LATER (Q-002) |
| REQUIREMENTS.md R-CL-1 | Branch, worktree, PR behind More options | Only prompt and Runs in (Q-002) |
| REQUIREMENTS.md R-CL-5 | 15-minute give-up back to Pending | Never times out; Try again after 2 min; moving out of In progress cancels (Q-024, Q-043) |
| REQUIREMENTS.md R-CL-7 | MUST: branch choice | LATER (Q-002) |
| REQUIREMENTS.md R-CL-13, R-CL-14, R-CL-15 | MUST/SHOULD: link, unlink, unlinked sessions | LATER (Q-031) |
| REQUIREMENTS.md R-CL-27 | SHOULD, opt-in | MUST, installed automatically on first run (Q-042, Q-044) |
| REQUIREMENTS.md R-CL-40 | Mode "chosen per project" | Default always Accept edits; "Allow commands" per project (Q-045) |
| REQUIREMENTS.md R-CL-30 | "highlighted as Respond … background → drawer" | Unchanged, but Home shows one button (Q-003) |
| REQUIREMENTS.md R-GIT-1 to R-GIT-6 | MUST | LATER (Q-002) |
| REQUIREMENTS.md R-CMD-1 | Actions: add task, start Claude, note, open project | Full set: also talk to Claude about, open a page, move a task (Q-020) |
| REQUIREMENTS.md Check 5.x, lines 217 and 221 | "Run with Claude", "Link a session" | More options; linking is LATER |
| REQUIREMENTS.md Open decisions 1, 2, 6 | Undecided | Decided: Q-042, Q-041/Q-045, Q-024 |

| 13 | The canvas's own copy of the design system (`ds/cc` in the canvas) still has the pre-TR-005 bundle; the design system itself (`1792945762-258b`) is current. Republishing the canvas was refused five times with "You haven't viewed the latest version of this artifact". Only affects the accessible names of mocked DueRow, NavItem, Tabs and CommandTrigger on the canvas. | Designer (next session) | No |
