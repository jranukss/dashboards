# Icon (atom)
Status: reviewed.

- **Purpose:** a stroke icon (24 grid, 2px, `currentColor`) that helps Juan scan labels; never the only carrier of meaning unless it has a `label`.
- **Where it appears:** buttons, nav items, panel headings, tags, badges, banners.
- **Content and data:** `name` from `CC.icons` (29 names, including the five added for the redesign: chevron, chevronDown, clock, archive, undo). Sizes: 16 in controls, 18 in panel headings, 12 in badges and tags. `spark` stands for Claude.
- **Behavior:** none (not interactive).
- **States:** default only. Hover, focus, active, disabled, loading, empty, error, live, overflow: n/a (it inherits colour from its parent control). Read-only: n/a. Light and dark: follows `currentColor`.
- **Rules:** no emoji, no second icon family. Icon-only controls use IconButton.
- **Accessibility:** decorative icons are `aria-hidden`; an icon that carries meaning alone gets `label` (its accessible name). Non-text contrast 3:1 when it is the only signal (WCAG 1.4.11).
- **Acceptance criteria:**
  1. Given an Icon inside a labelled Button, then screen readers read only the button label.
  2. Given an Icon with `label="Overdue"`, then it is announced as "Overdue".
  3. Given any page, then no emoji is used as an icon (negative).
- **Priority:** Must.
- **Questions (decided):** none.
