# Task drawer

Mockup: canvas `redesign` → "Task drawer" (`v2-Task-drawer.dc.html`). Status: reviewed (Q-001, Q-002, Q-003, Q-004, Q-008 decided 2026-10-17). The mockup shows only an In progress desktop-app task; the other states below come from SPEC, REQUIREMENTS and the prototype (`features/TaskDrawer.tsx`, `features/TaskChat.tsx`).

## Job
Everything about one task in one place: edit it, start or follow its Claude conversation, answer Claude, see what happened, move it, delete it.

## Entry points
Card click on any board; DueRow; Home's Waiting item title and "Claude is working on" row; toast actions "Open"; command bar results; notifications. The URL includes the task so Back closes the drawer and a link reopens it.

## Structure (top to bottom)
1. **Header** (Drawer eyebrow + title): StatusBadge, Claude Tag (when a conversation exists), project dot and name as a link to its board (or "General task" linking to General tasks); title (`title` style); Close IconButton.
2. **Live banner** (only when a session is live or pending):
   - In progress: accent-soft strip, LiveDot progress, "**Claude is working.** ‹activity›, started N min ago in the Claude desktop app / in the background.", button **Open in Claude**. For background runs also **Stop** (R-CL-34 → task to Waiting with "Stopped by you").
   - Desktop launch pending (R-CL-4): "Opened in Claude desktop · confirm the folder and press send" with **Open in Claude** and, after 2 minutes without a session, "Not started yet? Press send in Claude desktop, or try again." with **Try again**, which opens the deep link again. The launch never times out (decided, Q-024); moving the task out of In progress cancels it (decided, Q-043).
   - Waiting: waiting-soft strip, LiveDot waiting, "**Claude is asking**" + time, the **whole question** (scrolls inside, never cut, R-CL-24).
     - Desktop session: **Respond** opens the desktop app at the conversation (R-CL-30). No reply box, and Command Center starts no process on it (decided, Q-003). The mockup's "Quick reply" on a desktop session is not built.
     - Background session: reply TextArea "Type an answer. It goes to this same session.", **Send reply** (primary, disabled while empty), hint "Enter sends · Shift+Enter for a new line" (Q-029). Sending runs `--resume` in the same folder; toast "Reply sent. Claude is working again."; the task goes to In progress.
   - Archived project (decided, Q-008): a background run that archiving stopped shows a neutral strip "Stopped when the project was archived. The conversation is kept." and its status is Waiting for you from the moment it was stopped (CR-014); a desktop conversation shows "Still running in the Claude desktop app." with Open in Claude. What happens after unarchiving: Q-038.
