# Combobox (molecule)
Status: reviewed (new in design system version 1792459563-db41).

- **Purpose:** a searchable picker so Juan can find a project by typing once the list is too long for a Select.
- **Where it appears:** wherever a project list has more than 12 options (the design system's Select limit, components/atoms/Select.md): Project in the Add task dialog, Project in the task drawer, and the Due dates filter (All tasks · General tasks · each project, Q-011). With 12 options or fewer, those places use Select. Projects are imported automatically (R-PROJ-1), so the switch can happen without Juan doing anything.
- **Content and data:** options from the store, active projects only (archived projects never appear). Each option shows the project's colour dot and name. Fixed entries come first and are never filtered out of order: "No project (general)" in Add task and the drawer; "All tasks" and "General tasks" in the Due dates filter. Projects follow, alphabetically ignoring case (Q-027). Names longer than the field are cut with an ellipsis in the closed field and wrap in the open list. The list shows about 8 rows and scrolls inside.
- **Behavior:**
  - Clicking the field or typing opens the list. Typing filters it to options whose name contains the typed text, ignoring case and accents; the fixed entries stay listed while they match.
  - Up and Down move the highlight; Enter or a click picks; Escape closes the list and keeps the previous value (a second Escape is handled by the dialog or drawer as usual).
  - Leaving the field without picking keeps the previous value; the typed text is cleared.
  - When nothing matches, the list shows "No project matches" and Enter does nothing.
  - What a pick does depends on where it is: in the drawer it applies when the field is left (Q-013) and follows the project-change rules (Q-037); in Add task it applies on submit, preselected with the last project used (Q-033); in the Due dates filter it filters at once.
- **States:** closed, open, filtered, no match ("No project matches"), focus, hover on an option, selected option, disabled (the drawer's Project while a Claude session is linked to a project folder, with the hint "Linked to a Claude session in ‹folder›", Q-037), read-only (archived project drawer: disabled, value shown), light and dark. Loading: n/a (options come from the store already loaded). Error: n/a (a pick that fails to save shows the usual "Couldn't save" toast). Live: n/a. Overflow: long names, many projects (list scrolls).
- **Rules:** same project rules as Select; an archived project is never an option (R-PROJ, settled archive rule). The value is always one of the options; free text is never saved as a project.
- **Accessibility:** ARIA 1.2 combobox with a listbox (`role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, options with `aria-selected`), following the WAI-ARIA Authoring Practices combobox pattern (https://www.w3.org/WAI/ARIA/apg/patterns/combobox/). Labelled by its visible Field label (WCAG 3.3.2). The number of matches is announced politely as Juan types ("3 projects"). Focus stays in the input while the highlight moves. Options are at least 44px tall on touch (WCAG 2.5.8 needs 24px; the product targets 44px). Text and the dot meet 4.5:1 and 3:1 in both themes. No motion beyond opening the list.
- **Acceptance criteria:**
  1. Given 13 or more options in a project list, when Juan opens Add task, then Project is a Combobox; given 12 or fewer, then it is a Select.
  2. Given 20 active projects, when Juan types "dash" in Project, then only projects whose name contains "dash" (any case) are listed, after "No project (general)" if it matches.
  3. Given Juan types text that matches nothing, then the list says "No project matches", and Enter does not pick anything or close the dialog (negative).
  4. Given Juan presses Escape with the list open, then the list closes and Project keeps its previous value.
  5. Given a project is archived, then it is not an option in any Combobox (negative).
  6. Given a keyboard user, then Tab reaches the field, Down opens and moves through the list, Enter picks, and a screen reader announces the highlighted option and the match count.
- **Priority:** Must (projects are imported automatically, so the list can pass 12 without Juan adding any).
- **Questions:** none.
