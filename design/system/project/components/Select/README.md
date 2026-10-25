# Select

A native select styled to match inputs.

**Level:** Atom

**Use:** Move to, Due dates filter, Terminal, Model, a note's client, and the Project picker while there are 12 projects or fewer.

**Disabled:** `surface-2` fill, `muted` text, arrow in `line-control`.

**Read-only (`readOnly`):** for archived views that show a value Juan can't change. `surface-2` fill, `ink-2` text (still 4.5:1), no arrow, no hover affordance, `aria-readonly="true"`. It stays focusable and readable by screen readers (a disabled select is skipped by Tab); mouse and keys can't change it (a native select ignores `readonly`, so the component blocks them). Prefer it over `disabled` on archived screens; use `disabled` when an action is blocked for a reason shown beside it (for example the Project select while a session is linked).

**Avoid:** Over 12 options: use `Combobox` (the Project picker switches when Juan has more than 12 active projects).

**You provide:** `options` (strings or `{value, label}`), `invalid`, plus any `select` attribute.

**States:** Default, hover, focus, disabled, read-only, invalid, light and dark.

**Accessibility:** Labelled through `Field`; native semantics.