3. **Title and Details**: the title shows as the drawer's heading with an **Edit title** pen IconButton beside it (decided, DQ-005). Pressing the pen turns the heading into a TextInput with the text selected; Enter or leaving the field saves (Q-013), Escape reverts; afterwards the heading returns and focus goes back to the pen. Read-only: no pen. Details TextArea (placeholder "Anything that helps whoever picks this up"). Saving decided, Q-013 (on blur). Title cannot be empty (reverts).
4. **Fields** (two-column grid, one column when narrow): **Move to** (Select of statuses; project tasks five, general tasks three), **Project** (Select: "No project (general)" then active projects), **Due** (date, Clear; Q-034; missing from the mockup but required by SPEC line 140), **Priority** (Segmented, Q-012).
   - Changing Project (decided, Q-037): allowed while the task has no Claude session in a project folder; for a task with one, the Select is disabled with the hint "Linked to a Claude session in ‹folder›". A general task moved into a project keeps its conversation (SPEC) and its status, and goes to the top of that column. A project task moved to General keeps Pending, In progress or Done; Waiting for you and In review become In progress. Toast "Moved to ‹project›. The conversation stays with the task." (or "Moved to General tasks").
   - Move to: a task that changes column goes to the top of its new column (SPEC). Move to stays status-only; placing a card within a lane is done on the board (drag or the grip's Move menu, Q-049).
5. **No conversation yet** (project task, not Done, no session): dashed card "No Claude conversation yet. Start one and Claude gets this task's title and details; this card then follows it." **Start in Claude** (primary) and **More options** (ghost), which opens the run dialog for this one task: the prompt (prefilled per R-CL-2) and Runs in (Claude desktop app or In the background). No branch, worktree or pull request options (decided, Q-001 and Q-002; see screens/dialogs.md). No "Link an existing session" in v1 (Q-031: dropped; R-CL-13 to R-CL-15 are LATER).
6. **Conversation** (R-CL-33): the conversation so far read from the transcript, as ChatMessages: Juan's prompts, Claude's messages, tool steps collapsed to one line each ("Edited calc.py"). Updates live while open. For a finished session: "Claude's final message" highlighted at the end.
   - General tasks: a **ChatPanel** with composer. No conversation yet: **Talk to Claude about this** opens the composer prefilled with the title and details, editable before sending (SPEC). **Continue in terminal** runs `claude --resume` in the conversations folder (SPEC).
   - Label of Open in Claude (R-CL-31, CR-003), wherever it shows in this drawer (live banner, archived strip, footer): desktop sessions read **Open in Claude**. Background runs and general-task conversations read **Open a copy in Claude**, with the caption "Claude desktop imports a copy of this conversation." When Settings → Opening things is "A terminal", those read **Open in a terminal** instead (no copy is made).
7. **Session** details (when linked): Folder (mono, wraps), Runs in (Claude desktop app / In the background), Model, Started (`Oct 16 · 13:59`). No Unlink in v1 (Q-031).
8. **History**: newest first; time (24-hour, with date when not today), StatusBadge, text ("Moved to In review by Claude", "Created"). R-TASK-1. Missing from the mockup.
9. **Footer**: **Open in Claude** (only when a session exists; it is not repeated in the live banner and the footer at the same time: the footer copy is dropped while a banner shows it), spacer, **Delete task** (danger; label says what is deleted, CR-015; Q-016 decided: deletes at once with an Undo toast, which stays until closed or replaced and answers Ctrl+Z, Q-047).

## Behavior
- Opens from the right over the page with a scrim; focus moves to the title heading (`tabindex="-1"`); Escape or Close or a scrim click closes it; focus returns to the element that opened it.
- Live data: status, activity, question and conversation refresh while open (3 s, R-CL-20); if the task changes column while open, the StatusBadge updates and nothing jumps under the cursor.
- Deleted elsewhere while open: the drawer closes with the info toast "This task was deleted in another tab."
- Read-only (archived project, decided Q-014): all fields disabled, no Start, Respond, Send, Stop, Delete task. The drawer offers Close, plus **Open in Claude** when a desktop conversation is still running (Q-008); opening the desktop app starts, sends and stops nothing. No Open folder (folder actions live on the Context tab) (CR-002).

## States
Pending without conversation · desktop launch pending · In progress (desktop / background) · Waiting (desktop / background / permission prompt "Approve the step in Claude") · In review with final message · Done · general without conversation · general with conversation (idle / Claude replying) · read-only archived · error (Claude could not start: the reason inline under the banner, e.g. "Couldn't start Claude: ‹reason›").

## Accessibility
`role="dialog"`, `aria-modal="true"`, labelled by the task title. Focus is trapped while open. The conversation log is `role="log"` (polite). The question is not live-announced while Juan is typing a reply. All buttons at least 44 px tall (`size="sm"` 32 px only inside cards, never in the drawer). Under reduced motion the drawer appears without sliding.

## Acceptance criteria
1. Given a task Waiting on a background session, when the drawer opens, then the whole question shows (scrollable) and Send reply is disabled until text is typed.
2. Given a task Waiting on a desktop session, then the drawer shows Respond and no reply box, and Respond opens the Claude desktop app at that conversation without starting any `claude` process (Q-003).
3. Given Juan sends a reply on a background session, then the task moves to In progress, the reply shows in the conversation, and the reply box clears.
4. Given Juan sets a due date in the drawer, then the card and Due dates show it without reload.
5. Given Juan moves a general task with a conversation into Dashboards, then it appears on the Dashboards board with its conversation and leaves General tasks.
6. Given a general task, then the Move to list has only Pending, In progress and Done, and no Start in Claude appears.
7. Given Juan presses Delete task, then the task disappears from every view and Undo restores it in the same column and position.
8. Given Juan presses Escape, then the drawer closes and focus returns to the card that opened it.
9. Given the task belongs to an archived project, then no field can be changed and no action that starts, sends to or stops Claude is offered; Open in Claude shows only when a desktop conversation is still running (CR-002).
10. Given Juan picks a status in Move to for a task with a Claude conversation, then the status sticks until Claude shows new activity in that session (Q-004).
11. Given More options, then the dialog has no task picker and no branch, worktree or pull request controls (negative; Q-001, Q-002).
12. Given Juan presses Edit title, types a new title and presses Enter, then the heading shows the new title everywhere and focus is on the pen; given he clears the title and leaves the field, then the old title comes back (negative: a task never has an empty title) (DQ-005).
13. Given an archived project's task, then the drawer shows the title heading with no Edit title pen (negative).

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: DQ-005 (title heading with Edit title), Q-047, Q-049, Q-012, Q-013, Q-014, Q-016, Q-024, Q-043, Q-029, Q-031, Q-032, Q-034, Q-036, Q-037, Q-038, Q-040, Q-001, Q-002, Q-003, Q-004, Q-008.
