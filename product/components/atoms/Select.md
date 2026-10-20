# Select (atom)
Status: reviewed.

- **Purpose:** a native select styled like the inputs, for short lists.
- **Where it appears:** Project in Add task and the drawer, Move to in the drawer, the Due dates filter, Claude model in Settings, a note's client.
- **Content and data:** options from the store; project lists contain active projects only.
- **Behavior:** native keyboard and mouse behavior; in the drawer a change applies when the field is left (Q-013), in dialogs on submit.
- **States:** default, hover, focus, disabled, read-only, light and dark. Others n/a.
- **Rules:** the design system says more than 12 options need a searchable picker. Projects are imported automatically (R-PROJ-1), so the Project select will pass 12: when a project list has more than 12 options, it becomes a Combobox (components/molecules/Combobox.md), which lets Juan type to filter.
- **Accessibility:** labelled; native semantics.
- **Acceptance criteria:**
  1. Given an archived project, then it is not an option in any project picker (negative).
  2. Given 20 active projects, then Juan can type part of a name to find one in the Project picker.
- **Priority:** Must.
- **Questions (decided):** Q-011, Q-027.
