# Segmented

A one-of-few choice shown as joined buttons.

**Level:** Molecule

**Use:** The session header's View (Chat · Terminal), Priority (None · Low · Medium · High, Q-012), Runs in, Open in Claude uses, Theme. Up to four options.

**Avoid:** More than four options: use `Select`.

**You provide:** `options` `[{value, label}]`, `value` or `defaultValue`, `onChange`, `label` for the group, `disabled`.

**Disabled:** text in `muted`, no hover or pointer, the selected option keeps its check on a flat `surface-2` fill (never opacity on text, so contrast holds).

**States:** Default, hover, focus, selected (raised, with a check), disabled, light and dark; under 400px it fills the width.

**Accessibility:** `role="radiogroup"` named by `label`; one tab stop, arrow keys move and select (roving tabindex); each option 44px tall.
