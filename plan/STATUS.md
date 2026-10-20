# Status

2026-10-19 · 78 tickets in 13 epics · todo 77 · in-progress 1 · blocked 0 · in-review 0 · done 0

Rebuild this file from the ticket files when they disagree (the ticket file is the source of truth): `grep -r "^status:" plan/epics`.

## Next up
- None (T01.01 in progress).
- After T01.01: T01.02, then in parallel T01.03, T01.04, T01.05, T02.01, T03.01.

## In progress
- [T01.01](epics/E01-foundations-runtime/T01.01-test-tooling.md) Test and verify tooling · senior-engineer · `ticket/T01.01`

## Blocked
- None.

## Waiting for Juan
- In review: none.
- Open questions: none (TQ-001 to TQ-003 answered 2026-10-19). Branch: all ticket work on `v1`, branched from `poc` after the planning folders are committed (TQ-001 A).
- TR-004 (product owner) answered Needs Juan: the coordinator must confirm TQ-002 B to the product owner (its Q-052), and whether Juan wants the cost line (Q-053). T12.01 copy and T12.06 follow that answer.
- Tickets that need Juan present (mode `with Juan`): T05.04, T09.03, T12.02, T13.03, T13.04, T13.05.

## E01 · Foundations: tooling and local runtime

| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| [T01.01](epics/E01-foundations-runtime/T01.01-test-tooling.md) | Test and verify tooling | in-progress | — | 2026-10-19 |
| [T01.02](epics/E01-foundations-runtime/T01.02-server-split.md) | One request handler for dev and `npm start` | todo | T01.01 | 2026-10-19 |
| [T01.03](epics/E01-foundations-runtime/T01.03-request-guard.md) | Localhost request guard and JSON bodies | todo | T01.02 | 2026-10-19 |
| [T01.04](epics/E01-foundations-runtime/T01.04-host-paths-and-machine-report.md) | Where Claude lives: paths, executables and the machine report | todo | T01.02 | 2026-10-19 |
| [T01.05](epics/E01-foundations-runtime/T01.05-resolve-folder-and-files.md) | Folder validation and safe file helpers | todo | T01.02 | 2026-10-19 |
| [T01.06](epics/E01-foundations-runtime/T01.06-opener-terminal-processes.md) | Opening URLs, folders and terminals; starting processes | todo | T01.04, T01.05 | 2026-10-19 |
| [T01.07](epics/E01-foundations-runtime/T01.07-fixtures-and-stub-claude.md) | Fixture Claude folders and a stub `claude` for tests | todo | T01.01, T01.04 | 2026-10-19 |
| [T01.08](epics/E01-foundations-runtime/T01.08-claude-cli-helper.md) | One helper for `claude -p` calls, with timeouts and a cost log | todo | T01.06, T01.07 | 2026-10-19 |

## E02 · Data: the store, commands and live updates

| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| [T02.01](epics/E02-data-store/T02.01-shared-model.md) | Shared model types and pure helpers | todo | T01.01 | 2026-10-19 |
| [T02.02](epics/E02-data-store/T02.02-store-engine.md) | The store: load, persist, watch, back up | todo | T02.01, T01.03, T01.05 | 2026-10-19 |
| [T02.03](epics/E02-data-store/T02.03-migrations-and-poc-import.md) | Migrations, and importing the POC's data | todo | T02.02, T01.07 | 2026-10-19 |
| [T02.04](epics/E02-data-store/T02.04-task-commands.md) | Task commands with conflict checks | todo | T02.02 | 2026-10-19 |
| [T02.05](epics/E02-data-store/T02.05-project-notebook-settings-commands.md) | Project, notebook and settings commands | todo | T02.04 | 2026-10-19 |
| [T02.06](epics/E02-data-store/T02.06-sse-and-client-cache.md) | Live updates and the client data cache | todo | T02.05 | 2026-10-19 |
| [T02.07](epics/E02-data-store/T02.07-selectors-and-counts.md) | Counts and selectors that agree everywhere | todo | T02.01 | 2026-10-19 |

## E03 · Design system port

| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| [T03.01](epics/E03-design-system-port/T03.01-tokens-styles-fonts-theme.md) | Tokens, styles, fonts and theme | todo | T01.01 | 2026-10-19 |
| [T03.02](epics/E03-design-system-port/T03.02-atoms-1.md) | Atoms: Icon, Button, IconButton, StatusBadge, Tag, ColorDot, LiveDot, Kbd | todo | T03.01 | 2026-10-19 |
| [T03.03](epics/E03-design-system-port/T03.03-atoms-2.md) | Atoms: TextInput, TextArea, Select, Swatch, DateInput, Skeleton | todo | T03.01 | 2026-10-19 |
| [T03.04](epics/E03-design-system-port/T03.04-molecules-1.md) | Molecules: Field, Segmented, SwatchGroup, Combobox, Menu, Tabs, NavItem | todo | T03.02, T03.03 | 2026-10-19 |
| [T03.05](epics/E03-design-system-port/T03.05-molecules-2.md) | Molecules: StatTile, StatusBar, MeetingRow, DueRow, EmptyState, CommandTrigger | todo | T03.04 | 2026-10-19 |
| [T03.06](epics/E03-design-system-port/T03.06-molecules-3.md) | Molecules: TaskCard, ChatMessage, Toast | todo | T03.04 | 2026-10-19 |
| [T03.07](epics/E03-design-system-port/T03.07-organisms-1.md) | Organisms: Sidebar, PageHeader, ProjectCard, Banner | todo | T03.05 | 2026-10-19 |
| [T03.08](epics/E03-design-system-port/T03.08-organisms-board.md) | Organisms: BoardColumn and Board | todo | T03.06 | 2026-10-19 |
| [T03.09](epics/E03-design-system-port/T03.09-organisms-panels.md) | Organisms: AgendaPanel, AttentionPanel, ClaudeWorkingPanel, ChatPanel, ClientNotes | todo | T03.05, T03.06 | 2026-10-19 |
| [T03.10](epics/E03-design-system-port/T03.10-organisms-overlays-shell.md) | Organisms and template: Dialog, Drawer, AppShell | todo | T03.07 | 2026-10-19 |

## E04 · App shell, navigation and toasts

| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| [T04.01](epics/E04-app-shell/T04.01-shell-router-sidebar.md) | App shell, routes and the live sidebar; prototype UI removed | todo | T02.06, T02.07, T03.07, T03.10 | 2026-10-19 |
| [T04.02](epics/E04-app-shell/T04.02-toast-system.md) | Toasts: one region, the queue rules and Ctrl+Z Undo | todo | T04.01, T03.06 | 2026-10-19 |
| [T04.03](epics/E04-app-shell/T04.03-server-unreachable.md) | Server-unreachable banner and disabled saving | todo | T04.01 | 2026-10-19 |

## E05 · Projects: import, board page, Context tab, archive and delete

| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| [T05.01](epics/E05-projects/T05.01-project-import.md) | Import projects from the folders Claude has worked in | todo | T02.05, T01.07 | 2026-10-19 |
| [T05.02](epics/E05-projects/T05.02-project-board-page.md) | Project board page (without drag yet) | todo | T04.01, T03.08, T05.01 | 2026-10-19 |
| [T05.03](epics/E05-projects/T05.03-new-project-dialog.md) | New project dialog | todo | T05.01, T04.02, T03.10 | 2026-10-19 |
| [T05.04](epics/E05-projects/T05.04-native-folder-picker.md) | Native Windows folder dialog for Browse | todo | T05.03 | 2026-10-19 |
| [T05.05](epics/E05-projects/T05.05-claude-md-editor.md) | Context tab: the CLAUDE.md editor | todo | T05.02, T04.02 | 2026-10-19 |
| [T05.06](epics/E05-projects/T05.06-context-side-cards.md) | Context tab: Folder, Project and Background runs cards | todo | T05.05, T01.06 | 2026-10-19 |
| [T05.07](epics/E05-projects/T05.07-archive-unarchive.md) | Archive and unarchive a project | todo | T05.06 | 2026-10-19 |
| [T05.08](epics/E05-projects/T05.08-delete-project.md) | Delete a project with Undo | todo | T05.06 | 2026-10-19 |

## E06 · Tasks and boards: add, drag, move, drawer, General tasks, Due dates

| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| [T06.01](epics/E06-tasks-boards/T06.01-add-task-dialog.md) | Add task dialog | todo | T05.02, T04.02 | 2026-10-19 |
| [T06.02](epics/E06-tasks-boards/T06.02-drag-layer.md) | Drag and drop on boards (hard requirement) | todo | T05.02, T02.04 | 2026-10-19 |
| [T06.03](epics/E06-tasks-boards/T06.03-grip-move-menu.md) | Move menu on the card grip | todo | T06.02 | 2026-10-19 |
| [T06.04](epics/E06-tasks-boards/T06.04-task-drawer-shell.md) | Task drawer: header, title, details and fields | todo | T06.01 | 2026-10-19 |
| [T06.05](epics/E06-tasks-boards/T06.05-drawer-history-delete.md) | Task drawer: History and Delete task with Undo | todo | T06.04 | 2026-10-19 |
| [T06.06](epics/E06-tasks-boards/T06.06-general-tasks-page.md) | General tasks page | todo | T06.02, T06.04 | 2026-10-19 |
| [T06.07](epics/E06-tasks-boards/T06.07-due-dates-page.md) | Due dates page | todo | T06.04, T02.07 | 2026-10-19 |

## E07 · Claude sessions: start, follow, respond (the core)

| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| [T07.01](epics/E07-claude-sessions/T07.01-transcript-and-status.md) | Read transcripts and map them to a status | todo | T01.07, T02.01 | 2026-10-19 |
| [T07.02](epics/E07-claude-sessions/T07.02-desktop-records-and-linker.md) | Desktop session records, the live registry and session linking | todo | T07.01 | 2026-10-19 |
| [T07.03](epics/E07-claude-sessions/T07.03-session-follower.md) | The follower: keep every linked task in step with Claude | todo | T07.02, T02.06 | 2026-10-19 |
| [T07.04](epics/E07-claude-sessions/T07.04-start-in-claude-desktop.md) | Start in Claude (desktop app), with launch pending and Try again | todo | T07.03, T06.04, T01.06 | 2026-10-19 |
| [T07.05](epics/E07-claude-sessions/T07.05-more-options-and-background.md) | More options dialog, background runs and Stop | todo | T07.04 | 2026-10-19 |
| [T07.06](epics/E07-claude-sessions/T07.06-respond-and-open.md) | Respond, the reply box and Open in Claude | todo | T07.05 | 2026-10-19 |
| [T07.07](epics/E07-claude-sessions/T07.07-drawer-conversation-and-live-banner.md) | Drawer: the conversation, the live banner and session details | todo | T07.06 | 2026-10-19 |
| [T07.08](epics/E07-claude-sessions/T07.08-card-live-states-and-pulse.md) | Live lines on cards and the pulse-on-change rule | todo | T07.03, T06.02 | 2026-10-19 |
| [T07.09](epics/E07-claude-sessions/T07.09-archive-delete-stop-runs.md) | Archiving and deleting stop background runs | todo | T07.05, T05.07, T05.08 | 2026-10-19 |
| [T07.10](epics/E07-claude-sessions/T07.10-question-toasts-and-notifications.md) | Question and finished toasts; Windows notifications | todo | T07.06, T04.02 | 2026-10-19 |

## E08 · General-task conversations with Claude

| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| [T08.01](epics/E08-general-conversations/T08.01-conversation-backend.md) | Conversation backend for general tasks | todo | T07.01, T02.06, T01.08 | 2026-10-19 |
| [T08.02](epics/E08-general-conversations/T08.02-general-drawer-chat.md) | Drawer chat for general tasks | todo | T08.01, T06.04, T03.09 | 2026-10-19 |

## E09 · Home

| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| [T09.01](epics/E09-home/T09.01-home-layout-and-counts.md) | Home: header, stat tiles and project cards | todo | T04.01, T02.07, T03.07, T06.01 | 2026-10-19 |
| [T09.02](epics/E09-home/T09.02-waiting-and-working-panels.md) | Home: Waiting for you and Claude is working on | todo | T09.01, T07.06, T07.08 | 2026-10-19 |
| [T09.03](epics/E09-home/T09.03-calendar-spike.md) | Spike: the calendar call, its flags, speed and cost | todo | T01.08 | 2026-10-19 |
| [T09.04](epics/E09-home/T09.04-calendar-backend.md) | Calendar backend: cache, refresh and states | todo | T09.03, T02.06 | 2026-10-19 |
| [T09.05](epics/E09-home/T09.05-agenda-panel.md) | Rest of today: AgendaPanel, next meeting and the sidebar line | todo | T09.04, T09.01 | 2026-10-19 |

