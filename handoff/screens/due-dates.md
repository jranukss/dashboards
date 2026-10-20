# Due dates

- **Artboards:** "Due dates", "Page states" (filter with no results).
- **Requirements:** product/screens/due-dates.md (AC 1 to 6), R-TASK-6, Q-009, Q-010, Q-011, Q-033, CR-010b/c/d.

## Components in order
1. AppShell + Sidebar (active `due`). The Due count is hidden at 0, and red with an alert icon when anything is overdue (screen readers hear "N due today or overdue").
2. **PageHeader** (content column max 840px):
   - Title "Due dates", meta "Open tasks with a due date, soonest first.".
   - Actions: a visible "Show" label + Select (All tasks, General tasks, then each active project alphabetically; a Combobox once there are more than 12 options), and **Add task**.
3. Groups, in this order: **Overdue** (heading in `danger`), **Today**, **Tomorrow**, **Next 7 days**, **Later**.
   - Each heading is an `h2` overline with its count in mono.
   - Each group holds **DueRow**s, or a dashed empty line: "Nothing overdue.", "Nothing due today.", "Nothing due tomorrow.", "Nothing else due in the next 7 days.", "Nothing later."
4. **No due date**: a NavItem disclosure with a count (collapsed). Open, it lists DueRows without a date ("No date").

## Data and sorting
- Open tasks only (every status except Done), active projects only.
- Sort by due date, then priority (High, Medium, Low, None), then title.
- "Today" is local midnight.
- DueRow: day, "Oct · Sat", title, project or General task, status, relative ("in 7 d", "today", "tomorrow", "2 d late"), late.

## States
- Loading: skeleton rows.
- Nothing with a date: every group shows its empty line.
- Filter with no results: "No open tasks with a due date in ‹filter›."
- Changing a due date in the drawer moves the row live.

## Keyboard path
Show filter → Add task → rows in order (Enter opens the drawer over the page) → No due date disclosure.
