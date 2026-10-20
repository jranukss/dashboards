# Swatch (atom)
Status: reviewed.

- **Purpose:** choose a project colour.
- **Where it appears:** New project and the Context tab, as a row of six inside a "Color" fieldset.
- **Content and data:** the six project colours; `selected` shows a ring and a check.
- **Behavior:** click or Space selects; arrow keys move within the group; on the Context tab the choice saves when the choice is made (Q-013), in New project on Create.
- **States:** default, hover, focus, selected, disabled (archived), light and dark. Others n/a.
- **Rules:** project colours only.
- **Accessibility:** radio group named "Color"; each swatch named by its colour ("Cobalt") with its checked state; selection shown by a check, not colour alone; 44px target.
- **Acceptance criteria:**
  1. Given Juan picks Teal on the Context tab, then the sidebar dot, header mark and project card all turn teal.
  2. Given a screen reader, then each swatch is announced by colour name and checked state (negative: never an unnamed button).
- **Priority:** Must.
- **Questions (decided):** Q-013, Q-035.
