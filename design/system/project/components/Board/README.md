# Board

The kanban for a project or for general tasks: one lane per status; drag to reorder or move.

**Level:** Organism

**Use:** Project boards use all five statuses; General tasks uses Pending · In progress · Done. Archived projects pass `readOnly`. The app owns drag and drop (dnd-kit) and passes `dragging` / `dropTarget`.

**Avoid:** Do not hide empty lanes.

**You provide:** `columns` `[{status, tasks, olderCount, olderOpen, onShowOlder, dropTarget}]`, `onOpenTask(task)`, `onTaskAction(task)`, `onMove(task, status, index)` (fills every card's grip Move menu, Q-049), `onAdd`, `addLabel`, `empty`, `loading`, `readOnly`. Moves are reported by the app's drag layer as (task id, target status, target index).

**States:** Default, dragging, empty, read-only, loading, overflow (sideways scroll), light and dark.

**Accessibility:** Lanes are labelled sections; drag announcements come from the drag layer ("Picked up ‹task›. Position 2 of 4 in Pending.").
