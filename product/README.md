# Command Center: product requirements

What Command Center must do, screen by screen, flow by flow and component by component, written so an engineer can build it and a tester can check it without asking anyone. The design system decides how things look; this folder decides what they do and why.

## The product in one paragraph
Command Center is a local dashboard Juan uses every day: his projects (each one a folder), the tasks Claude runs for him, today's meetings, and his weekly client notes. It stays quiet so that the few things that need him (a question from Claude, a meeting about to start, something overdue) are the only things that light up.

## Principles (from the design system, applied as product rules)
- Quiet by default, loud on purpose: a dot pulses 3 times when Claude starts or asks, then stays steady; nothing moves for long (Q-048).
- Status is always a word plus a colour, in the fixed order Pending, In progress, Waiting for you, In review, Done.
- One next action per thing: a task card shows Start in Claude, Open conversation or Respond, never two.
- Projects are folders: show the path; never branches, remotes or pull requests on project surfaces.
- Real content only: empty areas say what will appear there; no sample data.

## Settled decisions (never reopen; source: project memory and SPEC.md)
- A project is a folder; only Board and Context tabs; no Git details on project surfaces.
- Tasks: title, details, due date, priority, project or none. No owner, no Me/Claude filter.
- Any project task gets one-click Start in Claude; cards show exactly one next action.
- Statuses as above; "In review" means Claude finished; no pull request detection.
- Boards: drag to reorder within a column and move between columns. Must never regress.
- Archive / Unarchive (`closedAt`): read-only, hidden from the sidebar Projects list, Home and Due dates, listed under Archived projects.
- Per-project instructions only in the folder's CLAUDE.md, edited from the Context tab.
- Weekly sync notes: Wednesday to Tuesday, due Tuesday; the Assistant files, fixes wording and asks; plain report (client, then "- " bullets). No meeting prep, no "Take note for…".
- General tasks: Pending / In progress / Done board; added only through the Add task dialog.

Decided in this folder (2026-10-17, details in `decisions.md`):
- No "Run task with Claude" header button; its dialog is **More options** in the task drawer, for one task (Q-001).
- No branch, worktree or pull request options in v1; R-CL-7, R-GIT-* and R-TASK-5(f) are LATER (Q-002).
- Respond opens the Claude desktop app for desktop sessions; the dashboard's reply box is only for background runs; Home shows one button per waiting item (Q-003).
- A manual move of a linked task sticks until Claude shows new activity; then live status takes over (Q-004).
- Done counts and shows the last 7 days, with "Show older (N)" (Q-005).
- Deleting a project deletes its tasks, after a confirmation with the count and with an Undo that stays until its toast is closed (Q-047); the folder is never touched (Q-006).
- Settings is reached from the bottom of the sidebar and from the connection status lines (Q-007).
- Archiving stops background runs and leaves desktop conversations running; the dialog and banner say which is which (Q-008).
- Second round (all remaining questions, Q-009 to Q-042): due dates groups, count and filter; date picker; priorities None, Low, Medium, High; fields save when left; delete task with Undo; last project preselected; archived tasks open read-only; archive warns about due tasks; folder change rules; least-used colour; "Claude is working on" becomes a component; no automatic moves for general tasks; "Mark viewed" dropped; command bar "Reading…" and full command set; Enter sends; "Respond" everywhere; desktop launches never time out (Try again after 2 minutes); one toast at a time; "Now" meetings; alphabetical projects; theme follows Windows with an override; 360px support; "No tasks yet" / "All done"; Link and Unlink sessions dropped for v1 (Q-031, confirmed: LATER); project changes only without a session; stopped runs return to Waiting for you after unarchive; archived projects followed quietly; permission default in Settings with per-project "Allow commands"; **Claude Code hooks installed automatically on first run** (Q-042, with written exceptions to R-DATA-2 and R-RUN-2).
- Third round: moving a card out of In progress cancels a pending desktop launch (Q-043); removing the hooks sticks, and only "Install hooks" adds them back (Q-044); the permission default is always Accept edits, with "Allow commands" per project only and listed in Settings (Q-045).

**v2 (desktop app, Claude inside it):** requirements for what v2 adds or changes are in `v2/` (start with `v2/README.md`), written 2026-11-18 for the tech lead's TR-035. The v1 files below stay as the v1 record until v2 starts; `v2/changes-to-v1.md` lists what v2 changes in them. Open v2 questions: Q-055 to Q-064.

Technical requirements live in `../REQUIREMENTS.md` (R-RUN, R-OS, R-DATA, R-PROJ, R-TASK, R-CL, R-GIT, R-NB, R-MEET, R-CMD, R-Q); files here link to those IDs instead of restating them.

