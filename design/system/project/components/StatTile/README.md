# StatTile

A big two-digit count for one status, with a colour rail along its bottom edge.

**Level:** Molecule

**Use:** The All tasks row on Home, one tile per status in status order. The Done tile is labelled "Done · 7 days" (CR-009).

**Avoid:** Not for numbers that are not task counts. Not a link in v1.

**You provide:** `status`, `count`, optional `label`, `srLabel` (what screen readers hear, e.g. "Done in the last 7 days"), `loading`.

**States:** Default, zero (dimmed), Waiting above zero (live dot), loading (skeleton, never `00`), light and dark.

**Accessibility:** Read as "Waiting for you, 1": the leading zero is not read; rail `aria-hidden`.
