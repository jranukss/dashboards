# Select

A native select styled to match inputs.

**Level:** Atom

**Use:** Move to, Due dates filter, Terminal, Model, a note's client, and the Project picker while there are 12 projects or fewer.

**Avoid:** Over 12 options: use `Combobox` (the Project picker switches when Juan has more than 12 active projects).

**You provide:** `options` (strings or `{value, label}`), `invalid`, plus any `select` attribute.

**States:** Default, hover, focus, disabled, read-only, invalid, light and dark.

**Accessibility:** Labelled through `Field`; native semantics.
