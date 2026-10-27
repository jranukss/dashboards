# PageHeader

The top of a page: breadcrumb, title with the project mark, a meta line and the page's actions.

**Level:** Organism

**Use:** Every page. Home uses `size="xl"`. Archived projects pass `faded` and no actions.

**Avoid:** No more than three actions and one primary; put the rest behind a `Menu`. No Run task with Claude button (Q-001).

**You provide:** `title`, `color`, `faded`, `crumbs` `[{label, href?}]`, `eyebrow`, `meta` (node), `actions` (node), `size`.

**States:** Default, long title (wraps), long path (ellipsis, full in tooltip), narrow (actions wrap below), light and dark.

**DOM order (TR-013):** crumb, eyebrow, title, `actions`, then `meta`. A grid puts `actions` in the right column at the title's baseline (below the meta line under 640px), so Tab reaches Add task and Archive project before any link inside `meta` (WCAG 2.4.3).

**Accessibility:** One `h1`; breadcrumb is a `nav` "Breadcrumb" with an `ol` and `aria-current="page"` on the last crumb; the mark is `aria-hidden`.
