# TextInput

A single-line text input at control height.

**Level:** Atom

**Use:** Always inside a `Field`, which supplies the label, hint and error. Placeholders show an example, never the label.

**Avoid:** No input without a visible label.

**You provide:** Any `input` attribute (`id`, `value` / `defaultValue`, `placeholder`, `onChange`, `disabled`, `readOnly`), plus `invalid`.

**States:** Default, hover, focus, disabled (`surface-2` fill), read-only (archived; `surface-2`), invalid (`danger` border, `aria-invalid`), overflow (scrolls inside), light and dark.

**Accessibility:** Label through `Field`; hint and error through `aria-describedby`; border `line-control` 3:1.
