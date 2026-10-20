# StatusBadge (atom)
Status: reviewed.

- **Purpose:** the word and dot for a task status, so status is never colour alone.
- **Where it appears:** lane headers, DueRow, drawer header, drawer History.
- **Content and data:** Pending, In progress, Waiting for you, In review, Done (fixed order and words, settled). `children` may shorten the word only where space is tight; it never renames a status.
- **Behavior:** not interactive.
- **States:** five status variants; light and dark. Hover, focus, active, disabled, loading, empty, error, overflow: n/a. Live: n/a (LiveDot carries live state). Read-only: unchanged.
- **Rules:** no other statuses; general tasks use only Pending, In progress, Done.
- **Accessibility:** the word is real text; the dot is `aria-hidden`; text on the soft fill 4.5:1 in both themes.
- **Acceptance criteria:**
  1. Given status `waiting`, then the badge reads "Waiting for you".
  2. Given any status, then the word is visible (negative: never a dot alone).
- **Priority:** Must.
- **Questions (decided):** none.
