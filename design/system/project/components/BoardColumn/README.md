# BoardColumn

One status lane of a board: badge, count, task cards and, for Pending, Add task.

**Level:** Organism

**Use:** Inside `Board`. Done lanes end with "Show older (N)" (Q-005). An empty Pending lane on an empty board shows `empty` instead of its Add task row.

**Avoid:** Lanes never scroll on their own; the board scrolls sideways. Never hidden when empty.

**You provide:** `status`, `children`, `count`, `addable` / `onAdd`, `addLabel` ("Add task to Playground"), `empty`, `olderCount`, `olderOpen`, `onShowOlder`, `dropTarget`, `loading`, `readOnly`.

**States:** Default, drop target (accent outline and tint), empty, read-only ("Nothing here"), Done with older tasks, loading (two skeleton cards), light and dark.

**Loading (TR-012):** no count is drawn (not even `00`) and the section is named "Pending, loading"; the count appears once the tasks are known.

**Accessibility:** `section` named "Pending, 3 tasks" (or "Pending, loading"); Add task is a button named "Add task to ‹project›".
