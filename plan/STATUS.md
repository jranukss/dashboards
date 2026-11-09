# Status

2026-11-08 · 118 tickets in 13 epics · todo 18 · in-progress 0 · in-code-review 1 · in-qa 0 · in-review 0 · blocked 0 · done 99 · open bugs 2

Pipeline: todo → in-progress (senior-engineer) → in-code-review (code-reviewer) → in-qa (qa-engineer) → in-review (Juan) → done. Rules in `README.md`. The ticket files are the source of truth; rebuild this file from their `status:` lines when they disagree. **Only the tech lead edits the header, Next up and Bugs; other roles change only their own ticket's lines** (README, "STATUS.md has one writer for counts").

v1 after today's merges (T09.06, T10.08, T05.04, T08.02, T13.06, T12.02, T06.11, T07.04, T12.03, T12.04, T07.05, BUG-067): full `npm run verify` clean, 490 e2e.

## Next up (dependencies all done)
**One agent at a time** (Juan, 2026-11-08): one ticket moves through the pipeline at once, in this order. `parallel: true` no longer means "start alongside"; it only says the ticket shares no files.

Agent-ready now, in order:
1. [T07.09](epics/E07-claude-sessions/T07.09-archive-delete-stop-runs.md) Archive and Delete stop runs · in-qa (code review passed 2026-11-08) · first by the 2026-11-02 ruling (T07.05 → T07.09 → T07.06); now also AC 11: runs that died with an earlier server are not counted or stopped (T07.05 QA saw "4 background runs stop" with one process)
2. [T07.06](epics/E07-claude-sessions/T07.06-respond-and-open.md) Respond and open · in-qa (code review passed round 2 2026-11-09, code 4a808cc) · unlocks T07.07, T07.10, T09.02 and T13.03 (with Juan)
3. [T06.12](epics/E06-tasks-boards/T06.12-in-lane-drop-under-load.md) In-lane drop under load (BUG-065) · QA passed 2026-11-09 (code d4ac81f), approved by Juan (standing approval), merged; release blocker (T13.05 depends on it); small, drag only
4. [T11.02](epics/E11-command-bar/T11.02-command-bar-ui.md) Command bar UI · QA passed 2026-11-09 (code ba121d1), approved by Juan (standing approval), merged · gates T13.07, T13.02

Then, as each unblocks (single-agent order): T07.07 (after T07.06) → T07.10 → T12.01 → T12.05 → T09.02 → T12.06 → T13.01 → T09.04 → T09.05 (both after T09.07) → T13.07 → T13.02 → T13.04 (with Juan) → T13.05 (with Juan).

Needs Juan:
- [T09.07](epics/E09-home/T09.07-calendar-busy-day-rerun.md) Calendar rerun on a workday with timed meetings and join links · ready now, any day Juan has such meetings · gates T09.04 → T09.05 → T13.07 / T13.02 (on the critical path)
- [T13.03](epics/E13-quality-release/T13.03-terminal-window-focus.md) Terminal window focus · after T07.06 (item 2 above)
- [T13.04](epics/E13-quality-release/T13.04-end-to-end-real-claude.md) End to end with real Claude · after T07.10, T12.05, T09.02; includes the desktop permission `Notification` check from T12.02
- [T13.05](epics/E13-quality-release/T13.05-release-and-cleanup.md) Release and cleanup · last (T13.01, T13.02, T13.04, T06.12)

Lanes (files each touches; with one agent they only matter for merge conflicts):
- Lane A, drawer and runs: T07.09 → T07.06 → T07.07 → T07.10 (serial: the drawer, `server/claude/runs.ts`, `startClaude.ts`).
- Lane B, boards: T06.12 (DragBoard.tsx only).
- Lane C, Home: T09.02 (after T07.06), T09.04 → T09.05 (after T09.07).
- Lane D, command bar: T11.02.
- Lane E, settings and hooks: T12.01 (after T07.10) → T12.05, T12.06.
- Lane F, release: T13.01, T13.07, T13.02, T13.03, T13.04, T13.05.

