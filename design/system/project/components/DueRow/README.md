# DueRow

A task with a due date: a date block, the title, project, status and how far away it is.

**Level:** Molecule

**Use:** Due dates page: Overdue, Today, Tomorrow, Next 7 days, Later, and the No due date list (no `day`: the block says "No date"). `late` turns the distance red with an alert icon.

**Avoid:** No owner tag. Never for Done tasks.

**You provide:** `day`, `month` ("Oct · Sat"), `title`, `project` (none = "General task"), `status`, `relative`, `late`, `fullDate`, `label`, `onClick`.

**States:** Default, hover, focus, late, no date, overflow (title ellipsis), light and dark.

**Accessibility:** One button named "‹title›, ‹project›, ‹status›, due ‹date›, ‹relative›"; its parts are `aria-hidden`; lateness is a word and an icon, not only red.
