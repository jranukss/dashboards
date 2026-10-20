# Project board

- **Artboards:** "Project · Board", "Project board · 360px", "Page states" (folder missing, loading), and UI parts › Molecules (card states).
- **Requirements:** product/screens/project-board.md (AC 1 to 10), flows/move-task.md, flows/start-task-with-claude.md, flows/answer-claude.md, R-TASK-2/4/5/6, R-CL-1 to R-CL-6, R-CL-20 to R-CL-22, Q-004, Q-005, Q-024, Q-043.

## Components in order
1. AppShell + Sidebar (active = this project).
2. Banner (warning) when the folder is missing: "This project's folder isn't on this machine any more: ‹path›." with Change folder (goes to Context).
3. **PageHeader**:
   - Crumbs: "Home / Projects".
   - Title with the project colour mark.
   - Meta: the full path in mono (ellipsis, tooltip, full name for screen readers) and the CLAUDE.md Tag inside a link. The link is named "Create CLAUDE.md" with a plus icon when the file is missing, or "CLAUDE.md, open in Context" when it exists.
   - Actions: **Add task** (primary), **Archive project** (secondary, opens the confirmation).
4. **StatusBar** `lg` + a `small` summary line ("1 in progress · 4 in review · nothing waiting on you"; waiting comes first when it is above 0).
5. **Tabs** (links): Board (open count), Context.
6. Hint caption: "Drag cards to reorder or move them · tasks with a Claude conversation move on their own".
7. **Board**:
   - Five lanes.
   - `addLabel="Add task to ‹project›"`.
   - Done lane `olderCount` → "Show older (N)".
   - On an empty board, Pending gets `empty` = EmptyState "No tasks in ‹project› yet" + Add task, and the lane's Add row hides.

## Card action (one per card)
| Situation | `action` / live line |
| --- | --- |
| No conversation, not Done | start |
| Conversation, not waiting | open; live line shows activity, e.g. "Editing calc.py · 2 min" |
| Waiting | respond; liveTone waiting, "Asked N min ago", question (3 lines) |
| Desktop launch pending, under 2 min | no action; liveTone idle, "Opened in Claude desktop · confirm the folder and press send" |
| Launch pending, 2 min or more | retry; "Not started yet? Press send in Claude desktop, or try again." |
| Start failed | liveTone error, "Couldn't start: ‹short reason›" |
| Done or general without a conversation | none |
| Overdue | dueState late, dueLate "N d late" |

## Data
- Tasks of this project sorted by `order`: id, title, status, due, priority, session {kind, status, activity, question, askedAt, launchPendingSince}.
- Counts per status (Done 7 days).
- Folder path and whether it exists.
- Whether CLAUDE.md exists.

## States and triggers
| State | Trigger | What shows |
| --- | --- | --- |
| Loading | First load | Lanes with two skeleton cards each. |
| Empty | No tasks | All lanes `00`; EmptyState in Pending. |
| Folder missing | resolveFolder fails | Warning banner; Start in Claude explains the reason. |
| Live update | A poll or hook shows a status change | The card moves to the top of its new lane without a reload, never while that card is being dragged. |
| Dragging | Pointer moved 5px, touch held 200ms, or Space on the grip | Card raised; target lane `dropTarget` (accent outline and tint); placeholder. |
| Saved elsewhere | 409 | Info toast "Loaded newer data saved in another tab"; re-render. |

## Responsive
Below 768px the header actions wrap under the title, lanes keep 260px and the board scrolls sideways (allowed).

## Keyboard path
Crumb → Add task → Archive project → CLAUDE.md link → Tabs → each card in lane order (title, grip, action) → each lane's Add task / Show older.

Grip: click or Enter opens the Move menu (Move to top / up / down / bottom, Move to ‹status›), the single-pointer alternative to dragging (Q-049 D). Space starts a keyboard drag: arrow keys, Space; Escape cancels. Board gets `onMove(task, status, index)`. Canvas "Project · Board" shows one card's menu open.