At risk:
- Juan's time is the critical path: T09.07 needs a workday with timed meetings; T09.04, T09.05, T13.07, T13.02 and the release wait on it. Run it the first such day.
- Background run failures (T07.05 review): a run that exits with an error on its own, or died with an earlier server, leaves its task In progress. T07.09 AC 11 fixes the dialog counts; T07.07 adds `session.failed` and the reason line, with the destination assumed per TQ-006 (open, non-blocking). T07.07 is now large: it says to stop and ask for a split if the failure work does not fit.
- BUG-065 (drag, load-only miss) must be fixed before release: T06.12.
- Product copy waiting on the product owner (unreachable, not sent): TR-028 (BUG-066 shape reason), TR-029 (cut note), TR-030 (failed-run line), TR-031 (hooks no-events scope). Tickets build the suggested copy; a later answer is a one-string change.
- T13.07 waits on several tickets and lands late; T13.02 waits on it.

## In progress (senior-engineer)
- [T07.07](epics/E07-claude-sessions/T07.07-drawer-conversation-and-live-banner.md) Drawer conversation and live banner · QA failed round 2 (2026-11-09): QA07.07-02, the "New message" pill does not show when new tool steps repeat the last one (QA07.07-01 and BUG-074 fixed). Bugs logged: BUG-075 (round 1).

## In code review (code-reviewer)
- None.

## In QA (qa-engineer)
- None.

## Waiting for Juan
In review (approve, then the main thread merges `ticket/<id>` into `v1`):

Questions and requests:
- Open questions: TQ-006 (non-blocking: where a task goes when its background run ends with an error; planned with A). TQ-001 to TQ-005 answered.
- TR-027: accepted (option A) by the product owner (product/decisions.md).
- Not sent (product owner unreachable, 2026-11-08): TR-028, TR-029, TR-030, TR-031 (text in `requests.md`).
- TR-011, TR-012, TR-013: accepted 2026-10-26; ported by T03.17. TR-008, TR-009, TR-010: accepted 2026-10-26; ported by T03.16 and T03.15.
- Not sent (ux-designer unreachable; text in `requests.md`): TR-014 to TR-026 (each ticket built option A).
- Tickets that need Juan present (mode `with Juan`): ready now T09.07; later T13.03, T13.04, T13.05.

## Blocked
- None.

## Bugs
- Open: 2 (BUG-060, cosmetic, needs a product-owner wording decision; BUG-063, drawer caption missing beside Open a copy in Claude, from T08.02 QA, not yet triaged; see `bugs.md`).
- Ticketed today: BUG-065 (T06.12, new; fix before release), BUG-066 (T12.05 AC 6; copy TR-028), BUG-068 (T07.07 AC 10). Fixed: BUG-067 (test race, merged), BUG-064 (T07.04).
- Ticketed earlier: BUG-062 (T06.11, done), BUG-061 (T09.06), BUG-057 (T10.09), BUG-058 (T10.09), BUG-059 (T13.06, T13.07; T13.02 AC 7), BUG-055 (T10.07), BUG-050 (T06.10), BUG-049 (T10.06), BUG-052 (T10.06), BUG-047 (T05.12), BUG-043 (T05.11), BUG-044 (T05.11), BUG-042 (T06.08), BUG-002 (T01.11), BUG-004 (T01.11), BUG-005 (T01.12), BUG-006 (T01.12), BUG-007 (T04.01), BUG-008 (T07.11), BUG-009 (T01.11), BUG-011 (T01.11), BUG-012 (T02.10), BUG-013 (T02.10), BUG-015 (T07.11), BUG-016 (T07.11), BUG-017 (T03.15), BUG-020 (T02.11), BUG-021 (T02.11), BUG-022 (T05.09), BUG-024 (T07.11), BUG-026 (T03.15), BUG-027 (T03.16), BUG-028 (T03.16), BUG-032 (T02.12), BUG-035 (T04.04), BUG-036 (T04.04), BUG-037 (T04.04).
- Merged into a ticket: BUG-056 (T10.07), BUG-051 (T06.10), BUG-053 (T10.05), BUG-039 (T05.07), BUG-040 (T05.05), BUG-003 (T01.11), BUG-010 (T04.01), BUG-023 (T06.01), BUG-025 (T04.01), BUG-029 (T08.03), BUG-030 (T08.03), BUG-033 (T06.05), BUG-038 (T01.14).
- Fixed in the plan: BUG-048 (T07.08 ticket text). Fixed: BUG-018 (T03.13), BUG-019 (T02.09). Won't fix: BUG-001, BUG-014, BUG-031, BUG-034, BUG-041 (gallery only), BUG-045 (accepted autoscroll behaviour), BUG-046 (not a human action, nothing lost).

## E01 · Foundations: tooling and local runtime

