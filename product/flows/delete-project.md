# Delete a project

Status: reviewed (Q-006 decided 2026-10-17). Requirements: R-PROJ-3, R-PROJ-7.

## Trigger
**Delete project** in the Context tab's danger zone (active projects only; archived projects must be unarchived first).

## Steps
1. Juan presses Delete project. → Dialog "Delete ‹name›?" (screens/dialogs.md): "‹name› and its ‹N› tasks are removed from Command Center. The folder and its files stay on disk.", plus "‹N› background run(s) stop." when there are any. Focus on Cancel.
2. Juan presses Delete project (danger).
   → Background runs in the project are stopped.
   → The project and all its tasks are removed from every view (sidebar, Home, Due dates, boards, pickers, command bar).
   → Home opens. Toast "Deleted ‹name›" with **Undo**; it stays until Juan closes it or another toast replaces it, and Ctrl+Z runs it while it shows (decided, Q-047).
3. Undo (or Ctrl+Z) while the toast shows → the project and every task come back exactly as they were (columns, order, details, history, conversation links); the board opens. Stopped background runs are not restarted; those tasks show as described in Q-038.
4. Once the toast is closed or replaced, or Command Center is reloaded or closed → the deletion is final; the folder is remembered so it is never re-imported (R-PROJ-3).

Conversations in the Claude desktop app are not touched: they stay in the desktop app and in `~/.claude` (Command Center never writes there, R-DATA-2).

## End state
The project and its tasks are gone from Command Center; the folder and every file in it are unchanged.

## Failures
| What fails | What Juan sees |
| --- | --- |
| Save refused (409) | Nothing deleted; info toast "Loaded newer data saved in another tab"; the page shows the newer data. |
| Stopping a background run fails | The project is still deleted; warning toast "Deleted ‹name›, but couldn't stop a Claude run: ‹reason›". |
| Undo after a reload | Not possible (the toast is gone); the deletion is final. |

## Acceptance criteria
1. Given Playground has 5 tasks, then the confirmation says its 5 tasks will be removed, and nothing is removed until Juan confirms.
2. Given Juan deletes a project, then its folder and every file in it still exist on disk, unchanged.
3. Given Juan presses Undo while the toast shows, even minutes later, then the project and all 5 tasks are back in the same columns and order.
4. Given Juan closes the toast, then Undo is no longer offered and the project's tasks appear nowhere (negative: no orphaned tasks in General tasks or Due dates).
5. Given a deleted project's folder gets a new Claude session, then it is not re-imported.
6. Given Juan presses Cancel, then nothing changes.
7. Given Juan later adds the same folder through New project, then it is created and the folder leaves the deleted list.

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: Q-038, Q-006.
