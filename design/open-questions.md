# Design questions for Juan

All five were answered by Juan on 2026-10-19 (see decisions.md). DQ-001 to DQ-004 are the same decisions as the product owner's Q-049, Q-046, Q-047 and Q-048.

### DQ-001 · How does a mouse user reorder a card without dragging? [blocking]
- Same decision as: Q-049 (product/open-questions.md)
- Affects: TaskCard, Board, flows/move-task.md, WCAG 2.5.7
- Designer's view: option D. Clicking the grip opens a Move menu (Move to top, Move up, Move down, Move to bottom, Move to ‹status›). Enter on the grip opens it too; Space still picks the card up.
- Recommendation: D.
- Answer: D (2026-10-19). There is no drawer Position fallback.
- Mockup: canvas "Project · Board" (one card's menu open) and UI parts › Molecules.
- Status: closed

### DQ-002 · How does the persistent "Claude needs an answer" toast share the queue? [blocking]
- Same decision as: Q-046
- Designer's view: A (it steps aside for short toasts; questions merge into "Claude needs answers in 3 tasks").
- Answer: A.
- Status: closed

### DQ-003 · Do toasts with Undo time out? [blocking]
- Same decision as: Q-047
- Designer's view: A (they stay until closed or replaced; Ctrl+Z undoes while one shows).
- Answer: A.
- Status: closed

### DQ-004 · Does a live dot pulse the whole time, or only when its state starts? [blocking]
- Same decision as: Q-048
- Designer's view: A (3 pulses, about 5 s, then a steady dot with a static ring).
- Answer: A. The pulse is 1.6 s so three pulses (4.8 s) stay inside WCAG 2.2.2's 5 s.
- Status: closed

### DQ-005 · How is a task's title edited in the drawer? [non-blocking]
- Affects: screens/task-drawer.md (Title and Details), components Drawer (`titleAction`), WCAG 4.1.2
- Why it matters: the requirement says the title is editable and that focus moves to the title when the drawer opens. If the heading is itself an always-on text field, opening the drawer drops the cursor into an edit box. Screen readers then announce "edit text", and a stray keypress renames the task.
- Options:
  A. The title is a heading, with a small "Edit title" pen next to it. The pen swaps the heading for a text field: leaving the field saves, Escape reverts. Clean labelling and no accidental edits; one extra click to rename.
  B. The title is always a text field styled as a heading. One click to rename, but the focus and labelling problems above, and it looks editable even on archived projects.
- Recommendation: A, because the drawer opens dozens of times a day to read and rarely to rename.
- Mockup: canvas "Task drawer" (main artboard, and "Task drawer states" #3).
- Answer: A.
- Status: closed
