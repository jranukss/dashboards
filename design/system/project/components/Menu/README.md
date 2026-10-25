# Menu

A button that opens a short list of actions.

**Level:** Molecule

**Use:** The ⋯ on Weekly sync notes (Assistant instructions, Clients), page-header overflow (PageHeader rule: more than three actions), and the TaskCard grip's Move menu (Q-049, decided D).

**Avoid:** Not for navigation between pages; not for choices that stay selected (use `Segmented` or `Select`).

**You provide:** `label`, `icon` (icon-only trigger) or `children` (labelled trigger), `items` `[{label, icon, hint, onSelect, danger, disabled} | {separator} | {heading}]`, `align` (`end`), `variant`, `size`, `triggerTitle`, `triggerRole`, `triggerClassName`, `onTriggerKeyDown` (the grip uses it so Space starts a drag instead of opening the menu).

**Width:** the list is as wide as its longest label, at least 220px and at most 360px (or the window minus 32px). A label stays on one line and is cut with an ellipsis past that width; keep labels under about 36 characters, and put long text in `hint` or the `title`, not the label.

**Placement rule (the app implements it; T03.12):** open below the button and aligned to its start edge. If there isn't room below for the whole list, open above (`cc-menu__list--up`). If the list would pass the window's right edge, align it to the button's end edge (`align="end"`). Never let it leave the window: past that, the list scrolls (`max-height: 100vh - 32px`). The menu is not clipped by its container, so a card or lane must not set `overflow: hidden` (TaskCard no longer does; its status rail is rounded instead). Escape closes it and returns focus to the button; arrows move between items.

**States:** Closed, open, item hover/focus, disabled item, danger item, light and dark.

**Accessibility:** Menu button pattern: `aria-haspopup="menu"`, `aria-expanded`; items `role="menuitem"`; arrows move, Escape closes and returns focus; 44px items.
