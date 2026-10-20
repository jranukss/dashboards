# EmptyState (molecule)
Status: reviewed.

- **Purpose:** say what an empty area will hold and offer the first action to fill it.
- **Where it appears and copy:**
  - No CLAUDE.md: "This folder has no CLAUDE.md yet" / "Add one to tell Claude what the project is, how to work in it, and what to avoid. It starts from a short template." / Create CLAUDE.md.
  - No general tasks: "No general tasks yet" / "Things that don't belong to a project." / Add task.
  - Project with no tasks (Pending lane): "No tasks in ‹project› yet" / Add task.
  - No projects (Home): "No projects yet" / "Projects appear here when Claude works in a folder, or add one now." / New project.
  - No clients (Weekly sync): "No clients yet" / "Add the clients you report on, or just tell the Assistant about one." / Add client.
- **Content and data:** title, one sentence, optional icon, optional action.
- **Behavior:** the action opens the matching dialog or editor.
- **States:** with action, without action, light and dark; read-only (archived: no action). Others n/a.
- **Rules:** never sample data instead of an empty state (R-DATA-8).
- **Accessibility:** title is a heading at the right level for its section; the action is a real Button.
- **Acceptance criteria:**
  1. Given a fresh install, then Home and General tasks show empty states and no example tasks (negative: no sample data).
  2. Given an archived project with no CLAUDE.md, then the empty state shows without Create CLAUDE.md.
- **Priority:** Must.
- **Questions (decided):** none.