| Ticket | Title | Status | Rounds | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| [T01.01](epics/E01-foundations-runtime/T01.01-test-tooling.md) | Test and verify tooling | done | 1 | — | 2026-10-19 |
| [T01.02](epics/E01-foundations-runtime/T01.02-server-split.md) | One request handler for dev and `npm start` | done | 0 | T01.01 | 2026-10-20 |
| [T01.03](epics/E01-foundations-runtime/T01.03-request-guard.md) | Localhost request guard and JSON bodies | done | 0 | T01.02 | 2026-10-20 |
| [T01.04](epics/E01-foundations-runtime/T01.04-host-paths-and-machine-report.md) | Where Claude lives: paths, executables and the machine report | done | 1 | T01.02 | 2026-10-20 |
| [T01.05](epics/E01-foundations-runtime/T01.05-resolve-folder-and-files.md) | Folder validation and safe file helpers | done | 0 | T01.02 | 2026-10-20 |
| [T01.06](epics/E01-foundations-runtime/T01.06-opener-terminal-processes.md) | Opening URLs, folders and terminals; starting processes | done | 1 | T01.04, T01.05 | 2026-10-25 |
| [T01.07](epics/E01-foundations-runtime/T01.07-fixtures-and-stub-claude.md) | Fixture Claude folders and a stub `claude` for tests | done | 0 | T01.01, T01.04 | 2026-10-20 |
| [T01.08](epics/E01-foundations-runtime/T01.08-claude-cli-helper.md) | One helper for `claude -p` calls, with timeouts and a cost log | done | 1 | T01.06, T01.07 | 2026-10-25 |
| [T01.09](epics/E01-foundations-runtime/T01.09-atomic-write-retry-budget.md) | Atomic-write retry budget and host test fixes (green npm test on Windows) | done | 0 | T01.05 | 2026-10-20 |
| [T01.10](epics/E01-foundations-runtime/T01.10-perf-tests-out-of-npm-test.md) | Timing budgets run in `npm run perf`, not in `npm test` | done | 0 | T01.01 | 2026-10-21 |
| [T01.11](epics/E01-foundations-runtime/T01.11-tooling-hygiene.md) | Tooling hygiene: shots stays on localhost, sandbox folders under test-results, real DST and median in tests | done | 0 | T05.09 | 2026-10-26 |
| [T01.12](epics/E01-foundations-runtime/T01.12-npm-start-robustness.md) | `npm start` survives a vanished static file and refuses a bad CC_PORT clearly | done | 0 | — | 2026-10-26 |
| [T01.13](epics/E01-foundations-runtime/T01.13-windows-test-flakiness.md) | Steady test runs on a busy Windows machine: perf re-measure on a miss, cleanup retries, process-test timeouts | done | 0 | T01.11 | 2026-10-27 |
| [T01.14](epics/E01-foundations-runtime/T01.14-e2e-under-load.md) | End-to-end tests stay green while other worktrees are busy: worker count, slow axe specs, no fixed waits | done | 1 | T01.13 | 2026-11-01 |

## E02 · Data: the store, commands and live updates

| Ticket | Title | Status | Rounds | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| [T02.01](epics/E02-data-store/T02.01-shared-model.md) | Shared model types and pure helpers | done | 1 | T01.01 | 2026-10-20 |
| [T02.02](epics/E02-data-store/T02.02-store-engine.md) | The store: load, persist, watch, back up | done | 1 | T02.01, T01.03, T01.05 | 2026-10-21 |
| [T02.03](epics/E02-data-store/T02.03-migrations-and-poc-import.md) | Migrations, and importing the POC's data | done | 0 | T02.02, T01.07 | 2026-10-21 |
| [T02.04](epics/E02-data-store/T02.04-task-commands.md) | Task commands with conflict checks | done | 1 | T02.02 | 2026-10-21 |
| [T02.05](epics/E02-data-store/T02.05-project-notebook-settings-commands.md) | Project, notebook and settings commands | done | 0 | T02.04 | 2026-10-25 |
| [T02.06](epics/E02-data-store/T02.06-sse-and-client-cache.md) | Live updates and the client data cache | done | 2 | T02.05 | 2026-10-25 |
| [T02.07](epics/E02-data-store/T02.07-selectors-and-counts.md) | Counts and selectors that agree everywhere | done | 0 | T02.01 | 2026-10-20 |
| [T02.08](epics/E02-data-store/T02.08-fixture-stores.md) | Named fixture stores for the engineer and QA | done | 0 | T02.03, T01.07 | 2026-10-25 |
| [T02.09](epics/E02-data-store/T02.09-undo-delete-into-archived.md) | Undo of a task delete works even if its project was archived meanwhile | done | 0 | T02.05 | 2026-10-25 |
| [T02.10](epics/E02-data-store/T02.10-store-file-robustness.md) | The store opens a file saved with a BOM and cleans up temp files left by a killed save | done | 0 | — | 2026-10-26 |
| [T02.11](epics/E02-data-store/T02.11-pending-delete-edge-cases.md) | Pending project deletes keep task ids unique and `deletedFolders` honest | done | 0 | T02.12 | 2026-10-27 |
| [T02.12](epics/E02-data-store/T02.12-stale-temp-locked-file.md) | A locked stale temp file never stops backups from being pruned | done | 0 | T02.10 | 2026-10-27 |

