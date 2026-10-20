# Move a task (drag and drop)

Status: reviewed (Q-002, Q-004 decided 2026-10-17; Q-049 decided 2026-10-19). Requirements: R-TASK-2, R-TASK-4, R-TASK-5 (a-e); SPEC "Drag and drop (hard requirement)". Settled and must never regress: drag to reorder within a column and to move between columns, on project boards and General tasks.

## Trigger
Juan drags a card with the mouse, by touch, or with the keyboard; or uses the grip's Move menu (Q-049); or picks a status in the drawer's Move to; or uses the command bar "move ‹task› to done" (Q-020).

## Steps (pointer)
1. Juan presses anywhere on the card and moves 5 px (touch: press and hold 200 ms). A plain click still opens the drawer.
   → The card lifts (`shadow-raised`), a placeholder holds its slot, the target lane is highlighted, cards make room where it will land.
2. Juan drops it.
   → The task's `order` becomes halfway between its new neighbours (only the moved task changes; renumber the column when the gap is too small). If the column changed, `status` changes, History gets "Moved to ‹status›", toast "Moved “‹task›” to ‹status›".
   → Dropping outside any lane cancels: the card returns to its slot.

## Steps (Move menu, without dragging; decided, Q-049)
This is the single-pointer alternative to dragging (WCAG 2.5.7 Dragging movements: https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html).
1. Juan clicks or taps the card's grip without moving 5 px (touch: shorter than the 200 ms hold), or presses Enter on the focused grip.
   → A small Move menu opens next to the grip: **Move to top**, **Move up**, **Move down**, **Move to bottom**, a separator, then **Move to ‹status›** for each other lane of that board (five lanes for projects, three for general tasks).
   → Items that would not move the card are disabled but still listed: Move to top and Move up on the first card, Move down and Move to bottom on the last, all four when it is the only card.
2. Juan picks an item.
   → The card moves; only its own `order` changes (as for a drop). Move to ‹status› puts it at the top of that lane (same as the drawer's Move to, SPEC), changes `status`, adds "Moved to ‹status›" to History and shows the toast "Moved “‹task›” to ‹status›". Reordering inside a lane shows no toast.
   → The menu closes; focus returns to the moved card's grip; a screen reader hears "Moved ‹task› to position 1 of 4 in Pending."
3. Escape, a click outside or Tab closes the menu without moving anything; focus returns to the grip.

The drawer's Move to stays status-only; there is no Position control (Q-049).

## Steps (keyboard)
1. Tab to the card's grip; Space picks up ("Picked up ‹task›. Position 2 of 4 in Pending.").
2. Up/Down within the lane, Left/Right to the neighbouring lane; each step is announced.
3. Space drops ("Dropped ‹task› in In progress, position 1 of 2."); Escape cancels ("Cancelled. ‹task› is back in Pending.").

## Rules
- A task that changes column on its own (Claude finished, Mark done, status picked in the drawer) goes to the top of its new column; new tasks go to the bottom of Pending (SPEC).
- Dropping a card on In progress just moves it; it never starts Claude (R-CL-1 replaces SPEC line 170).
- Tasks with a Claude conversation (decided, Q-004): a manual move sticks until Claude shows new activity in that session; then live status takes over again and the card moves to the top of the lane detection picks. Polls that see no new activity never move it back.
- Drop into Done for a linked task: link kept (R-CL-26); moving out of Done resumes following.
- A card with a pending desktop launch (sent to Claude desktop, no session yet) that is moved out of In progress cancels that launch: no session is linked to it later and it shows Start in Claude again (decided, Q-043).
- Archived boards: no drag and no Move menu (no grip).
- Every rule above applies to the Move menu exactly as to a drop: a manual move sticks (Q-004), moving out of In progress cancels a pending desktop launch (Q-043), and moving to In progress never starts Claude.
- The drop uses live task data, keeps the chosen "below" slot, and resets the last target between drags (R-TASK-5 a-d).
- R-TASK-5(f) (pull request on drop into Done) is LATER: no pull requests in v1 (decided, Q-002).

## Failures
| What fails | What Juan sees |
| --- | --- |
| Save refused (409) | The board reloads the newer data; info toast; the card shows where the newer data puts it. |
| The task was deleted in another tab mid-drag | The drag cancels; info toast "This task was deleted in another tab." |

## Acceptance criteria
1. Given three cards in Pending, when Juan drags the third above the first with a real mouse, then the order is 3, 1, 2 and stays after reload.
2. Given a card in Pending, when Juan drags it to In review between two cards, then it lands exactly between them.
3. Given a keyboard user, when they pick up a card with Space, press Right twice and Space, then the card is in the column two to the right and every step was announced.
4. Given a touch screen, when Juan holds a card 200 ms and drags, then it moves; a quick swipe scrolls the board instead.
5. Given Juan drops a Pending card on In progress, then no Claude session starts.
6. Given an archived project, then no card can be picked up.
7. Given Juan clicks a card without moving it 5 px, then the drawer opens and nothing moves.
8. Given a task in In review with a finished Claude session, when Juan drags it to Pending, then it is still in Pending after several polls; when Claude later shows new activity in that session, the card moves to the lane that activity means.
9. Given three cards in Pending, when Juan clicks the third card's grip and picks Move to top, then the order is 3, 1, 2 without any dragging, and focus is back on that card's grip (Q-049).
10. Given a card in Pending, when Juan presses Enter on its grip and picks Move to In review, then it is at the top of In review and the toast "Moved “‹task›” to In review" shows.
11. Given the first card of a lane, when its Move menu opens, then Move to top and Move up are disabled (negative: picking them moves nothing).
12. Given Juan presses Space on a grip, then the card is picked up for a keyboard drag and the Move menu does not open (negative).

## Priority
Must (hard requirement).

## Questions
Decided: Q-002, Q-004, Q-043, Q-049.
