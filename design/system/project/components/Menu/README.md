# Menu

A button that opens a short list of actions.

**Level:** Molecule

**Use:** The ⋯ on Weekly sync notes (Assistant instructions, Clients), page-header overflow (PageHeader rule: more than three actions), and the TaskCard grip's Move menu (Q-049, decided D).

**Avoid:** Not for navigation between pages; not for choices that stay selected (use `Segmented` or `Select`).

**You provide:** `label`, `icon` (icon-only trigger) or `children` (labelled trigger), `items` `[{label, icon, hint, onSelect, danger, disabled} | {separator} | {heading}]`, `align` (`end`), `variant`, `size`, `triggerTitle`, `triggerRole`, `triggerClassName`, `onTriggerKeyDown` (the grip uses it so Space starts a drag instead of opening the menu).

**States:** Closed, open, item hover/focus, disabled item, danger item, light and dark.

**Accessibility:** Menu button pattern: `aria-haspopup="menu"`, `aria-expanded`; items `role="menuitem"`; arrows move, Escape closes and returns focus; 44px items.
