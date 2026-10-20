# Add a project

Status: reviewed. Requirements: R-PROJ-1 to R-PROJ-4, R-OS-10 to R-OS-12. Settled: a project is a folder; no Git details.

## Two ways in
1. **Automatic import** (R-PROJ-1): at startup and every 2 minutes, folders Claude has worked in (transcript `cwd`s and desktop session records) become projects, except temp/AppData/scratchpad, the home folder, the app's own `data/` folders, missing folders (R-PROJ-2), and folders of deleted projects (R-PROJ-3). Name = folder name; colour: the least-used colour among active projects (decided, Q-035). No toast for imports; the project simply appears in the sidebar (alphabetical, decided Q-027).
2. **New project** (sidebar "New project" or the Home EmptyState) for a folder Claude has not used yet.

## New project steps
1. Juan opens New project. → Dialog with Folder, Name, Color, Instructions for Claude (screens/dialogs.md).
2. Juan browses to or picks a folder (suggestions: folders Claude has worked in that are not projects yet), or types a path.
   → The path is checked as soon as it is chosen or the field loses focus (R-OS-10); the error shows under the field (R-OS-11).
   → Name fills with the folder name unless Juan typed one.
   → If the folder has a CLAUDE.md, the Instructions field is replaced by "This folder already has a CLAUDE.md. Edit it from the Context tab."
3. Juan presses Create project.
   → The project is saved (folder in canonical long form, R-RUN-6). If instructions were typed, `CLAUDE.md` is written in the folder (UTF-8), never committed.
   → The board opens; toast "Created ‹name›".

## Failures
| What fails | What Juan sees |
| --- | --- |
| Folder missing / not a folder / can't be entered | The specific reason under Folder; Create project does nothing. |
| Folder already a project | "‹project› already uses this folder." with a link; if that project is archived: "…is archived. Unarchive it instead?" with the action. |
| Folder of a deleted project | Allowed: creating it again removes it from the deleted list. |
| Writing CLAUDE.md fails | The project is created; warning toast "Created ‹name›, but couldn't write CLAUDE.md: ‹reason›". |
| Folder is a temp/home folder | "Pick a project folder, not ‹your home folder / a temporary folder›." |

## Acceptance criteria
1. Given a new folder where Claude just ran a session, then within 2 minutes it appears as a project without any action.
2. Given a temp folder session, then it never becomes a project.
3. Given Juan creates a project with instructions, then the folder contains a CLAUDE.md with exactly that text and no git commit was made.
4. Given Juan types a folder path that does not exist, then the reason shows and no project is created.
5. Given Juan types a Windows 8.3 short path, then the project stores the long path.
6. Given a project was deleted, then it is not re-imported automatically.

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: Q-027, Q-035.
