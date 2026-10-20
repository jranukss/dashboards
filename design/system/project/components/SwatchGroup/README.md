# SwatchGroup

The project-colour picker: six swatches as one radio group named "Color".

**Level:** Molecule

**Use:** New project and the Context tab (the pattern appeared twice, so it became a component).

**Avoid:** Project colours only.

**You provide:** `value` / `defaultValue`, `onChange`, `label` (default "Color"), `disabled`, `colors` (defaults to the six).

**States:** Default, focus, selected, disabled (archived), light and dark.

**Accessibility:** Radio group labelled "Color"; one tab stop, arrows move and select; each swatch named by its colour.
