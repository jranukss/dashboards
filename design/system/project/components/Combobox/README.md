# Combobox

A searchable picker for long lists: type to filter, arrows to move, Enter to pick.

**Level:** Molecule

**Use:** The Project picker in Add task and the drawer once Juan has more than 12 active projects (Select's limit). Options can carry a project `color`.

**Avoid:** Twelve options or fewer: use `Select`.

**You provide:** `options` (strings or `{value, label, color}`), `value` / `defaultValue`, `onChange`, `placeholder`, `emptyText` ("No project matches"), `id`, `disabled`.

**States:** Closed, open, filtered, no match, disabled, light and dark.

**Accessibility:** ARIA 1.2 combobox: `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`; listbox options with `aria-selected`; Escape closes; labelled by its `Field`. Focus stays in the input: the open list is `tabindex="-1"`, so it never becomes a Tab stop when it scrolls (BUG-017); options are reached with the arrow keys.