## E03 · Design system port

| Ticket | Title | Status | Rounds | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| [T03.01](epics/E03-design-system-port/T03.01-tokens-styles-fonts-theme.md) | Tokens, styles, fonts and theme | done | 0 | T01.01 | 2026-10-20 |
| [T03.02](epics/E03-design-system-port/T03.02-atoms-1.md) | Atoms: Icon, Button, IconButton, StatusBadge, Tag, ColorDot, LiveDot, Kbd | done | 1 | T03.01 | 2026-10-20 |
| [T03.03](epics/E03-design-system-port/T03.03-atoms-2.md) | Atoms: TextInput, TextArea, Select, Swatch, DateInput, Skeleton | done | 2 | T03.01 | 2026-10-21 |
| [T03.04](epics/E03-design-system-port/T03.04-molecules-1.md) | Molecules: Field, Segmented, SwatchGroup, Combobox, Menu, Tabs, NavItem | done | 0 | T03.02, T03.03 | 2026-10-21 |
| [T03.05](epics/E03-design-system-port/T03.05-molecules-2.md) | Molecules: StatTile, StatusBar, MeetingRow, DueRow, EmptyState, CommandTrigger | done | 0 | T03.04 | 2026-10-25 |
| [T03.06](epics/E03-design-system-port/T03.06-molecules-3.md) | Molecules: TaskCard, ChatMessage, Toast | done | 0 | T03.04 | 2026-10-25 |
| [T03.07](epics/E03-design-system-port/T03.07-organisms-1.md) | Organisms: Sidebar, PageHeader, ProjectCard, Banner | done | 0 | T03.05 | 2026-10-26 |
| [T03.08](epics/E03-design-system-port/T03.08-organisms-board.md) | Organisms: BoardColumn and Board | done | 0 | T03.06, T03.12 | 2026-10-26 |
| [T03.09](epics/E03-design-system-port/T03.09-organisms-panels.md) | Organisms: AgendaPanel, AttentionPanel, ClaudeWorkingPanel, ChatPanel, ClientNotes | done | 1 | T03.05, T03.06 | 2026-10-26 |
| [T03.10](epics/E03-design-system-port/T03.10-organisms-overlays-shell.md) | Organisms and template: Dialog, Drawer, AppShell | done | 1 | T03.07 | 2026-10-26 |
| [T03.11](epics/E03-design-system-port/T03.11-label-in-name-navitem-tabs.md) | Label in Name for NavItem and Tabs (design system 1792945762-258b) | done | 0 | T03.05 | 2026-10-25 |
| [T03.12](epics/E03-design-system-port/T03.12-menu-placement.md) | Menu placement: render outside clipping ancestors, flip and stay inside the viewport | done | 0 | T03.06 | 2026-10-26 |
| [T03.13](epics/E03-design-system-port/T03.13-tr006-atoms-and-forms.md) | Port TR-006 fixes: Tag, Button, Swatch, Select, DateInput, Segmented, Field/Combobox | done | 0 | T03.03, T03.04 | 2026-10-25 |
| [T03.14](epics/E03-design-system-port/T03.14-tr006-rows-cards-chat.md) | Port TR-006 fixes: DueRow, MeetingRow, TaskCard, ChatMessage | done | 0 | T03.05, T03.06 | 2026-10-26 |
| [T03.15](epics/E03-design-system-port/T03.15-qa-fixes-combobox-chatpanel.md) | Port fixes from QA: Combobox list is not a tab stop; ChatPanel ignores the Enter that ends an IME composition | done | 0 | — | 2026-10-26 |
| [T03.16](epics/E03-design-system-port/T03.16-tr008-tr009-chatmessage-attentionpanel.md) | Port TR-008 and TR-009: "Your message with code" and no AttentionPanel aside while loading | done | 0 | — | 2026-10-26 |
| [T03.17](epics/E03-design-system-port/T03.17-tr012-tr013-boardcolumn-pageheader.md) | Port TR-012 and TR-013: no lane counts while loading; PageHeader actions before meta in the Tab order | done | 0 | T05.02 | 2026-11-01 |

