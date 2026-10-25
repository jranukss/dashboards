# Tabs

Sections of one page: an underline marks the active one.

**Level:** Molecule

**Use:** A project's Board and Context. With `href` on each tab (each has a URL, Back works) it renders a `nav` of links with `aria-current`; without, an ARIA tablist.

**Avoid:** Not for moving between pages (use `NavItem`). Only two project tabs (no Code tab).

**You provide:** `tabs` `[{id, label, count?, countLabel?, href?}]`, `active`, `onChange`, `label`.

**States:** Default, hover, focus, active, light and dark.

**Accessibility:** Links: `nav` named by `label`, `aria-current="page"`. The visible count stays in the name: "Board 5 open tasks" (TR-005).
