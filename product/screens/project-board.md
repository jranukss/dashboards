# Project board

Mockup: canvas `redesign` → "Project · Board" (`v2-Board.dc.html`). Status: reviewed (Q-001, Q-002, Q-004, Q-005 decided 2026-10-17).

## Job
Show one project's tasks by status so Juan can add work, start Claude on it, follow it, answer it, and reorder or move it by dragging.

## Entry points
- Sidebar → project name. Home → project card. Breadcrumb from Context tab ("Board" tab).
- Task drawer → project name link.
- Unarchive (lands here). Command bar: "open ‹project›".
- After Add task with "View" in its toast.

## Layout and order of importance
1. **PageHeader**: crumbs "Home / Projects"; title with the project mark (project colour); meta line with the full folder path in mono (cut at the end with an ellipsis when too long; the full path is in a tooltip and is read in full by screen readers) and a `CLAUDE.md` Tag (outline, mono). The Tag opens the Context tab. When the folder has no CLAUDE.md the Tag shows a plus icon (as in the mockup) and its accessible name is "Create CLAUDE.md".
   - Actions: **Add task** (primary) and **Archive project** (secondary; the mockup's label "Archive" is renamed to match the design system's "buttons say exactly what happens"). No "Run task with Claude" button (decided, Q-001).
2. **StatusBar** (`lg`) with a text summary under it: "1 in progress · 4 in review · nothing waiting on you". Waiting is named first when it is not zero ("1 waiting on you · …").
3. **Tabs**: Board (count = open tasks) and Context.
4. Hint: "Drag cards to reorder or move them · tasks with a Claude conversation move on their own".
5. **Board** with five lanes: Pending, In progress, Waiting for you, In review, Done. Pending ends with "Add task" (opens Add task with this project). Done shows tasks done in the last 7 days and ends with "Show older (N)" (decided, Q-005).

## What Juan should notice first
Any card in Waiting for you (waiting dot, question, Respond; the dot pulses 3 times when the question arrives, Q-048). Then cards with live activity.

## Behavior
- Card click (not on the action, not a drag) opens the task drawer over the board; the URL changes so Back closes it.
- Card action: one of Start in Claude, Open conversation, Respond (components/molecules/TaskCard.md).
- Drag and drop: hard requirement, see flows/move-task.md and R-TASK-4/5.
- Statuses of linked tasks update from Claude every 3 seconds (R-CL-20) without a reload; a card that changes column on its own goes to the top of its new column (SPEC).
- Manual moves of linked tasks (decided, Q-004): the move sticks until Claude shows new activity in that session; then live status takes over again.
- No branch, worktree or pull request controls anywhere on this page (decided, Q-002: LATER).

## Whole-screen states
- **No tasks**: every lane shows its header with `00`; Pending shows EmptyState "No tasks in ‹project› yet" with "Add task"; while it shows, the lane's own Add task row is hidden, so Add task appears once (CR-011). Lanes are never hidden (Board guideline).
- **Loading**: header renders; lanes show skeleton cards.
- **Folder missing** (R-OS-11): warning Banner "This project's folder isn't on this machine any more: ‹path›." with **Change folder** (to Context). Start in Claude buttons explain the same reason (R-CL-6).
- **Archived**: see screens/archived-project.md (separate screen).
- **Saved elsewhere** (R-DATA-3): info toast "Loaded newer data saved in another tab"; the board re-renders from the newer data.

## Narrow window (decided, Q-018)
Lanes keep a fixed width and the board scrolls sideways (lanes never scroll on their own). Header actions wrap under the title.

## Exits
Drawer, Context tab, Add task dialog, Archive confirmation, desktop app (Start in Claude / Open conversation / Respond), Home via crumb.

## Acceptance criteria
1. Given Playground has 1 task In progress and 4 In review, when its board opens, then the StatusBar shows two segments, the summary reads "1 in progress · 4 in review · nothing waiting on you", and the Board tab shows `5`.
2. Given the folder has no CLAUDE.md, when the board renders, then the header Tag reads "CLAUDE.md" with a plus icon and activating it opens the Context tab on the Create CLAUDE.md state.
3. Given Juan clicks a card (no movement over 5 px), then the task drawer opens for that task and focus moves into it.
4. Given Claude finishes a linked task, then within 3 seconds the card moves to the top of In review without a reload.
5. Given Juan presses Archive project, then the Archive confirmation opens; the project is not archived until he confirms.
6. Given the project has no tasks, then all five lanes still show, each with `00`.
7. Given the project's folder no longer exists, when Juan presses Start in Claude, then no Claude process or deep link starts and the reason "not on this machine any more" is shown.
8. Given Juan drags a task in In review back to Pending, then it stays in Pending on the next status checks, and moves only when Claude shows new activity in its session.
9. Given a task was done 8 days ago, then it is not in the Done lane until Juan presses "Show older (N)", and it is not in the StatusBar.
10. Given the header, then it shows no "Run task with Claude" button (negative).

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: Q-018, Q-030, Q-001, Q-002, Q-004, Q-005.