## E04 · App shell, navigation and toasts

| Ticket | Title | Status | Rounds | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| [T04.01](epics/E04-app-shell/T04.01-shell-router-sidebar.md) | App shell, routes and the live sidebar; prototype UI removed | done | 1 | T02.06, T02.07, T02.08, T03.07, T03.10 | 2026-10-27 |
| [T04.02](epics/E04-app-shell/T04.02-toast-system.md) | Toasts: one region, the queue rules and Ctrl+Z Undo | done | 1 | T04.01, T03.06, T02.09 | 2026-11-01 |
| [T04.03](epics/E04-app-shell/T04.03-server-unreachable.md) | Server-unreachable banner and disabled saving | done | 0 | T04.01 | 2026-10-27 |
| [T04.04](epics/E04-app-shell/T04.04-shell-nav-fixes.md) | Shell fixes: scrim close returns focus to Menu, same-page links add no history, unknown URLs mark no row | done | 0 | T04.01 | 2026-11-01 |
| [T04.05](epics/E04-app-shell/T04.05-undo-toast-cansave.md) | The Undo toast and Ctrl+Z wait while the server is unreachable | done | 0 | T04.02, T04.03 | 2026-11-01 |

## E05 · Projects: import, board page, Context tab, archive and delete

| Ticket | Title | Status | Rounds | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| [T05.01](epics/E05-projects/T05.01-project-import.md) | Import projects from the folders Claude has worked in | done | 1 | T02.05, T01.07 | 2026-10-26 |
| [T05.02](epics/E05-projects/T05.02-project-board-page.md) | Project board page (without drag yet) | done | 0 | T04.01, T03.08, T05.01 | 2026-10-27 |
| [T05.03](epics/E05-projects/T05.03-new-project-dialog.md) | New project dialog | done | 0 | T05.01, T05.09, T04.02, T03.10, T04.03 | 2026-11-01 |
| [T05.04](epics/E05-projects/T05.04-native-folder-picker.md) | Native Windows folder dialog for Browse | done | 0 | T05.03 | 2026-11-08 |
| [T05.05](epics/E05-projects/T05.05-claude-md-editor.md) | Context tab: the CLAUDE.md editor | done | 2 | T05.02, T04.02, T04.03, T05.03 | 2026-11-01 |
| [T05.06](epics/E05-projects/T05.06-context-side-cards.md) | Context tab: Folder, Project and Background runs cards | done | 1 | T05.05, T01.06, T04.03 | 2026-11-02 |
| [T05.07](epics/E05-projects/T05.07-archive-unarchive.md) | Archive and unarchive a project | done | 1 | T05.06, T04.03 | 2026-11-02 |
| [T05.08](epics/E05-projects/T05.08-delete-project.md) | Delete a project with Undo | done | 0 | T05.06, T04.03 | 2026-11-02 |
| [T05.09](epics/E05-projects/T05.09-data-folder-never-a-project.md) | The app's data folder is never a project, in any spelling, on every path (BUG-022) | done | 0 | T05.01 | 2026-10-26 |
| [T05.10](epics/E05-projects/T05.10-leave-guard-back-and-commands.md) | The CLAUDE.md leave guard also stops browser Back and in-app navigation by code | done | 1 | T05.05 | 2026-11-01 |
| [T05.11](epics/E05-projects/T05.11-new-project-dialog-polish.md) | New project dialog: mono suggestion paths and a full-width Folder field at 360 px (BUG-043, BUG-044) | done | 0 | T05.03 | 2026-11-01 |
| [T05.12](epics/E05-projects/T05.12-guard-new-claude-md.md) | A just-created CLAUDE.md (the template, not yet saved) is guarded like any unsaved edit (BUG-047) | done | 0 | T05.10 | 2026-11-01 |
| [BUG-069](epics/E05-projects/BUG-069-focus-and-escape-after-archive.md) | Focus lands on the page after Archive, Unarchive and Delete; dialogs wait while the command runs (BUG-069, BUG-070) | done | 0 | T07.09 | 2026-11-08 |

