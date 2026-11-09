# E06 · Tasks and boards: add, drag, move, drawer, General tasks, Due dates

Status: in progress (T06.12 todo; T06.01 to T06.11 done)

## Goal
Tasks are added through one dialog, moved by drag and drop (mouse, touch, keyboard) or the grip's Move menu, edited in the task drawer, and listed on General tasks and Due dates.

## What Juan can verify when it is done
- Add task from any page; the card lands at the bottom of Pending.
- Drag a card to reorder and to another lane between two cards; reload: it stays.
- In a short window, hold a dragged card near the top or bottom edge: the page scrolls and the drop lands where aimed.
- Click a grip: the Move menu moves the card without dragging.
- Open a card: the drawer edits title, details, status, project, due date and priority; Delete task has Undo.
- General tasks shows three lanes; Due dates groups tasks Overdue to Later.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T06.01](T06.01-add-task-dialog.md) | Add task dialog | T05.02, T04.02 | agent | M | no |
| [T06.02](T06.02-drag-layer.md) | Drag and drop on boards (hard requirement) | T05.02, T02.04 | agent | M | no |
| [T06.03](T06.03-grip-move-menu.md) | Move menu on the card grip | T06.02 | agent | S | no |
| [T06.04](T06.04-task-drawer-shell.md) | Task drawer: header, title, details and fields | T06.01 | agent | M | no |
| [T06.05](T06.05-drawer-history-delete.md) | Task drawer: History and Delete task with Undo | T06.04 | agent | S | no |
| [T06.06](T06.06-general-tasks-page.md) | General tasks page | T06.02, T06.04 | agent | S | yes |
| [T06.07](T06.07-due-dates-page.md) | Due dates page | T06.04, T02.07 | agent | M | yes |
| [T06.08](T06.08-vertical-autoscroll.md) | Autoscroll while dragging: page scrolls up and down; narrow edge bands (BUG-042) | T06.02 | agent | M | no (T06.03 also edits DragBoard.tsx) |
| [T06.09](T06.09-drag-tests-sync-points.md) | Drag tests wait on the board, not the clock (autoscroll drops) | T06.08 | agent | S | yes (tests only) |
| [T06.10](T06.10-drawer-flush-pending-due.md) | Task drawer keeps a Due change made just before closing (BUG-050, BUG-051) | T06.04 | agent | S | no (TaskDrawer.tsx; run before T06.05) |
| [T06.11](T06.11-cross-lane-drop-below-centre.md) | A cross-lane drop just below a card's centre lands below that card (BUG-062) | T06.08, T06.09 | agent | S | yes (only ticket editing DragBoard.tsx now) |
| [T06.12](T06.12-in-lane-drop-under-load.md) | An in-lane drop lands below the target even on a busy machine (BUG-065) | T06.11 | agent | S | yes (only ticket editing DragBoard.tsx now) |
