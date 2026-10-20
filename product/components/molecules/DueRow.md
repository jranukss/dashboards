# DueRow (molecule)
Status: reviewed.

- **Purpose:** one open task with a due date on the Due dates page.
- **Where it appears:** Due dates groups and the No due date list.
- **Content and data:** date block (day number; "Oct · Sat", sentence case (CR-010)), title (one line, ellipsis), project dot and name or "General task", StatusBadge, relative distance: "today", "tomorrow", "in 7 d", "1 d late" (red, `late`). No due date rows show "No date" in the block.
- **Behavior:** the whole row is a button; click or Enter opens the task drawer.
- **States:** default, hover, focus, late, overflow (title ellipsis, full in the accessible name), light and dark. Disabled, loading, empty, error, live, read-only: n/a (archived tasks never appear).
- **Rules:** groups Overdue, Today, Tomorrow, Next 7 days, Later, No due date (Q-009); no owner tag (settled).
- **Accessibility:** accessible name "‹title›, ‹project›, ‹status›, due Sat Oct 24, in 7 days"; lateness is a word ("late"), not only red; 44px+ row.
- **Acceptance criteria:**
  1. Given a task due two days ago, then the row reads "2 d late" in red and its name includes "late".
  2. Given a Done task, then it never appears as a DueRow (negative).
- **Priority:** Must.
- **Questions (decided):** Q-009.
