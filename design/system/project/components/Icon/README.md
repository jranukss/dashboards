# Icon

A 24-grid stroke icon from the Command Center set, drawn in `currentColor`.

**Level:** Atom

**Use:** Beside labels in buttons, nav items and panel headings. Size 16 in controls, 18 in panel headings, 12 inside badges. 32 names in `CC.icons`; `settings` (gear, the Settings nav item), `stop` (Stop a background run) and `alert` (warnings, overdue, errors) were added in the 2026-10-19 review.

**Avoid:** Never use emoji or a second icon family. Icon-only controls go through `IconButton`, which supplies the accessible name.

**You provide:** `name` (one of `CC.icons`), optional `size`, `strokeWidth`, and `label` when the icon carries meaning on its own.

**States:** Default only; it inherits colour from its parent.

**Accessibility:** Decorative icons are `aria-hidden`; with `label` it is `role="img"` with that name. 3:1 against its background when it is the only signal (WCAG 1.4.11).
