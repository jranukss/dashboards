# Field

A label, optional hint and one control, stacked, plus the error when the value is invalid.

**Level:** Molecule

**Use:** Wrap every input, textarea, select, date and combobox. The hint says what is optional or what the value is for.

**Avoid:** Do not put help text in the placeholder.

**You provide:** `label`, `htmlFor` (the control id), optional `hint`, `error` (the message; it wires `aria-invalid` and `aria-describedby` onto the child), and the control as `children`.

**Passes to the control:** `aria-describedby` (hint, error), and on error `aria-invalid` plus `invalid`. Works for TextInput, TextArea, Select, DateInput and Combobox (the combobox input receives `aria-invalid`).

**States:** Default, with hint, invalid (error under the control with an alert icon, in `danger`), disabled and read-only (follow the control), light and dark.

**Accessibility:** `<label for>`; hint `<id>-hint` and error `<id>-error` linked with `aria-describedby`; the error is `role="alert"` so it is announced when it appears (WCAG 3.3.1).
