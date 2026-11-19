# Choice

One answer choice: a radio or checkbox row with a label and an optional description.

**Level:** Atom

**Use:** Every option of a Claude question card, plus the "Other" row. Also the right control for a single yes/no checkbox with a sentence of help (for example "Start a Claude session for this task").

**Avoid:** Not for a short fixed choice with no descriptions (use `Segmented`) or a long list (use `Select`). Never nest another interactive control inside the row: extra content (the "Other" text input) goes in `children`, which renders below the row, outside the label.

**You provide:** `label`, `description`, `type` (`radio` default, or `checkbox`), `name` (same name for one radio group), `value`, `checked` or `defaultChecked`, `onChange`, `disabled`, `children`.

**States:** Default, hover, focus (ring around the whole row), selected (accent border and `accent-soft` fill, plus a filled dot or a check, so it is not colour alone), disabled, long text (wraps; long words break), light and dark.

**Accessibility:** A native `input` inside its `label`, so the group, arrow keys (radio), Space (checkbox) and the name come from the browser. The description is linked with `aria-describedby`. The row is at least 44px tall, and the whole row is the click target.
