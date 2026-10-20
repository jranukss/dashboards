# Dialog (organism)
Status: reviewed.

## Purpose
A modal for a decision or a short form. Inventory and content of each dialog: screens/dialogs.md.

## Where it appears
Add task, New project, More options (from the task drawer only, Q-001), Archive ‹project›?, Delete ‹project›? (Q-006), CLAUDE.md changed on disk, Discard changes to CLAUDE.md?, Remove Command Center's hooks? (Settings), Assistant instructions, Clients, the command bar (a Dialog without the standard header).

## Content and data
Title (`title` style; questions end with "?"); optional description; body; footer with actions, primary last (Cancel ghost first). Width: 480 for confirmations, 560 for forms, 760 for the command bar.

## Behavior
- Opens over a `scrim`; the page behind is inert.
- Initial focus: the first field in forms; Cancel in destructive confirmations; the primary button in other confirmations.
- Tab cycles inside; Escape, Close (IconButton) and Cancel close without acting; a scrim click closes only when nothing was typed (forms with typed text ignore scrim clicks so nothing is lost).
- Enter in a single-line field submits; Enter in a TextArea adds a line.
- On close, focus returns to the control that opened it.
- Never stacked: a dialog that needs another decision replaces itself (e.g. the command bar's Edit in form closes the bar and opens Add task).

## States
Open; submitting (primary in loading state, fields read-only); invalid (Field errors, focus to the first error); server refused (inline message at the top of the body, fields kept); light and dark; narrow (full width minus 16px gutters, footer buttons stack). Read-only: n/a (dialogs that change archived projects are not reachable).

## Rules
Primary last; one primary; danger primary only for destructive confirmations.

## Accessibility
`role="dialog"` (or `alertdialog` for destructive confirmations), `aria-modal="true"`, labelled by the title and described by the description; focus trapped; 44px targets; reduced motion: no scale animation.

## Acceptance criteria
1. Given any dialog, when Juan presses Escape, then it closes and focus returns to the opener.
2. Given a form with typed text, when Juan clicks the scrim, then the dialog stays open (negative: no lost input).
3. Given a dialog is open, then Tab never reaches the page behind it.
4. Given a destructive confirmation, then focus starts on Cancel.

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: Q-001, Q-006.
