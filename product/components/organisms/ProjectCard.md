# ProjectCard (organism)
Status: reviewed (Q-005 decided 2026-10-17).

- **Purpose:** a project at a glance on Home: mark, name, folder, status bar and a one-line summary; opens the board.
- **Where it appears:** Home, Projects grid (two or three per row; one on narrow windows); active projects only, alphabetical (Q-027).
- **Content and data:** name (one line, ellipsis); short folder path (last two segments, mono, e.g. "Documents/dashboards"; full path in the tooltip); StatusBar (Done: tasks done in the last 7 days, Q-005); summary in this order: in progress, waiting, in review, pending ("1 in progress · 4 in review"); "No tasks yet" when it never had a task, "All done" when every task is Done (Q-028). `summary` overrides are not used in v1.
- **Behavior:** the whole card is a link to the project board; Enter opens it.
- **States:** default, hover (raised), focus, no tasks, all done, waiting (the summary keeps the order above; the waiting segment's colour carries the attention), light and dark. Disabled, loading (skeleton), error, live, read-only, overflow: as described.
- **Rules:** no Git details (settled); counts agree with the sidebar and the board.
- **Accessibility:** a link named "‹name› ‹folder› ‹summary›", built from its visible text in reading order (no aria-label, WCAG 2.5.3, same rule as TR-005); the status bar is aria-hidden because the summary already says the same thing (TR-007, option A).
- **Acceptance criteria:**
  1. Given Dashboards has 1 pending and 1 waiting, then its card summary and bar match its board, and the sidebar shows 2.
  2. Given a project that never had a task, then the card does not say "All done" (Q-028).
  3. Given an archived project, then it has no card (negative).
- **Priority:** Must.
- **Questions (decided):** Q-027, Q-028, Q-005.
