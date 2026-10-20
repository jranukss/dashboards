# General tasks

Mockup: canvas `redesign` → "General tasks" (`v2-General.dc.html`). Status: reviewed.

## Job
A board for things that belong to no project ("Give feedback to Kevin about undocumented Jira tickets"), each of which Juan can talk through with Claude in a conversation saved with the task.

## Entry points
- Sidebar → General tasks (count = open general tasks).
- Add task toast "View" after adding a general task. Command bar: "open general tasks".

## Layout
1. **PageHeader**: title "General tasks"; meta "Things that don't belong to a project. Talk any of them through with Claude; the conversation is saved with the task."; action **Add task** (primary; opens Add task with Project = No project). No Run task with Claude (SPEC: general tasks never appear in Run with Claude).
2. Hint: "Drag cards to reorder or move them".
3. **Board** with three lanes: Pending, In progress, Done (settled). Pending ends with "Add task". No inline quick-add (settled). Done shows tasks done in the last 7 days, then "Show older (N)" (decided, Q-005).

## Cards
- Title, due date (red when overdue, R-TASK-6), priority, Claude tag when a conversation exists.
- Action: Open conversation when one exists (opens the drawer at the conversation); otherwise no button (decided, Q-023).
- Live line only while Claude is writing a reply: "Claude is replying…" (decided, Q-022). The mockup's "Talking it through with Claude · 2 min" is replaced.
- No project dot (the page already says these are general tasks).

## Behavior
- Drag and drop identical to project boards (hard requirement), three lanes.
- No automatic status changes (decided, Q-022).
- Moving a general task into a project happens in the drawer (Project select); the conversation stays with it (SPEC). It then leaves this board, and the toast says "Moved to ‹project›. The conversation stays with the task."

## Whole-screen states
- **Empty**: EmptyState "No general tasks yet", "Things that don't belong to a project.", action Add task (as in the UI parts sheet). It sits inside the Pending lane, not above the board, and the lane's own Add task row is hidden while it shows (CR-011).
- **Loading**: skeleton cards.
- **A reply arrives while the drawer is closed**: info toast "Claude replied about ‹title›" with **Open** (SPEC line 134).

## Exits
Drawer (with its conversation), Add task dialog.

## Acceptance criteria
1. Given there are no general tasks, then the page shows three empty lanes with the EmptyState inside Pending, and exactly one Add task button in the board (negative: the lane's Add task row does not also show).
2. Given Juan adds a task with Project "No project", then it appears at the bottom of Pending on this page and nowhere on project boards.
3. Given a general task has a conversation, then its card shows the Claude tag and Open conversation, and pressing it opens the drawer scrolled to the conversation.
4. Given a general task has no conversation, then its card shows no action button.
5. Given Juan drags a card from Pending to Done, then it lands at the chosen position and stays there after a reload.
6. Given a general task, then no Start in Claude button appears anywhere for it.

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: Q-022, Q-023, Q-005.
