# Archive and unarchive a project

Status: reviewed (Q-008 decided 2026-10-17). Requirements: R-PROJ-7; SPEC "Archiving projects". Settled: data field `closedAt`; archived projects are read-only, hidden from the sidebar Projects list, Home and Due dates, and listed under Archived projects.

## Archive: trigger
**Archive project** in the project header (Board or Context tab) or in the Context tab's danger zone.

## Archive: steps
1. Juan presses Archive project. → The "Archive ‹project›?" dialog opens with only the lines that apply, with real counts: open tasks stay; "‹N› background run(s) stop now; their conversations are kept."; "‹N› conversation(s) in the Claude desktop app keep running there."; tasks due in the next 7 days (decided, Q-015); questions that stop showing in Waiting for you.
2. Juan presses Archive project in the dialog.
   → `closedAt` is set; nothing is deleted.
   → Background runs in the project are stopped; their session ids stay on the tasks (decided, Q-008). Their tasks move to Waiting for you at once and show "Stopped when the project was archived" (no pulse, no Respond, no toast or notification, Q-039), so they are already in place when the project is unarchived (CR-014).
   → Conversations in the Claude desktop app are left running there; Command Center does nothing to them (decided, Q-008; R-CL-32). Whether the read-only board keeps following them: Q-039 (decided: yes, silently).
   → The project leaves the sidebar Projects list, Home (cards, tiles, Waiting panel, Claude is working on), Due dates (rows and count), the command bar and every project picker. No toast or notification is ever raised for an archived project.
   → Home opens. Toast "Archived ‹project›" with **Undo** (success).
3. Undo (or Ctrl+Z) while the toast shows; it has no timer (decided, Q-047) → `closedAt` cleared; stopped background runs are not restarted automatically (they follow the unarchive rule below); the project board opens.

## Unarchive: trigger
**Unarchive project** on the archived project's Banner.

## Unarchive: steps
1. Juan presses Unarchive project. No confirmation.
   → `closedAt` cleared; the project returns to every list in its usual order; the live board opens; toast "Unarchived ‹project›".
   → Following resumes normally for linked sessions (R-CL-20), including desktop conversations that kept running.
   → Background runs that archiving stopped: decided, Q-038: their tasks show in Waiting for you with "Stopped when the project was archived. Respond to continue."; Respond opens the reply box and resumes the same session.

## Failures
| What fails | What Juan sees |
| --- | --- |
| Save refused because data is newer (409) | Info toast "Loaded newer data saved in another tab"; the archive is not applied; the dialog closes; the project shows its current state. |
| Stopping a background run fails | The archive still happens; warning toast "Archived ‹project›, but couldn't stop a Claude run: ‹reason›". The banner then says that run is still running. |

## Acceptance criteria
1. Given Juan confirms Archive project, then the project disappears from the sidebar Projects list, Home and Due dates, appears under Archived projects, and the toast offers Undo.
2. Given the project has one background run and one desktop conversation, then the dialog and banner say exactly "1 background run" stops and "1 conversation in the Claude desktop app" keeps running, and the background process is no longer running after archiving.
3. Given a desktop conversation is running, when Juan archives, then Command Center sends nothing to it and does not open or close the desktop app (negative).
4. Given Juan presses Cancel or Escape in the dialog, then nothing changes and no run is stopped.
5. Given Juan presses Undo, then the project is back everywhere with its tasks in the same columns and order.
6. Given an archived project, then it is not offered in Add task, the drawer Project select or the command bar.
7. Given Juan presses Unarchive project, then the board is editable again and its waiting tasks count on Home again.
8. Given a project is archived, then no file in its folder is changed or deleted.

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: Q-014, Q-015, Q-038, Q-039, Q-008.
