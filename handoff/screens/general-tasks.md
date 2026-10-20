# General tasks

- **Artboards:** "General tasks", "Page states" (empty board), "Task drawer states" #5.
- **Requirements:** product/screens/general-tasks.md (AC 1 to 6), flows/general-task-conversation.md, flows/add-task.md, R-TASK-7, R-CL-41, Q-005, Q-022, Q-023, CR-011.

## Components in order
1. AppShell + Sidebar (active `general`).
2. **PageHeader**: title "General tasks"; meta "Things that don't belong to a project. Talk any of them through with Claude; the conversation is saved with the task."; action **Add task** (Project = No project).
3. Hint caption "Drag cards to reorder or move them".
4. **Board** with three lanes (Pending, In progress, Done):
   - `addLabel="Add general task"`.
   - Done shows "Show older (N)".
   - Empty: EmptyState "No general tasks yet" with Add task inside Pending; the lane's Add row hides.

## Cards
- Title, due date (overdue in red with "N d late"), priority, Claude tag when there is a conversation.
- Action: Open conversation (opens the drawer at the conversation) when a conversation exists, otherwise none.
- Live line only while Claude replies: "Claude is replying…".
- No project dot.

## States
- Loading: skeleton cards.
- Empty: as above.
- Reply arrives while the drawer is closed: info toast "Claude replied about “‹task›”" with Open.
- No automatic status changes (Q-022).

## Keyboard path
Add task → cards (title, grip, action) → Add task → Show older. Drag works as on project boards.
