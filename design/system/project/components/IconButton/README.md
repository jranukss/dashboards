# IconButton

A square button with only an icon; its `label` becomes the accessible name and tooltip.

**Level:** Atom

**Use:** Close on dialogs, drawers and toasts, Refresh on the agenda, Edit note, the notebook ⋯ (through `Menu`).

**Avoid:** Never for a primary action; a primary action always has a visible label.

**You provide:** `icon`, `label` (required), optional `variant` (`secondary` · `ghost`), `size`, `loading` (spins the icon, `aria-busy`, not clickable).

**States:** Default, hover, focus, active, disabled, loading, light and dark.

**Accessibility:** `aria-label` and `title` from `label`; `md` is 44x44, `sm` (32) only inside rows and cards.
