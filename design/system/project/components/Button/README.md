# Button

The action control: primary for the one main action on a surface, secondary for the rest, ghost for low emphasis, danger for destructive.

**Level:** Atom

**Use:** One `primary` per page header or dialog footer. Pair an icon with the label when it helps scanning (Add task, Start in Claude). `size="sm"` only inside cards and rows; on touch screens it grows to 44px.

**Motion:** the 1px press and the colour transitions stop under reduced motion.

**Avoid:** No two primaries side by side. Pass `href` when the button navigates, so it renders a link. On archived surfaces remove action buttons instead of disabling them. `danger` is red text on its own; in a dialog footer (a destructive confirmation) it is filled with `danger` and `on-danger`.

**You provide:** `children` (the label), `variant`, `size`, optional `icon` / `iconAfter`, `href`, `loading`, and any button attribute.

**States:** Default, hover, focus (2px `focus` ring, 2px offset), active (1px press), disabled (show the reason next to it), loading (spinner replaces the icon, label kept, `aria-busy`, a second click does nothing), light and dark.

**Accessibility:** Native `<button>` or `<a>`; the name is the label (an `aria-label` must start with the visible label, WCAG 2.5.3); `md`/`lg` are 44px; text 4.5:1.
