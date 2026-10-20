# Due dates

Mockup: canvas `redesign` → "Due dates" (`v2-Due.dc.html`). Status: reviewed (Q-009, Q-010, Q-011 decided 2026-10-17).

## Job
One list of every open task that has a due date, soonest first, so nothing is missed across projects and general tasks.

## Entry points
- Sidebar → Due dates (count decided, Q-010: open tasks due today or overdue; hidden at zero; red when any is overdue).
- Command bar "open due dates".

## Layout
Content column max 840px.
1. **PageHeader**: title "Due dates", meta "Open tasks with a due date, soonest first."; actions: filter Select (visible label "Show"; every control has a visible label, WCAG 3.3.2, CR-010) and **Add task** (primary).
2. Groups (decided, Q-009): **Overdue** (heading in `danger`), **Today**, **Tomorrow**, **Next 7 days**, **Later**; each heading shows its count in mono. Empty groups stay with a dashed line: "Nothing overdue.", "Nothing due today.", "Nothing due tomorrow.", "Nothing else due in the next 7 days.", "Nothing later."
3. **No due date**: collapsed row with count (open tasks without a date). Opening it lists those tasks as DueRows without a date block ("No date").
4. Rows: **DueRow** per task: date block (day number, "Oct · Sat", sentence case (CR-010)), title, project dot and name (or "General task"), StatusBadge, relative distance ("in 7 d", "today", "tomorrow", "2 d late" in red).

## Data rules
- Open = any status except Done. Includes Waiting and In review.
- Excludes archived projects (settled).
- Sort: due date ascending, then priority (High, Medium, Low, None), then title.
- "Today" uses local midnight. A task due today is never "late".
- Filter (decided, Q-011): All tasks (default), General tasks, then each active project.

## Behavior
- Row click or Enter opens the task drawer over this page. Changing the due date in the drawer moves the row to its new group immediately.
- Add task opens the dialog (default project: the last one used, Q-033).

## Whole-screen states
- **Nothing with a date**: every group shows its empty line; No due date shows the count.
- **Filter with no results**: "No open tasks with a due date in ‹filter›."
- **Loading**: skeleton rows.

## Acceptance criteria
1. Given a task due yesterday in Dashboards, then it shows under Overdue with "1 d late" in red, and the sidebar Due dates count includes it.
2. Given a task is Done, then it does not appear on this page in any group.
3. Given a task belongs to an archived project, then it does not appear and is not counted.
4. Given Juan picks "General tasks" in the filter, then only tasks without a project show, and group counts reflect the filter.
5. Given two tasks due the same day, then the High priority one is listed first.
6. Given Juan opens a row and clears its due date, then the row moves to No due date without a reload.

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: Q-009, Q-010, Q-011, Q-012 (sort by priority), Q-033.
