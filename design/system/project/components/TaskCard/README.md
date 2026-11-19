# TaskCard

A task on a board: title, status rail, live state, Claude tag, due date, priority and the one next action.

**Level:** Molecule

**Use:** The action follows the task: Start in Claude (project task, no conversation), Open conversation, Respond (Claude is waiting), Try again (desktop launch pending 2 minutes or more, Q-024), or none. Overdue: `dueState="late"` with `dueLate="2 d late"` turns the date red with an alert icon (R-TASK-6). Archived boards pass `readOnly`.

**Avoid:** No owner field. Never more than one action button. No project dot on a project's own board.

**v2 (2026-11-19):** no new props. A waiting card whose session asks something uses the same `question` block with the question line from product/v2/copy.md (C-ASK: "Run `npm test`?", "Edit calc.py?"); its one button is still Respond, which opens the session at the oldest pending card. A session stopped while it was working or waiting shows its reason in the live line (C-HLP-10, C-HLP-11). There are no "Open in Claude desktop" or "Open in terminal" buttons (TQ-009, TQ-014).

**You provide:** `title`, `status`, `claude`, `live`, `liveTone` (`progress` · `waiting` · `idle` · `error`), `question`, `project`, `due`, `dueState`, `dueLate`, `priority` (`none` · `low` · `medium` · `high`), `action` (`start` · `open` · `respond` · `retry`), `actionLoading`, `onOpen`, `onAction`, `onGripKeyDown`, `moveMenu` and `moveMenuOpen` (Q-049, decided D: Board builds the menu when given `onMove`), `readOnly`, `dragging`, `loading`.

**Clamp:** a title and a question each show 3 lines, then an ellipsis. The full text is in the button's accessible name, the `title` tooltip and the drawer. The card has no `overflow: hidden` (so the grip's Move menu can open past its edge); the status rail has rounded outer corners instead.

**States:** Default, hover (raised), focus (ring around the card), dragging (raised; the app draws the placeholder), live working, live waiting, launch pending (`liveTone="idle"`, no action), launch over 2 minutes (Try again), start failed (`liveTone="error"`), overdue, read-only (no grip, no action, `surface-2`), loading (skeleton), overflow (title 3 lines, question 3 lines), light and dark.

**Accessibility:** An `article`; the title is a button named "‹title›, ‹status›, due ‹date›, ‹priority›" whose hit area covers the card (click opens the drawer); the grip is a separate button "Move ‹title›": click or Enter opens the Move menu (Move to top, Move up, Move down, Move to bottom, Move to ‹status›), Space picks the card up for a keyboard drag, and a pointer drag still drags (WCAG 2.5.7); the action is named "‹label›: ‹title›". Tab order: title, grip, action.