## How this folder is organised
- `screens/`: one file per screen (job, entry points, layout, states, narrow width, exits, acceptance criteria).
- `flows/`: one file per user flow (trigger, steps, end state, failures, acceptance criteria).
- `components/atoms|molecules|organisms|templates/`: one file per design-system component (purpose, where, data, behavior, states, rules, accessibility, criteria, priority, questions).
- `open-questions.md`: every gray area as Q-###, blocking first, with options and a recommendation.
- `decisions.md`: Juan's answers, dated, and what each changed.

Q-001 to Q-053 are answered. Open: Q-054 (v1, non-blocking) and Q-055 to Q-064 (v2); requirements written with a recommendation say "assumed, pending Q-###".

## Inventory

Status values: reviewed · blocked by Q-### (written, but a blocking question decides part of it) · not reviewed.

### Screens (canvas page `redesign`)
| Screen | Mockup | File | Status |
| --- | --- | --- | --- |
| Home (light and dark) | v2-Home, v2-Home-dark | screens/home.md | reviewed |
| Project board | v2-Board | screens/project-board.md | reviewed |
| Project context | v2-Context | screens/project-context.md | reviewed |
| Archived project | v2-Archived | screens/archived-project.md | reviewed |
| General tasks | v2-General | screens/general-tasks.md | reviewed |
| Weekly sync notes | v2-Weekly | screens/weekly-sync-notes.md | reviewed |
| Due dates | v2-Due | screens/due-dates.md | reviewed |
| Task drawer | v2-Task-drawer | screens/task-drawer.md | reviewed |
| Dialogs and toasts | v2-Dialogs | screens/dialogs.md | reviewed |
| Settings (reached from the sidebar, Q-007; not designed) | none | screens/settings.md | reviewed |

### Dialogs, drawers and toasts
| Item | Where specified | Status |
| --- | --- | --- |
| Add task | screens/dialogs.md | reviewed |
| New project | screens/dialogs.md | reviewed |
| More options (formerly Run task with Claude; drawer only) | screens/dialogs.md | reviewed |
| Archive ‹project›? | screens/dialogs.md | reviewed |
| Delete ‹project›? (not mocked) | screens/dialogs.md | reviewed |
| Command bar | screens/dialogs.md, flows/command-bar.md | reviewed |
| CLAUDE.md changed on disk / Discard changes (not mocked) | screens/project-context.md | reviewed |
| Assistant instructions, Clients (not mocked) | screens/weekly-sync-notes.md | reviewed |
| Task drawer | screens/task-drawer.md | reviewed |
| Toasts (full message list) | screens/dialogs.md, components/molecules/Toast.md | reviewed |

### Flows
| Flow | File | Status |
| --- | --- | --- |
| Start a task with Claude | flows/start-task-with-claude.md | reviewed |
| Answer Claude | flows/answer-claude.md | reviewed |
| Archive and unarchive | flows/archive-and-unarchive.md | reviewed |
| Add a project | flows/add-project.md | reviewed |
| File a weekly note | flows/file-weekly-note.md | reviewed |
| Copy the week | flows/copy-the-week.md | reviewed |
| Add a task | flows/add-task.md | reviewed |
| Move a task (drag and drop) | flows/move-task.md | reviewed |
| Talk to Claude about a general task | flows/general-task-conversation.md | reviewed |
| Delete a project | flows/delete-project.md | reviewed |
| Use the command bar | flows/command-bar.md | reviewed |
| Install and remove the Claude Code hooks | flows/install-claude-hooks.md | reviewed |

