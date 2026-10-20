# Traceability

Requirement or acceptance criterion → screen, artboard and component. **GAP** marks anything not designed; **OPEN** marks anything that waits on a decision.

Artboard short names: Home, Home-360, Board, Board-360, Context, Context-archived, Archived, General, Weekly, Due, Drawer, Drawer-states #n, Dialogs, Dialogs-more, Settings, States, Parts-Atoms, Parts-Molecules, Parts-Organisms.

## Screens (product/screens)
| Requirement | Screen | Artboard | Components |
| --- | --- | --- | --- |
| home.md AC1 (2 questions: header, tile, panel) | Home | Home | PageHeader meta, StatTile, AttentionPanel |
| home.md AC2 (archived excluded) | Home | Home | data rule (StatTile, ProjectCard, AttentionPanel) |
| home.md AC3 (nothing waits, nothing pulses) | Home | States | AttentionPanel empty, LiveDot |
| home.md AC4 (greeting by hour) | Home | Home | PageHeader xl |
| home.md AC5 (next meeting) | Home | Home | AgendaPanel, MeetingRow next |
| home.md AC6 (calendar cache, no dialog) | Home | States | AgendaPanel state=stale |
| home.md AC7 (Ctrl K) | Home | Dialogs | CommandTrigger, Dialog bare |
| home.md AC8 (no sample data) | Home | States | EmptyState, Skeleton |
| home.md AC9 (general tasks not in Waiting) | Home | Home | data rule |
| home.md AC10 (no Run button) | Home | Home | PageHeader actions |
| home.md AC11 (Done 7 days) | Home | Home | StatTile "Done · 7 days" |
| home.md Claude is working on (Q-021) | Home | Home, Parts-Organisms | ClaudeWorkingPanel |
| home.md narrow order (Q-018) | Home | Home-360 | `.cc-home`, AppShell narrow |
| project-board.md AC1 (StatusBar and summary) | Board | Board | StatusBar lg |
| project-board.md AC2 (CLAUDE.md tag) | Board | Board | Tag in a link "Create CLAUDE.md" |
| project-board.md AC3 (click opens the drawer) | Board | Board, Drawer | TaskCard title button |
| project-board.md AC4 (live move to In review) | Board | Board | Board (data), TaskCard |
| project-board.md AC5 (archive confirmation) | Board | Dialogs | Button "Archive project", Dialog |
| project-board.md AC6 (five lanes `00`) | Board | States | BoardColumn |
| project-board.md AC7 (folder missing) | Board | States | Banner warning, TaskCard error |
| project-board.md AC8 (manual move sticks, Q-004) | Board | n/a | behaviour (drag layer) |
| project-board.md AC9 (Show older) | Board | Board | BoardColumn olderCount |
| project-board.md AC10 (no Run button) | Board | Board | PageHeader |
| project-context.md AC1 to AC3 (CLAUDE.md create, save, conflict) | Context | Context, Dialogs-more | TextArea, Button, Dialog |
| project-context.md AC4 (archived read-only) | Context | Project · Archived · Context | TextArea replaced by text, Button (Open folder, Copy path only) |
| project-context.md AC5 (name revert) | Context | Context | Field, TextInput |
| project-context.md AC6 (Copy path) | Context | Context | Button "Copy path" |
| project-context.md AC8, AC9 (delete with count, Undo) | Context | Dialogs-more | Dialog alertdialog, Toast |
| project-context.md Background runs (Q-040, Q-041, Q-045) | Context | Context | Segmented |
| archived-project.md AC1 to AC8 | Archived | Archived, Drawer-states #6 | Banner, Board readOnly, TaskCard idle |
| general-tasks.md AC1 to AC6 | General | General, States, Drawer-states #5 | Board 3 lanes, EmptyState, ChatPanel |
| due-dates.md AC1 to AC6 | Due | Due, States | DueRow, Select, NavItem disclosure |
| task-drawer.md AC1, AC3 (background reply) | Drawer | Drawer-states #2 | TextArea, Button |
| task-drawer.md AC2 (desktop Respond, no box) | Drawer | Drawer-states #1 | Button Respond |
| task-drawer.md AC4 (due date) | Drawer | Drawer | DateInput |
| task-drawer.md AC5 (move into a project keeps the conversation) | Drawer | Drawer | Select/Combobox Project |
| task-drawer.md AC6 (general: 3 statuses, no Start) | Drawer | Drawer-states #5 | Select |
| task-drawer.md AC7 (Delete task + Undo) | Drawer | Drawer | Button danger, Toast |
| task-drawer.md AC8 (Escape returns focus) | Drawer | n/a | Drawer |
| task-drawer.md AC9 (read-only) | Drawer | Drawer-states #6 | Drawer |
| task-drawer.md AC10 (Move to sticks) | Drawer | Drawer | Select |
| task-drawer.md AC11 (More options without picker or Git) | Dialogs | Dialogs | Dialog |
| weekly-sync-notes.md AC1 to AC7 | Weekly | Weekly, Dialogs-more, States | ClientNotes, ChatPanel, Menu, Dialog |
| settings.md AC1 to AC8 | Settings | Settings, Dialogs-more | Sidebar settings, Banner, Segmented, Select |
| dialogs.md Add task AC1 to AC4 | Dialogs | Dialogs | Field error, Select, DateInput, Segmented |
| dialogs.md New project | Dialogs | Dialogs | Field, Button Browse, SwatchGroup |
| dialogs.md Command bar states (Q-019, Q-020) | Dialogs | Dialogs, Dialogs-more | Dialog bare, listbox |
| dialogs.md Toasts | all | Dialogs, Parts-Molecules | Toast, region rules (Q-046, Q-047; Q-050) |

