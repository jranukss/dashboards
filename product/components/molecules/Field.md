# Field (molecule)
Status: reviewed.

- **Purpose:** a label, optional hint and one control, stacked, so every input has a visible label.
- **Where it appears:** every dialog form, the drawer fields, the Context tab, Settings.
- **Content and data:** `label` (sentence case), `hint` ("optional", "where the work lives", "optional, saved as CLAUDE.md"), the control; error text below the control when invalid.
- **Behavior:** clicking the label focuses the control.
- **States:** default, with hint, invalid (error text in `danger`, control `aria-invalid`), disabled and read-only (follow the control), light and dark. Hover, focus, loading, empty, live, overflow: n/a (the control owns them; long hints wrap).
- **Rules:** help text goes in the hint, never the placeholder.
- **Accessibility:** `<label for>`; hint and error linked to the control with `aria-describedby`; errors announced when they appear (`role="alert"` on submit).
- **Acceptance criteria:**
  1. Given an invalid value on submit, then the error text appears under the control and is announced.
  2. Given any form control, then it has a visible label (negative: placeholder-only fields fail review).
- **Priority:** Must.
- **Questions (decided):** none.