## E06 · Tasks and boards: add, drag, move, drawer, General tasks, Due dates

| Ticket | Title | Status | Rounds | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| [T06.01](epics/E06-tasks-boards/T06.01-add-task-dialog.md) | Add task dialog | done | 0 | T05.02, T04.02, T04.03 | 2026-11-01 |
| [T06.02](epics/E06-tasks-boards/T06.02-drag-layer.md) | Drag and drop on boards (hard requirement) | done | 1 | T05.02, T02.04, T03.12, T04.03 | 2026-11-01 |
| [T06.03](epics/E06-tasks-boards/T06.03-grip-move-menu.md) | Move menu on the card grip | done | 0 | T06.02, T04.03 | 2026-11-01 |
| [T06.04](epics/E06-tasks-boards/T06.04-task-drawer-shell.md) | Task drawer: header, title, details and fields | done | 0 | T06.01, T04.03 | 2026-11-01 |
| [T06.05](epics/E06-tasks-boards/T06.05-drawer-history-delete.md) | Task drawer: History and Delete task with Undo | done | 1 | T06.04, T04.03 | 2026-11-02 |
| [T06.06](epics/E06-tasks-boards/T06.06-general-tasks-page.md) | General tasks page | done | 1 | T06.02, T06.04, T04.03 | 2026-11-02 |
| [T06.07](epics/E06-tasks-boards/T06.07-due-dates-page.md) | Due dates page | done | 0 | T06.04, T02.07 | 2026-11-02 |
| [T06.08](epics/E06-tasks-boards/T06.08-vertical-autoscroll.md) | Autoscroll while dragging: page scrolls up and down; narrow edge bands (BUG-042) | done | 0 | T06.02 | 2026-11-01 |
| [T06.09](epics/E06-tasks-boards/T06.09-drag-tests-sync-points.md) | Drag tests wait on the board, not the clock (autoscroll drops) | done | 1 | T06.08 | 2026-11-02 |
| [T06.10](epics/E06-tasks-boards/T06.10-drawer-flush-pending-due.md) | Task drawer keeps a Due change made just before closing (BUG-050, BUG-051) | done | 0 | T06.04 | 2026-11-02 |
| [T06.11](epics/E06-tasks-boards/T06.11-cross-lane-drop-below-centre.md) | A cross-lane drop just below a card's centre lands below that card (BUG-062) | done | 2 | T06.08, T06.09 | 2026-11-08 |
| [T06.12](epics/E06-tasks-boards/T06.12-in-lane-drop-under-load.md) | An in-lane drop lands below the target even on a busy machine (BUG-065) | done | 0 | T06.11 | 2026-11-09 |
| [BUG-067](epics/E06-tasks-boards/BUG-067-drawer-move-menu-after-drag-flake.md) | The Move menu does not open after a drag in the full e2e order (BUG-067) | done | 0 | T06.11 | 2026-11-08 |

## E07 · Claude sessions: start, follow, respond (the core)

| Ticket | Title | Status | Rounds | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| [T07.01](epics/E07-claude-sessions/T07.01-transcript-and-status.md) | Read transcripts and map them to a status | done | 2 | T01.07, T02.01 | 2026-10-21 |
| [T07.02](epics/E07-claude-sessions/T07.02-desktop-records-and-linker.md) | Desktop session records, the live registry and session linking | done | 0 | T07.01 | 2026-10-25 |
| [T07.03](epics/E07-claude-sessions/T07.03-session-follower.md) | The follower: keep every linked task in step with Claude | done | 0 | T07.02, T02.06, T01.10 | 2026-10-26 |
| [T07.04](epics/E07-claude-sessions/T07.04-start-in-claude-desktop.md) | Start in Claude (desktop app), with launch pending and Try again | done | 1 | T07.03, T06.04, T01.06, T04.03 | 2026-11-08 |
| [T07.05](epics/E07-claude-sessions/T07.05-more-options-and-background.md) | More options dialog, background runs and Stop | done | 2 | T07.04, T04.03 | 2026-11-08 |
| [T07.06](epics/E07-claude-sessions/T07.06-respond-and-open.md) | Respond, the reply box and Open in Claude | done | 1 | T07.05, T04.03 | 2026-11-08 |
| [T07.07](epics/E07-claude-sessions/T07.07-drawer-conversation-and-live-banner.md) | Drawer: the conversation, the live banner and session details | in-code-review | 2 | T07.06, T04.03 | 2026-11-09 |
| [T07.08](epics/E07-claude-sessions/T07.08-card-live-states-and-pulse.md) | Live lines on cards and the pulse-on-change rule | done | 0 | T07.03, T06.02 | 2026-11-01 |
| [T07.09](epics/E07-claude-sessions/T07.09-archive-delete-stop-runs.md) | Archiving and deleting stop background runs | in-code-review | 0 | T07.05, T05.07, T05.08 | 2026-11-08 |
| [T07.10](epics/E07-claude-sessions/T07.10-question-toasts-and-notifications.md) | Question and finished toasts; Windows notifications | todo | 0 | T07.06, T04.02 | 2026-10-19 |
| [T07.11](epics/E07-claude-sessions/T07.11-status-registry-edge-cases.md) | Question detection and session parsing edge cases (inline fences, full-width ?, null registry file, missing start time) | done | 0 | — | 2026-10-26 |

