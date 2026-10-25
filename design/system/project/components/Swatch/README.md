# Swatch

One project-colour choice; the selected one shows a ring and a check.

**Level:** Atom

**Use:** Inside `SwatchGroup` (New project, Context tab). Use alone only in a custom group that supplies `role="radiogroup"` and arrow keys.

**Avoid:** Not for arbitrary colours.

**You provide:** `color`, `selected`, `onClick`, optional `label` (defaults to the colour name, "Teal"), `tabIndex`, `disabled`.

**Selected:** the ring and check are keyed on `aria-checked="true"` (the component is a radio, not a toggle button).

**States:** Default, hover, focus, selected, disabled (archived), light and dark.

**Accessibility:** `role="radio"` named by its colour with `aria-checked`; selection shown by a check, not colour alone; 44px.
