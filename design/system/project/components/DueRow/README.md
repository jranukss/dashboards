# DueRow

A task with a due date: a date block, the title, project, status and how far away it is.

**Level:** Molecule

**Use:** Due dates page: Overdue, Today, Tomorrow, Next 7 days, Later, and the No due date list (no `day`: the block says "No date"). `late` turns the distance red with an alert icon.

**Avoid:** No owner tag. Never for Done tasks.

**You provide:** `day`, `month` ("Oct · Sat"), `title`, `project` (none = "General task"), `status`, `relative`, `late`, `fullDate`, `label`, `onClick`.

**Date block:** never wraps. It is at least 56px wide and grows with its text ("Oct · Sat"), with `white-space: nowrap`.

**States:** Default, hover, focus, late, no date, overflow (title ellipsis), light and dark.

**Accessibility:** One button. Its name is built from the visible content in visible order (WCAG 2.5.3 Label in Name, TR-005): "24 Oct · Sat 1:1 with Kevin Dashboards Pending in 7 d", plus hidden text at the end for what the layout implies, ", due Sat, Oct 24" (`fullDate`). Do not set `aria-label` (the `label` prop exists only to override it). Lateness is the visible word ("2 d late") plus an icon, not only red.
