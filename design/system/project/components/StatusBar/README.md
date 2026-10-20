# StatusBar

A segmented bar that shows a project's tasks by status, in status order.

**Level:** Molecule

**Use:** On project cards and the project header (with the text summary under it).

**Avoid:** Not a progress bar toward a goal.

**You provide:** `counts` `{pending, progress, waiting, review, done}` (Done = last 7 days), optional `size="lg"`, `label`.

**States:** Default, empty ("No tasks", no segments), light and dark.

**Accessibility:** `role="img"` with a text label built from the counts.
