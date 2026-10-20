# PageHeader (organism)
Status: reviewed (Q-001 decided 2026-10-17).

- **Purpose:** the top of every page: breadcrumb, title (with the project mark on project pages), a meta line, and the page's actions.
- **Where it appears and content:**
  - Home (`xl`): date and clock, greeting, questions and next meeting; Add task only (no Run task with Claude, Q-001).
  - Project: "Home / Projects", project name with mark, folder path, CLAUDE.md tag; Add task, Archive project (no Run task with Claude, Q-001).
  - Archived project: "Home / Archived projects", name in `ink-2`, faded mark, path; no actions.
  - General tasks: title, description; Add task.
  - Weekly sync notes: overline "Notebook", title, week range, due tag, note count; Copy this week, ⋯.
  - Due dates: title, description; filter and Add task.
- **Behavior:** crumbs with `href` navigate; actions per page.
- **States:** default; long title (wraps to two lines); long path (ellipsis, full in tooltip and accessible name); narrow (actions wrap below); light and dark. Others n/a.
- **Rules:** at most one primary and three actions; the rest go behind a ⋯ button.
- **Accessibility:** one `h1` per page; breadcrumb `nav` named "Breadcrumb" with `aria-current` on the last crumb; the project mark is `aria-hidden`.
- **Acceptance criteria:**
  1. Given any page, then exactly one `h1` exists and it is the page title.
  2. Given a project page, then the header shows no branch, remote or Git information (negative; settled).
  3. Given more than three actions are needed, then the extra ones are behind ⋯.
- **Priority:** Must.
- **Questions (decided):** none (Q-001 decided).
