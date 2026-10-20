# Dialogs, command bar and toasts

Mockup: canvas `redesign` → "Dialogs and toasts" (`v2-Dialogs.dc.html`). Status: reviewed (Q-001, Q-002, Q-006, Q-008 decided 2026-10-17).

All dialogs use the **Dialog** organism: modal, over `scrim`, title, optional description, body, footer with the primary action last. Never stacked (design system). Shared behavior is in components/organisms/Dialog.md: focus goes to the first field, Tab stays inside, Escape and Close cancel, focus returns to the button that opened it, Enter in a single-line field submits.

Inventory: Add task · New project · More options (the former Run task with Claude dialog, Q-001) · Archive ‹project›? · Command bar · Delete ‹project›? (not mocked) · CLAUDE.md changed on disk (not mocked) · Discard changes to CLAUDE.md? (not mocked) · Assistant instructions (not mocked) · Clients (not mocked) · Toasts.

---

## Add task
Job: the only way to add a task, anywhere (settled, R-TASK-3).
Opened from: header Add task (Home, project, General tasks, Due dates), the Pending lane's "Add task", the command bar's "Edit in form", the EmptyStates.

Fields:
- **Title** (required; placeholder "What needs to happen?"; up to 200 characters). Empty on submit: inline error "Give the task a title." and focus returns to it.
- **Details** (optional; TextArea; placeholder "Anything that helps whoever picks this up").
- **Project** (Select: "No project (general)", then active projects; default: current project page, "No project" on General tasks, elsewhere the last project used in Add task, Q-033).
- **Due** (optional; Q-034 decided: date picker).
- **Priority** (Segmented; default None; levels None, Low, Medium, High, Q-012).
- **Start a Claude conversation for this task** (checkbox, project tasks only; hidden for No project; subtext "Opens Claude desktop in the ‹folder› folder."). When the project's folder is missing the checkbox is disabled with "This project's folder isn't on this machine any more."
Footer: Cancel (ghost), **Add task** (primary). With the checkbox on, the primary reads **Add and start in Claude**.

Result: the task goes to the bottom of Pending (SPEC). Toast "Task added to ‹project› · Pending" or "General task added", with **View** when Juan is not already on that board. With the checkbox: flows/start-task-with-claude.md runs right after.

Criteria:
1. Given the title is empty, when Juan presses Add task, then no task is created and the error shows under Title.
2. Given Project is "No project (general)", then the Claude checkbox is not shown and the task appears on General tasks.
3. Given Juan opens Add task from the Playground board, then Project is Playground.
4. Given Juan presses Escape after typing, then the dialog closes and no task is created.

