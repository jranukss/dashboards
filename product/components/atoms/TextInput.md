# TextInput (atom)
Status: reviewed.

- **Purpose:** a single-line input at control height (44px).
- **Where it appears:** Add task Title, New project Folder and Name, Context Name, the drawer title, client names.
- **Content and data:** value from the store; placeholders show an example, never the label. Maximum lengths: task title 200, project name 60, client name 60 characters.
- **Behavior:** typing; Enter submits the enclosing dialog; Escape inside a dialog closes it; outside dialogs, saving follows Q-013.
- **States:** default, hover, focus, disabled, invalid (`aria-invalid` and error text through Field), read-only (archived), overflow (text scrolls inside), light and dark. Loading, empty, live: n/a.
- **Rules:** always inside a Field with a visible label.
- **Accessibility:** label through Field `htmlFor`; error linked with `aria-describedby`; border 3:1 (`line-control`).
- **Acceptance criteria:**
  1. Given an empty required title on submit, then the input has `aria-invalid="true"` and the error is announced.
  2. Given a TextInput with no visible label, then it fails review (negative).
- **Priority:** Must.
- **Questions (decided):** Q-013.