## E08 · General-task conversations with Claude

| Ticket | Title | Status | Rounds | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| [T08.01](epics/E08-general-conversations/T08.01-conversation-backend.md) | Conversation backend for general tasks | done | 0 | T07.01, T02.06, T01.08 | 2026-10-26 |
| [T08.02](epics/E08-general-conversations/T08.02-general-drawer-chat.md) | Drawer chat for general tasks | done | 1 | T08.01, T06.04, T03.09, T04.03 | 2026-11-08 |
| [T08.03](epics/E08-general-conversations/T08.03-conversation-hardening.md) | Conversation backend hardening: general tasks only, no unhandled rejection, no duplicate after a retry | done | 0 | T08.01 | 2026-10-27 |

## E09 · Home

| Ticket | Title | Status | Rounds | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| [T09.01](epics/E09-home/T09.01-home-layout-and-counts.md) | Home: header, stat tiles and project cards | done | 0 | T04.01, T02.07, T03.07, T06.01, T05.03 | 2026-11-01 |
| [T09.02](epics/E09-home/T09.02-waiting-and-working-panels.md) | Home: Waiting for you and Claude is working on | todo | 0 | T09.01, T07.06, T07.08 | 2026-10-19 |
| [T09.03](epics/E09-home/T09.03-calendar-spike.md) | Spike: the calendar call, its flags, speed and cost | done | 0 | T01.08 | 2026-11-02 |
| [T09.06](epics/E09-home/T09.06-calendar-spike-token-fix.md) | Calendar spike script counts each streamed message once and can repeat a call | done | 0 | T09.03 | 2026-11-08 |
| [T09.07](epics/E09-home/T09.07-calendar-busy-day-rerun.md) | Calendar call on a day with timed meetings and join links, and the repeat-call cache | todo | 0 | T09.06 | 2026-11-02 |
| [T09.04](epics/E09-home/T09.04-calendar-backend.md) | Calendar backend: cache, refresh and states | todo | 0 | T09.03, T02.06, T09.07 | 2026-11-02 |
| [T09.05](epics/E09-home/T09.05-agenda-panel.md) | Rest of today: AgendaPanel, next meeting and the sidebar line | todo | 0 | T09.04, T09.01 | 2026-10-19 |

## E10 · Weekly sync notes

| Ticket | Title | Status | Rounds | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| [T10.01](epics/E10-weekly-sync/T10.01-weekly-page-and-cycle.md) | Weekly sync notes page and the week cycle | done | 0 | T04.01, T02.05, T03.09 | 2026-11-01 |
| [T10.02](epics/E10-weekly-sync/T10.02-assistant-backend.md) | The Weekly sync Assistant backend | done | 0 | T10.01, T01.08 | 2026-11-01 |
| [T10.03](epics/E10-weekly-sync/T10.03-assistant-chat-ui.md) | Assistant chat panel | done | 1 | T10.02, T04.03 | 2026-11-02 |
| [T10.04](epics/E10-weekly-sync/T10.04-notes-editing-clients-instructions.md) | Editing notes, the Clients dialog and Assistant instructions | done | 1 | T10.01, T04.02, T04.03 | 2026-11-02 |
| [T10.05](epics/E10-weekly-sync/T10.05-copy-the-week.md) | Copy this week and Copy as text | done | 0 | T10.01, T10.04 | 2026-11-02 |
| [T10.06](epics/E10-weekly-sync/T10.06-assistant-prompt-by-file.md) | Long Assistant instructions never break a message (system prompt by file) | done | 0 | T10.04 | 2026-11-02 |
| [T10.07](epics/E10-weekly-sync/T10.07-assistant-crash-cleanup.md) | After a crash mid-call, no Assistant prompt file stays on disk and the unanswered message reads Not sent | done | 0 | T10.06 | 2026-11-02 |
| [T10.08](epics/E10-weekly-sync/T10.08-receipt-undo-unreachable.md) | Assistant receipt Undo waits while the server is unreachable | done | 0 | T10.03 | 2026-11-08 |
| [T10.09](epics/E10-weekly-sync/T10.09-long-words-wrap.md) | Long unbroken words wrap inside note cards and chat messages | done | 0 | T10.03, T10.05 | 2026-11-02 |