### Design-system components (38, plus 2 new: ClaudeWorkingPanel and Combobox)
| Level | Component | File | Status |
| --- | --- | --- | --- |
| Atom | Icon | components/atoms/Icon.md | reviewed |
| Atom | Button | components/atoms/Button.md | reviewed |
| Atom | IconButton | components/atoms/IconButton.md | reviewed |
| Atom | StatusBadge | components/atoms/StatusBadge.md | reviewed |
| Atom | Tag | components/atoms/Tag.md | reviewed |
| Atom | ColorDot | components/atoms/ColorDot.md | reviewed |
| Atom | LiveDot | components/atoms/LiveDot.md | reviewed |
| Atom | Kbd | components/atoms/Kbd.md | reviewed |
| Atom | TextInput | components/atoms/TextInput.md | reviewed |
| Atom | TextArea | components/atoms/TextArea.md | reviewed |
| Atom | Select | components/atoms/Select.md | reviewed |
| Atom | Swatch | components/atoms/Swatch.md | reviewed |
| Molecule | Field | components/molecules/Field.md | reviewed |
| Molecule | Segmented | components/molecules/Segmented.md | reviewed |
| Molecule | Tabs | components/molecules/Tabs.md | reviewed |
| Molecule | NavItem | components/molecules/NavItem.md | reviewed |
| Molecule | StatTile | components/molecules/StatTile.md | reviewed |
| Molecule | StatusBar | components/molecules/StatusBar.md | reviewed |
| Molecule | TaskCard | components/molecules/TaskCard.md | reviewed |
| Molecule | MeetingRow | components/molecules/MeetingRow.md | reviewed |
| Molecule | DueRow | components/molecules/DueRow.md | reviewed |
| Molecule | ChatMessage | components/molecules/ChatMessage.md | reviewed |
| Molecule | Toast | components/molecules/Toast.md | reviewed |
| Molecule | EmptyState | components/molecules/EmptyState.md | reviewed |
| Molecule | CommandTrigger | components/molecules/CommandTrigger.md | reviewed |
| Molecule | Combobox (new, design system version 1792459563-db41) | components/molecules/Combobox.md | reviewed |
| Organism | Sidebar | components/organisms/Sidebar.md | reviewed |
| Organism | PageHeader | components/organisms/PageHeader.md | reviewed |
| Organism | BoardColumn | components/organisms/BoardColumn.md | reviewed |
| Organism | Board | components/organisms/Board.md | reviewed |
| Organism | ProjectCard | components/organisms/ProjectCard.md | reviewed |
| Organism | AgendaPanel | components/organisms/AgendaPanel.md | reviewed |
| Organism | AttentionPanel | components/organisms/AttentionPanel.md | reviewed |
| Organism | ChatPanel | components/organisms/ChatPanel.md | reviewed |
| Organism | ClientNotes | components/organisms/ClientNotes.md | reviewed |
| Organism | Dialog | components/organisms/Dialog.md | reviewed |
| Organism | Drawer | components/organisms/Drawer.md | reviewed |
| Organism | Banner | components/organisms/Banner.md | reviewed |
| Organism (new, Q-021) | ClaudeWorkingPanel ("Claude is working on") | components/organisms/ClaudeWorkingPanel.md | reviewed; to be added to the design system |
| Template | AppShell | components/templates/AppShell.md | reviewed |

## Consistency rules (checked across every file)
- Counts agree everywhere: a project's sidebar count = its Board tab count = the open part of its project card; Home tiles = sum of project cards + general tasks; Home header questions = Waiting for you panel = Waiting tile. Archived projects count nowhere.
- Names: "Archive project" / "Unarchive project" (never "Archive" alone, never Close/Reopen); "Start in Claude", "Open conversation", "Respond" (Q-036); "Assistant" for the notebook, "Claude" for Claude; "General task(s)"; "Waiting for you" (never "Waiting for human").
- Every action named on one screen exists where it leads (e.g. the CLAUDE.md tag lands on the Context tab's CLAUDE.md card; Unarchive lands on the live board).

## Design gaps (for the design system and canvas, not questions for Juan)
Updated 2026-10-19 from the ux-designer's CR-013 report (design system version 1792459563-db41, canvas version 1792459635-87c1).

Closed:
- TaskCard overdue state (`dueState="late"`, "2 d late", red with an alert icon; R-TASK-6).
- Event handlers on TaskCard, Board (the drag layer reports task id, target status, target index), AttentionPanel, AgendaPanel, ClientNotes (note editing), ChatPanel and Toast.
- Now mocked: CLAUDE.md editor with an existing file, its conflict and Discard dialogs; Delete project; Remove hooks; Clients; Assistant instructions; the Copy fallback; command bar reading, ambiguous and not-understood states; Previous weeks expanded and the ⋯ menu; drawer states (Waiting desktop and background, Pending with no conversation, launch pending over 2 minutes, general task with a conversation, read-only); launch-pending cards; Settings; 360px Home and Project board; loading, empty and error states and every banner, including the hooks notice.
- ClaudeWorkingPanel is a design-system organism and Home uses it (Q-021).
- Weekly sync dates read "Fri, Oct 16".
- Project picker over 12 projects: new Combobox molecule (components/molecules/Combobox.md).
- `CC.icons` gains settings, stop and alert.
- Removed from the redesign: Run task with Claude button, Quick reply on desktop sessions, the AttentionPanel's second button, "paused".

Still open:
- Q-046 to Q-049 are decided (2026-10-19). The grip Move menu (Q-049 D) is drawn on UI parts › Molecules but not yet wired into the boards. LiveDot's 1.8 s pulse makes 3 pulses 5.4 s, over the 5 s limit of Q-048 and WCAG 2.2.2; the design system has to shorten it.
- Drawer states In progress (desktop and background) and In review with Claude's final message: confirmed drawn (canvas version 1792459801-21c7). Closed.
