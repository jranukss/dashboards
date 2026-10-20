# IconButton (atom)
Status: reviewed.

- **Purpose:** a square icon-only button for secondary controls (Close, Refresh calendar, the notebook ⋯ menu, Edit note).
- **Where it appears:** dialog and drawer headers, AgendaPanel, Weekly sync header, note rows.
- **Content and data:** `icon` and a required `label` (accessible name and tooltip).
- **Behavior:** click, Enter, Space; tooltip on hover and on keyboard focus.
- **States:** default, hover, focus, active, disabled; loading (Refresh while refreshing: spinning icon, `aria-busy`, not clickable); read-only (hidden on archived surfaces, except Close); empty, error, live, overflow: n/a; light and dark.
- **Rules:** never for a primary action.
- **Accessibility:** `md` is 44x44; `sm` (32) only inside rows; name from `label`; visible focus ring.
- **Acceptance criteria:**
  1. Given the drawer's Close IconButton, then a screen reader announces "Close, button".
  2. Given an IconButton with no `label`, then it fails review (negative; the prop is required).
- **Priority:** Must.
- **Questions (decided):** none.
