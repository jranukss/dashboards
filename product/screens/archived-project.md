# Archived project

Mockup: canvas `redesign` → "Project · Archived" (`v2-Archived.dc.html`). Status: reviewed (Q-008 decided 2026-10-17).

## Job
Let Juan look back at a finished project without it cluttering his day, and bring it back in one click.

## Entry points
- Sidebar → "Archived projects" (collapsed group, count in mono) → project name (faded colour dot).
- The Undo toast right after archiving returns to the live board instead.

## Layout
1. **PageHeader**: crumbs "Home / Archived projects"; title in `ink-2` with the project mark at reduced opacity; the folder path. No header actions (no Add task, no Run, no Archive).
2. **Banner** (neutral, archive icon, `role="status"`): "**Archived Oct 17.** Hidden from the sidebar, Home and Due dates. Nothing was deleted." followed by each session sentence that applies (CR-010) with **Unarchive project** (primary, undo icon).
   - Session sentences (decided, Q-008), each only when it applies, with real counts: "‹N› background run(s) were stopped; their conversations are kept." and "‹N› conversation(s) in the Claude desktop app keep running there." Omitted when there were none. The banner never says "paused".
3. **Tabs**: Board and Context (Context read-only, see screens/project-context.md).
4. Hint: "Read-only while the project is archived".
5. **Board** `readOnly`: five lanes, cards without grip or action, no shadow; empty lanes say "Nothing here"; no "Add task" in Pending.

## Behavior
- Unarchive: flows/archive-and-unarchive.md. After it, the board opens in its live form, the project is back in the sidebar Projects list, Home and Due dates, and the toast "Unarchived ‹project›" shows.
- Card click: opens the drawer read-only (decided, Q-014).
- Nothing can be dragged (SPEC; Board readOnly).
- Desktop conversations keep running (Q-008). Decided (Q-039): the board keeps following them so card statuses stay accurate, but an archived project never raises a toast, notification or Home count.
- Background runs stopped by archiving: from the moment they are stopped, their tasks show on the archived board in **Waiting for you** with the line "Stopped when the project was archived", with no pulse and no Respond (read-only, Q-014; archived projects raise nothing, Q-039). Unarchiving then needs no move (CR-014). After unarchiving, decided, Q-038 (Waiting for you, "Stopped when the project was archived. Respond to continue.").

## States
- **Archive date**: "Archived Oct 17" (short date; with the year when not the current year: "Archived Oct 17, 2025").
- **No tasks**: all lanes "Nothing here".
- **Folder missing**: the banner still offers Unarchive; after unarchiving, the board shows the folder-missing banner.

## Exits
Unarchive → live board. Sidebar anywhere. Read-only drawer.

## Acceptance criteria
1. Given command-center is archived, when Juan opens it from Archived projects, then the banner shows the archive date and Unarchive project, and the Board has no grips, no card actions and no Add task.
2. Given Juan tries to drag a card on an archived board with mouse, touch or keyboard, then nothing moves and no status changes.
3. Given Juan presses Unarchive project, then the project appears again in the sidebar Projects list, on Home and on Due dates, and the board becomes editable.
4. Given an archived project has a task due tomorrow, then that task does not appear on Due dates or in the sidebar Due count (settled rule).
5. Given the archived project's Context tab is open, then CLAUDE.md cannot be edited.
6. Given one background run was stopped and one desktop conversation keeps running, then the banner states both with their counts and does not use the word "paused".
7. Given the project had no Claude sessions, then the banner has no session sentence.
8. Given archiving stopped a background run, then its task shows in Waiting for you on the archived board with "Stopped when the project was archived", without a pulse or Respond, and it does not count on Home or in the sidebar (negative; Q-039); after unarchiving it is still in Waiting for you and does not move (CR-014).

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: Q-014, Q-015, Q-038, Q-039, Q-008.
