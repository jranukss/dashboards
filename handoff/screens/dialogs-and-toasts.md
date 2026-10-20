# Dialogs, command bar and toasts

- **Artboards:** "Dialogs and toasts", "More dialogs and command bar states".
- **Requirements:** product/screens/dialogs.md, product/components/organisms/Dialog.md, Toast.md, flows/add-task.md, flows/add-project.md, flows/command-bar.md, flows/archive-and-unarchive.md, flows/delete-project.md, flows/copy-the-week.md, flows/install-claude-hooks.md, Q-001, Q-002, Q-006, Q-008, Q-012, Q-015, Q-019, Q-020, Q-025, Q-033 to Q-036, CR-010, CR-012.

## Shared behaviour (Dialog)
- `aria-modal`, labelled by the title and described by the description.
- Initial focus: the first field in forms, Cancel in destructive confirmations (`role="alertdialog"`), the primary button in other confirmations.
- Tab is trapped. Escape, Close and Cancel cancel. Focus returns to the opener.
- A scrim click closes the dialog only when nothing has been typed.
- Enter submits from a single-line field. Never stacked: "Edit in form" replaces the command bar with Add task.
- Sizes: confirmations 480, forms 560, command bar 760. Below 768px the dialog is a bottom sheet.
- Footer: Cancel (ghost) first, primary last. A destructive primary is the filled danger button.
- Submitting: the primary shows Button `loading` and the fields go read-only. A server refusal shows `error` inline at the top, with the fields kept.

## Dialogs
| Dialog | Fields and buttons | Notes |
| --- | --- | --- |
| Add task (form) | Title (required, max 200; error "Give the task a title."); Details; Project (Select or Combobox; default per Q-033); Due (DateInput + Clear); Priority (Segmented, 4); checkbox "Start a Claude conversation for this task", 44px row, project tasks only, disabled with a reason when the folder is missing. Footer: Cancel, **Add task** (reads "Add and start in Claude" when ticked). | Toast "Task added to ‹project› · Pending" [View] |
| New project (form) | Folder (TextInput mono + **Browse** + the list "Folders Claude has worked in"; checked on blur; errors under the field); Name (prefilled from the folder, max 60); SwatchGroup (least-used colour); Instructions for Claude (only when the folder has no CLAUDE.md). Footer: Cancel, **Create project**. | Errors: R-OS-11 wording, "‹project› already uses this folder" with a link, "Pick a project folder, not ‹kind›." |
| More options (form; from the drawer only) | Title "Start “‹task›” in Claude"; Prompt (prefilled: title, a blank line, details); Runs in (Segmented); the folder plus the permission-mode line. Footer: Cancel, **Start in Claude**. When the prompt is over the limit (R-OS-24) a note under the field (linked with `aria-describedby`, alert icon) reads "Cut to 14,000 characters to fit Claude desktop. The full details stay on the task." One-click Start in Claude shows it in its toast instead. | No task picker, branch, worktree or PR |
| Archive ‹project›? | Description, plus only the lines that apply: open tasks stay; N background runs stop; N desktop conversations keep running; N tasks due in the next 7 days; N questions stop showing. Footer: Cancel, **Archive project** (primary). | Never "paused" |
| Delete ‹project›? (alertdialog) | "‹name› and its N tasks are removed from Command Center. The folder and its files stay on disk." (+ "N background run(s) stop."). Footer: Cancel (focused), **Delete project** (filled danger). | Toast "Deleted ‹name›" [Undo] |
| CLAUDE.md changed on disk | Cancel, Load the disk version, **Overwrite** (danger) | |
| Discard changes to CLAUDE.md? | Keep editing, **Discard** (danger) | |
| Remove Command Center's hooks? | Cancel, **Remove hooks** | Toast "Removed Command Center's hooks" |
| Clients | List of TextInputs with remove IconButtons, "Add a client" + Add (duplicate error), Done | Removal: toast with Undo |
| Assistant instructions | Mono TextArea; Reset to default; Cancel; **Save** | Toast "Instructions saved. They apply from your next message." |
| Copy this week's notes (fallback) | Read-only TextArea with the report selected; Done | Shown when the clipboard is blocked |

## Command bar (Dialog `bare`, 760)
- **Header row:** spark icon, input (hidden label "Tell Claude what to do", 44px, visible focus ring), Kbd Esc.
- **States:**
  - Empty: real examples.
  - Reading: LiveDot + "Reading…", `role="status"`, Enter disabled; after 20 s, "Couldn't reach Claude." with Edit in form.
  - Understood: "Claude understood" + `dl` with Command (Tag), Title, Project (dot + name), Due (mono).
  - Ambiguous: "Which task?" listbox with up to 5 options; arrow keys pick.
  - Not understood: "Couldn't tell what to do. Try “add a task to Dashboards: …”." with **Edit in form** (`role="alert"`).
  - Archived project named: "‹project› is archived." with Unarchive as a secondary action.
- **Footer:** "Enter to ‹action›" with Kbd + the primary action (Add task / Start in Claude / Send to the Assistant / Start conversation / Go to ‹page› / Move to ‹status›).
- Nothing happens until Enter or the button.

## Toasts
- **One `.cc-toast-region`** at the bottom centre; with the drawer open, to the left of the drawer.
- **One toast at a time.** It has a Close button and at most one action. Warning toasts are role alert, the rest role status.
- **Timing (Q-025, Q-047):** a toast without an action closes after 5 s (paused on hover or focus). A toast with an action (Undo, View, Open) has no timer; it stays until closed, used or replaced by the next toast. While an Undo toast shows, Ctrl+Z (outside text fields) runs its Undo; the toast shows the key (`shortcut="Ctrl Z"`).
- **Question toast (Q-046, Q-050):** "Claude needs an answer in ‹project›" (warning, action Respond) is persistent until every question is answered or Juan closes it.
  - When a short toast arrives, it steps aside, the short toast plays, then it comes back.
  - A new question waits behind any toast that has an action (Q-050).
  - Several questions merge into "Claude needs answers in N tasks", whose Respond opens Home's Waiting for you.
- **Queue model for the build:** each message has `persistent` and `hasAction`.
- **Messages:** the full list is in product/screens/dialogs.md. Mocked: Archived Playground [Undo]; Task added to Dashboards · Pending [View]; Saved CLAUDE.md; Loaded newer data saved in another tab; Claude needs an answer in Dashboards [Respond]; Claude needs answers in 3 tasks [Respond]; Deleted “1:1 with Kevin” [Undo, Ctrl Z]; the prompt-cut toast (R-OS-24, on More dialogs).
- **Windows notification (SHOULD, CR-012):** title "Claude needs an answer", body "‹task› · ‹project›", once per question; a click does what Respond does.