## E11 · Command bar

| Ticket | Title | Status | Rounds | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| [T11.01](epics/E11-command-bar/T11.01-command-parser.md) | Command parser: plain English to one proposed action | done | 0 | T01.08, T02.06 | 2026-10-26 |
| [T11.02](epics/E11-command-bar/T11.02-command-bar-ui.md) | Command bar UI and performing the actions | done | 1 | T11.01, T11.03, T06.01, T07.04, T08.02, T10.03, T09.01, T04.03 | 2026-10-26 |
| [T11.03](epics/E11-command-bar/T11.03-archived-marker-id.md) | Command parser: the archived marker carries the project's id and fires on a named archived project | done | 1 | T11.01 | 2026-10-26 |

## E12 · Settings and Claude Code hooks

| Ticket | Title | Status | Rounds | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| [T12.01](epics/E12-settings-hooks/T12.01-settings-page.md) | Settings page | todo | 0 | T04.01, T01.04, T07.10, T04.03 | 2026-10-19 |
| [T12.02](epics/E12-settings-hooks/T12.02-hooks-spike.md) | Spike: how Claude Code runs our hook on Windows | done | 1 | T01.06 | 2026-10-19 |
| [T12.03](epics/E12-settings-hooks/T12.03-hooks-installer.md) | Hooks installer and remover | done | 0 | T12.02, T02.05 | 2026-11-08 |
| [T12.04](epics/E12-settings-hooks/T12.04-hook-script-and-endpoint.md) | Hook script and the hook endpoint | done | 1 | T12.03, T07.03 | 2026-11-08 |
| [T12.05](epics/E12-settings-hooks/T12.05-hooks-ui-and-first-run-banner.md) | Hooks in Settings and the first-run banner | todo | 0 | T12.04, T12.01, T09.01, T04.03 | 2026-11-08 |
| [T12.06](epics/E12-settings-hooks/T12.06-claude-cost-line.md) | Settings: what Command Center's Claude calls cost | todo | 0 | T12.01, T01.08 | 2026-10-19 |

## E13 · Quality and release

| Ticket | Title | Status | Rounds | Depends on | Updated |
| --- | --- | --- | --- | --- | --- |
| [T13.01](epics/E13-quality-release/T13.01-performance-500.md) | Performance with 500 tasks and 50 projects | todo | 0 | T06.06, T06.07, T09.02, T01.10 | 2026-10-19 |
| [T13.02](epics/E13-quality-release/T13.02-accessibility-sweep.md) | Accessibility sweep of every page | todo | 0 | T09.05, T10.05, T11.02, T12.05, T05.08, T07.09, T05.10, T13.07 | 2026-11-01 |
| [T13.03](epics/E13-quality-release/T13.03-terminal-window-focus.md) | Bring a running terminal session to the front (SHOULD) | todo | 0 | T07.06 | 2026-10-19 |
| [T13.04](epics/E13-quality-release/T13.04-end-to-end-real-claude.md) | End-to-end check with the real Claude desktop app | todo | 0 | T07.10, T12.05, T09.02 | 2026-11-08 |
| [T13.05](epics/E13-quality-release/T13.05-release-and-cleanup.md) | Release: daily use, README and POC cleanup | todo | 0 | T13.01, T13.02, T13.04, T06.12 | 2026-11-08 |
| [T13.06](epics/E13-quality-release/T13.06-disabled-reason-button.md) | A disabled button's reason reaches keyboard and screen-reader users (Button, IconButton, Archive project) | done | 0 | T05.08 | 2026-11-08 |
| [T13.07](epics/E13-quality-release/T13.07-disabled-reason-everywhere.md) | Every control disabled with a reason uses the focusable pattern | todo | 0 | T13.06, T08.02, T07.04, T07.09, T09.05, T10.08, T11.02, T12.05, T05.10 | 2026-11-02 |
