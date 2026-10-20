# Board (organism)
Status: reviewed (Q-002, Q-004, Q-005 decided 2026-10-17).

## Purpose
The kanban for one project or for general tasks: one lane per status, drag to reorder or move. The drag behavior is a hard requirement that must never regress.

## Where it appears
Project board (five lanes), General tasks (three lanes), archived project (`readOnly`).

## Content and data
- Lanes: Pending, In progress, Waiting for you, In review, Done (projects); Pending, In progress, Done (general tasks) (R-TASK-2). Empty lanes are never hidden.
- Cards: tasks of that project (or with no project), sorted by `order` ascending within each lane.
- Done lane (decided, Q-005): tasks done in the last 7 days, then "Show older (N)", which reveals older Done tasks in the same lane.
- Scale: must stay responsive with 500 tasks (R-Q-4).

## Behavior
- Drag and drop exactly as flows/move-task.md and SPEC "Drag and drop": mouse 5 px threshold, touch 200 ms hold, keyboard via the grip (Space, arrows, Space, Escape), the grip's Move menu for single-pointer and keyboard moves (decided, Q-049; flows/move-task.md), screen-reader announcements, target lane highlighted, cards make room, `order` set halfway between neighbours, renumbering when the gap is too small.
- A task that changes lane on its own goes to the top; new tasks go to the bottom of Pending.
- Dropping on In progress never starts Claude (R-CL-1).
- Linked tasks (decided, Q-004): a manual move sticks until Claude shows new activity in that session; then live status takes over again.
- The board scrolls sideways when lanes do not fit; lanes never scroll on their own; the page scrolls vertically.
- The component today takes only `columns` and `readOnly`; it needs callbacks for open, action, and move (task id, target status, target index). Engineering note, not a product question.

## States
Default; dragging (source placeholder, highlighted target, others shift); empty board (all lanes `00`, EmptyState in Pending); read-only (no grips, no actions, "Nothing here" in empty lanes, no Add task); loading (skeleton cards); live (cards update from polling, never while that card is being dragged); overflow (sideways scroll; long lanes grow the page); light and dark. Hover/focus: on cards. Disabled, error: n/a (save errors are toasts).

## Rules
R-TASK-2, R-TASK-4, R-TASK-5 (a-e). R-TASK-5(f) is LATER (no pull requests in v1, Q-002). Archived boards cannot be dragged.

## Accessibility
Each lane is a `section` named by its status and count ("Pending, 3 tasks"). Drag announcements: "Picked up ‹task›. Position 2 of 4 in Pending." / "Moved to In review, position 1 of 5." / "Dropped." / "Cancelled." Reduced motion: no slide animations.

## Acceptance criteria
1. Given cards A, B, C in Pending, when Juan drags C above A with a real mouse, then the order is C, A, B and survives a reload.
2. Given Juan drags a card to another lane between two cards, then it lands between them and only its own `order` changes.
3. Given a keyboard-only user, then they can move a card to any lane and position, hearing each step.
4. Given a mouse user who does not drag, then the grip's Move menu can put any card at the top or bottom of its lane, one place up or down, or at the top of any other lane (Q-049).
5. Given the general tasks board, then only three lanes exist and Waiting for you and In review are never shown (negative).
6. Given `readOnly`, then no card can be picked up by mouse, touch or keyboard.
7. Given a linked task finishes while Juan drags another card, then his drag is not interrupted and the finished card moves to the top of In review afterwards.
8. Given 500 tasks across projects, then dragging stays smooth (no visible lag on a mid-range laptop).

## Priority
Must (hard requirement).

## Questions (all decided 2026-10-17)
Decided: Q-039, Q-002, Q-004, Q-005.
