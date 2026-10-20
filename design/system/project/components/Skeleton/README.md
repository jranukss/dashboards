# Skeleton

A neutral placeholder block shown while data loads, so the page never shows zeros or sample data.

**Level:** Atom

**Use:** First load of Home tiles and panels, board lanes (inside `TaskCard loading`), Due dates rows, Settings rows and the drawer body.

**Avoid:** Never a spinner for a whole page; never longer than the first load. Lists show skeletons, numbers never show `00` before data arrives.

**You provide:** `lines`, `width`, `height`.

**States:** Default; reduced motion (no shimmer); light and dark.

**Accessibility:** `aria-hidden`; the region around it sets `aria-busy="true"`.
