# Menu

A button that opens a short list of actions.

**Level:** Molecule

**Use:** The ⋯ on Weekly sync notes (Assistant instructions, Clients), page-header overflow (PageHeader rule: more than three actions), and the TaskCard grip's Move menu (Q-049, decided D).

**Avoid:** Not for navigation between pages; not for choices that stay selected (use `Segmented` or `Select`).

**v2 additions (2026-11-18):** `items[].checked` makes a radio menu (`role="menuitemradio"`, `aria-checked`, a check mark on the chosen item; the composer's permission and model pills); `items[].desc` adds a second line under the label; `placement="up"` opens the list above the button; `disabled`; `showLabel` (an icon plus the text, instead of an icon-only button); `triggerLabel` is the accessible name when the visible text alone is not enough (it must start with the visible text, WCAG 2.5.3: "Ask, permission mode"). Focus now follows the pattern: opening (click, Enter, Space or Arrow Down on the button) moves focus to the checked item or the first one, Home and End jump, Escape or choosing an item returns focus to the button, and Tab or a click elsewhere closes the list.

**You provide:** `label`, `icon` (icon-only trigger) or `children` (labelled trigger), `items` `[{label, icon, hint, onSelect, danger, disabled} | {separator} | {heading}]`, `align` (`end`), `variant`, `size`, `triggerTitle`, `triggerRole`, `triggerClassName`, `onTriggerKeyDown` (the grip uses it so Space starts a drag instead of opening the menu).

**Width:** the list is as wide as its longest label, at least 220px and at most 360px (or the window minus 32px). A label stays on one line and is cut with an ellipsis past that width; keep labels under about 36 characters, and put long text in `hint` or the `title`, not the label.

**Placement rule (the app implements it; T03.12):** open below the button and aligned to its start edge. If there isn't room below for the whole list, open above (`cc-menu__list--up`). If the list would pass the window's right edge, align it to the button's end edge (`align="end"`). Never let it leave the window: past that, the list scrolls (`max-height: 100vh - 32px`). The menu is not clipped by its container, so a card or lane must not set `overflow: hidden` (TaskCard no longer does; its status rail is rounded instead). Escape closes it and returns focus to the button; arrows move between items.

**States:** Closed, open, item hover/focus, disabled item, danger item, light and dark.

**Accessibility:** Menu button pattern: `aria-haspopup="menu"`, `aria-expanded`; items `role="menuitem"` (`menuitemradio` when `checked` is set); arrows move, Escape closes and returns focus; 44px items.
