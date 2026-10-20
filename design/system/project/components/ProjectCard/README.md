# ProjectCard

A project at a glance on Home: mark, name, folder, status bar and a one-line summary.

**Level:** Organism

**Use:** Home's Projects grid, two or three per row, alphabetical. "No tasks yet" when it never had a task, "All done" when every task is Done (Q-028).

**Avoid:** No Git details: projects are just folders.

**You provide:** `name`, `color`, `path` (last two folders), `fullPath` (tooltip), `counts`, `hadTasks`, optional `summary`, `href`, `loading`.

**States:** Default, hover, focus, no tasks yet, all done, loading, light and dark.

**Accessibility:** A link named "‹name›, ‹summary›".
