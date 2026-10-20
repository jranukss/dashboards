# Toast (molecule)
Status: reviewed (Q-025, Q-036 decided 2026-10-17; Q-046, Q-047 decided 2026-10-19; Q-050 decided 2026-10-19).

- **Purpose:** a short confirmation after an action, or a notice that something happened elsewhere, with at most one action (Undo, View, Open, Respond).
- **Where it appears:** bottom centre of every screen. It stays on screen when Juan moves to another page (Delete project opens Home with its Undo toast showing). Full list of messages: screens/dialogs.md.
- **Content and data:** past-tense message repeating the button ("Archived Playground"); tone success, info or warning; one action.
  - The question toast (decided, Q-046): one question reads "Claude needs an answer in ‹project›" with **Respond**, which does what Respond does for that task (flows/answer-claude.md). Two or more unanswered questions merge into one toast, "Claude needs answers in ‹N› tasks", whose **Respond** opens Home scrolled to Waiting for you. The count is the number of tasks in Waiting for you in active projects (it equals the Home header count) and updates as questions arrive or are answered.
- **Behavior:**
  - One toast at a time (design system, Q-025). A new toast replaces the one showing, except as below.
  - Timing (decided, Q-047): a toast **without** an action closes after 5 s; hovering or focusing it pauses that. A toast **with** an action (Undo, View, Open) has no timer: it stays until Juan closes it, uses its action, or the next toast replaces it.
  - The question toast (decided, Q-046) has no timer either and stays until every question is answered or Juan closes it. When another toast appears, the question toast steps aside; when that toast closes, the question toast comes back with the current count. It never replaces another toast (decided, Q-050), so a question never pushes an Undo off the screen; meanwhile the header count, the Waiting for you panel and the Windows notification carry the question. After Juan closes it, it comes back only when a new question arrives.
  - **Ctrl+Z** runs Undo while an Undo toast is showing (decided, Q-047), from anywhere except a text field, where Ctrl+Z keeps undoing typing (platform convention). With no Undo toast showing, Ctrl+Z does nothing in Command Center.
  - Every toast has a Close button. The action runs once and closes the toast.
  - An Undo is possible only while its toast is showing. When the toast is closed or replaced, or Command Center is reloaded or closed, the change it offered to undo is final.
- **States:** success, info, warning; with action (no timer); without action (5 s, paused on hover or focus); question toast (one or merged, stepped aside, back); overflow (wraps to 3 lines, max width 520px); light and dark. Disabled, loading, empty, read-only: n/a. Error: errors that need a decision use a Dialog, not a toast.
- **Rules:** the question toast is the in-app notification R-CL-25 asks for; there is no separate notification stack (one surface, Q-025; CR-012). Never stack more than one (design system). Never the only record of something important (the Waiting panel and the board also show questions). Archived projects raise no toasts (Q-039).
- **Accessibility:** `role="status"` (polite) for success and info, `role="alert"` for warnings; focus is not stolen; the action and Close are reachable with the keyboard, and Ctrl+Z reaches Undo without moving focus. Toasts with an action have no time limit, which meets WCAG 2.2.1 Timing adjustable (https://www.w3.org/WAI/WCAG22/Understanding/timing-adjustable.html); toasts without an action carry no information Juan must act on.
- **Acceptance criteria:**
  1. Given Juan deletes a task, then "Deleted ‹task›" with Undo stays on screen until he closes it or another toast replaces it, however long he waits, and Undo restores the task.
  2. Given an Undo toast is showing and focus is not in a text field, when Juan presses Ctrl+Z, then the change is undone and the toast closes.
  3. Given focus is in the drawer's Details field, when Juan presses Ctrl+Z, then only his typing is undone and the Undo toast stays (negative).
  4. Given "Copied path" (no action) shows, then it closes after 5 s, and not while Juan hovers it (negative).
  5. Given the question toast is showing, when Juan deletes a task, then "Deleted ‹task›" with Undo shows; when he closes it, the question toast comes back.
  6. Given an Undo toast is showing, when Claude asks a question, then the Undo toast stays and the question toast waits (negative: Undo is not replaced; decided, Q-050).
  7. Given three tasks are waiting, then one toast reads "Claude needs answers in 3 tasks", and Respond opens Home at Waiting for you; when two are answered, it reads "Claude needs an answer in ‹project›".
  8. Given Juan closed the Undo toast for a deleted project, then the project cannot be restored (negative).
- **Priority:** Must.
- **Questions:** decided Q-025, Q-036, Q-046, Q-047, Q-050.
