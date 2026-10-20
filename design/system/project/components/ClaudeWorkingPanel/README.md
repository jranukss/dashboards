# ClaudeWorkingPanel

"Claude is working on": one row per task with a live Claude session; each row opens that task.

**Level:** Organism

**Use:** Home's side column under the agenda (Q-021). Rows: task title, then "‹project› · running 6 min" or the current activity; general tasks only while Claude replies ("General task · replying"). Stays visible when empty so the layout does not jump.

**Avoid:** Not for tasks without a live session. Takes data as props and never fetches.

**You provide:** `items` `[{id, title, project, color, running, activity, href | onOpen}]`, `limit` (5), `showAll`, `onShowAll`, `title`, `loading`.

**States:** Empty ("Claude isn't working on anything right now."), rows, many ("Show N more"), loading, light and dark.

**Accessibility:** `section` labelled by its heading; rows are a list of links named "‹title›, ‹project› · running 6 min"; changes are not announced; 44px rows.
