# NavItem (molecule)
Status: reviewed.

- **Purpose:** one sidebar row: icon or project dot, label, optional count or short note.
- **Where it appears:** Sidebar; also reused as the collapsed "Previous weeks" and "No due date" rows (as a disclosure).
- **Content and data:** label (ellipsis after one line, full name in a tooltip); `meta`: open-task count for projects and General tasks (mono), "due Tue" for the notebook, the Due dates count: tasks due today or overdue, hidden at zero, red when anything is overdue (Q-010); archived rows `faded` with no count.
- **Behavior:** click or Enter navigates (`href`) or toggles (`onClick`, for Archived projects and disclosures).
- **States:** default, hover, focus, active (accent-soft fill, accent-ink text), muted (New project, Archived projects), faded (archived project), overflow (ellipsis), light and dark. Disabled, loading, error, live: n/a. Empty: a project with no open tasks shows `0` in muted mono, as mocked; the Due dates count follows Q-010.
- **Rules:** no nesting. Counts are open tasks (design system).
- **Accessibility:** links with `aria-current="page"` when active; disclosure rows are buttons with `aria-expanded`; counts read as "‹label›, 5 open tasks"; 44px rows.
- **Acceptance criteria:**
  1. Given Juan is on Playground, then its row has `aria-current="page"`.
  2. Given Archived projects is collapsed, then its row has `aria-expanded="false"` and archived rows are not in the tab order (negative).
- **Priority:** Must.
- **Questions (decided):** Q-010.
