# Segmented (molecule)
Status: reviewed.

- **Purpose:** a one-of-few choice shown as joined buttons.
- **Where it appears:** Priority (Add task, drawer); Runs in (the More options dialog in the task drawer, Q-001).
- **Content and data:** up to four options. Priority options: None, Low, Medium, High (decided, Q-012). Runs in: "Claude desktop app" (default), "In the background".
- **Behavior:** click selects; arrow keys move and select within the group; in the drawer the choice saves when the choice is made (Q-013).
- **States:** default, hover, focus, selected, disabled, read-only, light and dark. Loading, empty, error, live, overflow: n/a.
- **Rules:** more than four options use Select.
- **Accessibility:** radio group named by `label`; selected state not by colour alone; each segment 44px tall.
- **Acceptance criteria:**
  1. Given focus on Priority, when Juan presses Right, then the next level is selected.
  2. Given five options, then Segmented is not used (negative).
- **Priority:** Must.
- **Questions (decided):** Q-012, Q-013.