## Flows
| Flow | Artboards | Components | Gaps |
| --- | --- | --- | --- |
| start-task-with-claude | Board, Drawer-states #3 and #4, Dialogs (More options) | TaskCard start/retry/idle/error, Button loading | none |
| answer-claude | Home, Drawer-states #1 and #2, Dialogs (toast) | AttentionPanel, Toast warning (merged) | none |
| archive-and-unarchive | Dialogs, Archived | Dialog, Banner, Toast | none |
| add-project | Dialogs | Field, Button Browse | Native folder browser: depends on the platform picker (technical) |
| file-weekly-note | Weekly, States | ChatPanel, ChatMessage receipt | none |
| copy-the-week | Weekly, Dialogs-more | Button, Dialog fallback | none |
| add-task | Dialogs | Dialog form | none |
| move-task | Board (menu open), General, Parts-Molecules | TaskCard grip Move menu, Board onMove, BoardColumn dropTarget | none |
| general-task-conversation | Drawer-states #5, General | ChatPanel | none |
| delete-project | Dialogs-more, Dialogs | Dialog alertdialog, Toast Undo (no timer, Ctrl+Z) | none |
| command-bar | Dialogs, Dialogs-more | Dialog bare | none |
| install-claude-hooks | States (banners), Settings, Dialogs-more | Banner closable, Dialog | none |

## Technical requirements with a visible part
| Requirement | Where |
| --- | --- |
| R-OS-5, R-OS-6 Settings › Machine | Settings |
| R-OS-11 folder reasons | Dialogs (New project), States (folder banner) |
| R-OS-23 Reveal folder and Copy path | Context |
| R-OS-24 prompt cap note | Dialogs-more (More options note + toast) |
| R-OS-31 terminal choice | Settings (CR-001 scope) |
| R-CL-4, R-CL-5 (replaced by Q-024) launch pending | TaskCard idle and retry, Drawer-states #4 |
| R-CL-22 permission prompt "Approve the step in Claude" | TaskCard question text, AttentionPanel |
| R-CL-24 whole question | Drawer-states #1 and #2, AttentionPanel Show all |
| R-CL-25 notifications | Toast warning + Windows notification text (CR-012) |
| R-CL-31 "copy" | "Open a copy in Claude" (Drawer-states #2 and #5) |
| R-CL-33 transcript | Drawer conversation, ChatMessage tool and final |
| R-CL-34 Stop | Drawer-states #2 (Stop) |
| R-CL-40 permission mode in the run dialog | Dialogs (More options) |
| R-DATA-3 409 | Toast "Loaded newer data saved in another tab" |
| R-Q-5 WCAG 2.2 AA | design-spec.md; 2.2.1 (Q-047), 2.2.2 (Q-048, 4.8 s), 2.5.7 (Q-049 Move menu) |
| R-CL-7, R-CL-13 to R-CL-15, R-GIT-* | Not designed: LATER (Q-002, Q-031) |
