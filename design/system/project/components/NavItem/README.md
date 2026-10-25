# NavItem

One row of the sidebar: an icon or project dot, a label and an optional count or note.

**Level:** Molecule

**Use:** Main pages use icons; projects use their `ColorDot`. Counts are open tasks, in mono. `metaTone="danger"` (Due dates with something overdue) adds an alert icon to the red count.

**Avoid:** Do not nest nav items.

**You provide:** `label`, `icon` or `color`, `meta`, `metaLabel` (what the count means, read by screen readers), `metaTone`, `active`, `href` or `onClick`, `expanded` + `controls` (disclosure rows), `muted`, `faded`, `title`.

**States:** Default, hover, focus, active, muted, faded (archived), overdue count, overflow (ellipsis with the full name in `title`), light and dark.

**Accessibility:** Links with `aria-current="page"`; disclosures are buttons with `aria-expanded`; the visible count stays in the name: "Playground 5 open tasks" (WCAG 2.5.3, TR-005); 44px rows.