## E10 · Weekly sync notes

| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| [T10.01](epics/E10-weekly-sync/T10.01-weekly-page-and-cycle.md) | Weekly sync notes page and the week cycle | todo | T04.01, T02.05, T03.09 | 2026-10-19 |
| [T10.02](epics/E10-weekly-sync/T10.02-assistant-backend.md) | The Weekly sync Assistant backend | todo | T10.01, T01.08 | 2026-10-19 |
| [T10.03](epics/E10-weekly-sync/T10.03-assistant-chat-ui.md) | Assistant chat panel | todo | T10.02 | 2026-10-19 |
| [T10.04](epics/E10-weekly-sync/T10.04-notes-editing-clients-instructions.md) | Editing notes, the Clients dialog and Assistant instructions | todo | T10.01, T04.02 | 2026-10-19 |
| [T10.05](epics/E10-weekly-sync/T10.05-copy-the-week.md) | Copy this week and Copy as text | todo | T10.01 | 2026-10-19 |

## E11 · Command bar

| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| [T11.01](epics/E11-command-bar/T11.01-command-parser.md) | Command parser: plain English to one proposed action | todo | T01.08, T02.06 | 2026-10-19 |
| [T11.02](epics/E11-command-bar/T11.02-command-bar-ui.md) | Command bar UI and performing the actions | todo | T11.01, T06.01, T07.04, T08.02, T10.03, T09.01 | 2026-10-19 |

## E12 · Settings and Claude Code hooks

| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| [T12.01](epics/E12-settings-hooks/T12.01-settings-page.md) | Settings page | todo | T04.01, T01.04, T07.10 | 2026-10-19 |
| [T12.02](epics/E12-settings-hooks/T12.02-hooks-spike.md) | Spike: how Claude Code runs our hook on Windows | todo | T01.06 | 2026-10-19 |
| [T12.03](epics/E12-settings-hooks/T12.03-hooks-installer.md) | Hooks installer and remover | todo | T12.02, T02.05 | 2026-10-19 |
| [T12.04](epics/E12-settings-hooks/T12.04-hook-script-and-endpoint.md) | Hook script and the hook endpoint | todo | T12.03, T07.03 | 2026-10-19 |
| [T12.05](epics/E12-settings-hooks/T12.05-hooks-ui-and-first-run-banner.md) | Hooks in Settings and the first-run banner | todo | T12.04, T12.01, T09.01 | 2026-10-19 |
| [T12.06](epics/E12-settings-hooks/T12.06-claude-cost-line.md) | Settings: what Command Center's Claude calls cost | todo | T12.01, T01.08 | 2026-10-19 |

## E13 · Quality and release

| Ticket | Title | Status | Depends on | Updated |
| --- | --- | --- | --- | --- |
| [T13.01](epics/E13-quality-release/T13.01-performance-500.md) | Performance with 500 tasks and 50 projects | todo | T06.06, T06.07, T09.02 | 2026-10-19 |
| [T13.02](epics/E13-quality-release/T13.02-accessibility-sweep.md) | Accessibility sweep of every page | todo | T09.05, T10.05, T11.02, T12.05, T05.08, T07.09 | 2026-10-19 |
| [T13.03](epics/E13-quality-release/T13.03-terminal-window-focus.md) | Bring a running terminal session to the front (SHOULD) | todo | T07.06 | 2026-10-19 |
| [T13.04](epics/E13-quality-release/T13.04-end-to-end-real-claude.md) | End-to-end check with the real Claude desktop app | todo | T07.10, T12.05, T09.02 | 2026-10-19 |
| [T13.05](epics/E13-quality-release/T13.05-release-and-cleanup.md) | Release: daily use, README and POC cleanup | todo | T13.01, T13.02, T13.04 | 2026-10-19 |