## New project
Job: add a folder as a project when it has not been imported yet (R-PROJ-4). Description: "A project is a folder. Claude runs there and reads its CLAUDE.md."
Opened from: sidebar "New project", Home's no-projects EmptyState.
Fields: **Folder** (required; hint "where the work lives"; a real folder browser plus the list of folders Claude has worked in, R-PROJ-4. The mockup's plain text box is not enough: typing a path is allowed, browsing must also exist). **Name** (default: folder name; placeholder "Taken from the folder name"). **Color** (six Swatches; default: the least-used colour, Q-035). **Instructions for Claude** (optional, "saved as CLAUDE.md"; shown only when the folder has no CLAUDE.md; when it has one: "This folder already has a CLAUDE.md. Edit it from the Context tab.").
Footer: Cancel, **Create project**.
Errors (R-OS-11): "That folder isn't on this machine", "That isn't a folder", "Can't open that folder", "‹project› already uses this folder" (with a link to it), and folders that are not projects (R-PROJ-2: temp, AppData, home folder): "Pick a project folder, not ‹kind›."
Result: project in the sidebar and Home, board opens, toast "Created ‹name›". See flows/add-project.md.

## More options (the redesign's "Run task with Claude" dialog)
Decided (Q-001, Q-002): there is no header button; this dialog opens only from **More options** in the task drawer, for that one task. Title: "Start ‹task› in Claude".
Fields: **Prompt** (TextArea, prefilled with the title, a blank line and the details, editable, R-CL-2; the mockup's empty "optional" prompt is not built). **Runs in** (Segmented: Claude desktop app (default) / In the background). The folder (mono, read-only). For In the background: the permission mode that will be used, e.g. "Accept edits: Claude can edit files; anything else that needs approval is refused." (R-CL-40; where it is set: Q-040, which modes: Q-041). No task picker, no branch, worktree or pull request options.
Description: "Claude reads this folder's CLAUDE.md first." Footer: Cancel, **Start in Claude**.
Result: flows/start-task-with-claude.md.
Criteria: (1) Given More options is opened from a task's drawer, then the prompt holds that task's title, a blank line and its details. (2) The dialog never offers a task picker, branch, worktree or pull request option (negative).

## Archive ‹project›?
Description: "It leaves the sidebar, Home and Due dates. Nothing is deleted, and you can unarchive it from Archived projects."
Body (only the lines that apply, with real counts): "‹N› open tasks stay as they are"; decided (Q-008): "‹N› background run(s) stop now; their conversations are kept." and "‹N› conversation(s) in the Claude desktop app keep running there."; decided, Q-015: "‹N› tasks are due in the next 7 days and leave Due dates"; "‹N› questions from Claude stop showing in Waiting for you". The word "paused" is not used.
Footer: Cancel, **Archive project** (primary).
Result: flows/archive-and-unarchive.md.

## Delete ‹project›? (not mocked)
Decided (Q-006). `alertdialog`, focus on Cancel.
Title: "Delete ‹name›?" Description: "‹name› and its ‹N› tasks are removed from Command Center. The folder and its files stay on disk." When the project has background runs: "‹N› background run(s) stop." When it has no tasks the task part reads "‹name› is removed from Command Center."
Footer: Cancel, **Delete project** (danger).
Result: the project and its tasks are removed; Home opens; toast "Deleted ‹name›" with **Undo**, which stays until Juan closes it or another toast replaces it (decided, Q-047) and restores the project and every task (columns, order, conversation links); Ctrl+Z also runs it. Once that toast is gone the project's folder is remembered so it is not imported again (R-PROJ-3). See flows/delete-project.md.

## Command bar
Job: plain English to an action (R-CMD-1). Opened from: CommandTrigger on Home, Ctrl K anywhere (prototype behavior), and from no other place.
Layout: a spark icon, the input (label "Tell Claude what to do", visually hidden), Esc key hint; then "Claude understood" with Command (Tag), Title, Project (dot + name), Due (mono); footer "Enter to ‹action in lower case›" ("Enter to add task", "Enter to start in Claude", "Enter to move to Done"; CR-010) and the primary action (label from the command: Add task, Start in Claude, Send to the Assistant, Start conversation, Go to ‹page›, Move to ‹status›).
States: empty (examples list), reading ("Reading…"; Enter disabled; Q-019), understood, not understood ("Couldn't tell what to do. Try "add a task to Dashboards: …"" with **Edit in form**), Claude unavailable (same, plus the reason). Commands in v1 (Q-020): add task, start in Claude, note / sync, talk to Claude about, open a page or project, move a task to a status.
Rules: Claude only parses; the app performs the action (R-CMD-1). Archived projects are not offered (SPEC). Nothing happens until Juan presses Enter or the button.

## Toasts
See components/molecules/Toast.md for timing and queue (Q-025). Mocked: "Archived Playground" + Undo (success), "Saved CLAUDE.md" (success), "Loaded newer data saved in another tab" (info), "Claude needs an answer in Dashboards" + action (warning; the action is "Respond", Q-036).
Timing (decided, Q-047): toasts with an action stay until closed or replaced; toasts without one close after 5 s. Full list of toasts used by these requirements: Task added to ‹project› · Pending [View] · General task added [View] · Archived ‹project› [Undo] · Unarchived ‹project› · Created ‹project› · Deleted ‹project› [Undo] · Deleted ‹task› [Undo] (Q-016) · Saved CLAUDE.md · Created CLAUDE.md in the project folder · Copied this week's notes · Copied ‹week› · Copied path · Moved “‹task›” to ‹status› · Moved to ‹project›. The conversation stays with the task. · Reply sent. Claude is working again. · Claude finished “‹task›”. It is ready for review. [Open] · Claude needs an answer in ‹project› / Claude needs answers in ‹N› tasks [Respond] (Q-046) · Claude replied about “‹task›” [Open] · Opening Claude desktop with this task. Press send there. · Couldn't start Claude: ‹reason› · Couldn't send your reply: ‹reason› · Couldn't open it in Claude: ‹reason› · Loaded newer data saved in another tab · Couldn't save: ‹reason›. Your change is still here; try again. · Note deleted [Undo] · Moved to ‹client› · Removed ‹client›. Past notes keep it. [Undo] · Instructions saved. They apply from your next message. · Couldn't copy. Your browser blocked the clipboard.

## Priority
Add task, Archive, Delete project, Command bar, New project, toasts: Must. More options: Should (Start in Claude covers the default path).

## Questions (all decided 2026-10-17)
Decided: Q-012, Q-015, Q-019, Q-020, Q-025, Q-033, Q-034, Q-035, Q-036, Q-040, Q-041, Q-001, Q-002, Q-006, Q-008.
