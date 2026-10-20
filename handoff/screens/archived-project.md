# Archived project

- **Artboards:** "Project · Archived" (Board tab), "Project · Archived · Context" (Context tab). The read-only drawer is "Task drawer states" #6.
- **Requirements:** product/screens/archived-project.md (AC 1 to 8), flows/archive-and-unarchive.md, R-PROJ-7, Q-008, Q-014, Q-038, Q-039, CR-010a, CR-014.

## Components in order
1. AppShell + Sidebar: Archived projects open, with this project's row active and faded.
2. **PageHeader** `faded`: crumbs "Home / Archived projects", title in `ink-2` with the faded mark, path. No actions.
3. **Banner** (neutral, archive icon): "**Archived Oct 17.** Hidden from the sidebar, Home and Due dates. Nothing was deleted." Then each session sentence that applies, with counts:
   - "N background run(s) were stopped; their conversations are kept."
   - "N conversation(s) in the Claude desktop app keep running there."
   Action: **Unarchive project** (primary, undo icon). Never "paused".
4. **Tabs** (Board, Context) and the caption "Read-only while the project is archived".
5. **Board** `readOnly`:
   - No grips, actions or Add task; cards on `surface-2`; empty lanes say "Nothing here".
   - A background run stopped by archiving sits in Waiting for you with the line "Stopped when the project was archived" (liveTone idle, no pulse; CR-014).
   - A desktop conversation that keeps running shows "Still running in the Claude desktop app".

## Data
- `closedAt` and the archive date (add the year when it isn't the current one).
- Counts of stopped runs and of running desktop conversations.
- Tasks as on the board.

## States
| State | What shows |
| --- | --- |
| Sessions | Session sentences with real counts |
| No sessions | No session sentence |
| No tasks | Every lane says "Nothing here" |
| Folder missing | Unarchive still offered; after unarchiving, the board shows the folder banner |

## Behaviour
- Unarchive: the live board opens, with the toast "Unarchived ‹project›".
- A card click opens the drawer read-only.
- No toasts, notifications or Home counts come from this project (Q-039).

## Keyboard path
Crumb → Unarchive project → Tabs → cards (the title opens the read-only drawer).
