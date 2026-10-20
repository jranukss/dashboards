# Add a task

Status: reviewed. Requirements: R-TASK-1, R-TASK-3. Settled: tasks have title, details, due date, priority, project (or none); no owner; one Add task dialog everywhere; no inline quick-add.

## Trigger
Add task in any page header, "Add task" at the end of a Pending lane, EmptyState actions, the command bar ("add a task to Dashboards: hook up calendar, due Friday") or its "Edit in form".

## Steps
1. → Add task dialog opens with Project preset (current project page; No project on General tasks; elsewhere the last project used in Add task, Q-033) and the command bar's parsed values when it came from there.
2. Juan types a title and optionally details, due date (Q-034), priority (Q-012), and ticks "Start a Claude conversation" (project tasks only).
3. Juan presses Add task (or Enter in Title).
   → Task saved with status Pending at the bottom of Pending (SPEC), `createdAt`, a History entry "Created".
   → Toast "Task added to ‹project› · Pending" / "General task added", with View when not on that board.
   → With the checkbox: flows/start-task-with-claude.md continues.
4. Command bar path: the "Claude understood" preview shows Command, Title, Project, Due; Enter adds it directly without the dialog.

## Failures
| What fails | What Juan sees |
| --- | --- |
| Empty title | "Give the task a title." under Title; nothing saved. |
| Save refused (409) | The dialog stays open with the fields kept; info toast "Loaded newer data saved in another tab. Press Add task again." |
| Project archived between opening and saving | "‹project› was archived. Pick another project." |

## Acceptance criteria
1. Given Juan adds a task on Playground, then it is the last card in Playground's Pending lane.
2. Given the command bar text "add a task to Dashboards: hook up calendar, due Friday" on Saturday Oct 17, then the preview shows title "Hook up calendar", project Dashboards, due Fri, Oct 23, and Enter creates it.
3. Given no title, then no task is created.
4. Given an owner word such as "for Claude" in the command, then no owner field is stored (settled).

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: Q-012, Q-019, Q-020, Q-033, Q-034.
