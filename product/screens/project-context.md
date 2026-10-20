# Project context

Mockup: canvas `redesign` → "Project · Context" (`v2-Context.dc.html`). Status: reviewed; the CLAUDE.md editor with an existing file and the conflict warning are not mocked (design gap).

## Job
Everything about the project itself rather than its tasks: the folder's CLAUDE.md (the only place for per-project instructions, settled), the folder, the name and colour, and archive or delete.

## Entry points
- Context tab on the project page. `CLAUDE.md` tag in the project header.
- Folder-missing banner's Change folder.

## Layout and order of importance
Main column:
1. **CLAUDE.md** card. Heading `CLAUDE.md` (mono) and the caption "Instructions Claude reads at the start of every conversation in this project: tasks you run from here and sessions you open in a terminal."
   - **No file**: EmptyState "This folder has no CLAUDE.md yet", body "Add one to tell Claude what the project is, how to work in it, and what to avoid. It starts from a short template.", action **Create CLAUDE.md** → editor opens with the template (sections: About, How to work here, Don't). The file is written only on Save.
   - **File exists**: a TextArea with the file's text (monospace), Save (primary, disabled until changed), Discard (ghost, disabled until changed), "Ctrl+S saves". Save writes the real file keeping its line endings (R-PROJ-6), toast "Saved CLAUDE.md".
   - **Changed on disk since opened** (mtime): Save opens a Dialog "CLAUDE.md changed on disk" with **Overwrite** (danger), **Load the disk version** and Cancel.
   - **Unsaved changes and Juan leaves the tab or page**: Dialog "Discard changes to CLAUDE.md?" with Discard / Keep editing.
   - Note under the editor: "Changes apply to the next conversation. Running sessions keep the version they started with." (SPEC).
2. **Other files Claude reads here**: static explanation text (as mocked).
3. No "Claude sessions not linked to a task" card in v1 (Q-031: dropped; R-CL-15 is LATER).

Side column:
4. **Folder**: full path (mono, wraps), "Claude reads and edits the files in this folder.", **Open folder** (R-OS-23 Reveal folder), **Copy path** (R-OS-23 requires it; missing from the mockup), **Change folder** (ghost; rules decided, Q-030; uses the same folder picker as New project).
5. **Project**: Name (TextInput) and Color (six Swatches). Saving pattern decided, Q-013: saves on blur, no toast. Empty name reverts to the previous name. Name up to 60 characters.
6. Danger zone text: "Finished with it? Archiving hides it and keeps everything. Delete removes it from Command Center for good; the folder stays on disk." **Archive project** (secondary) and **Delete project** (danger). Delete (decided, Q-006): a confirmation names the number of tasks that will be deleted with the project; after confirming, the project and its tasks are removed from Command Center, Home opens, and the toast "Deleted ‹project›" offers Undo until it is closed or replaced (decided, Q-047). The folder on disk is never touched. See flows/delete-project.md.
7. Decided (Q-040, Q-041, Q-045): **Background runs** field: the permission mode Claude uses for background runs in this project ("Use the default (Accept edits)" or "Allow commands (auto)"), with the warning "Claude can run commands in this folder without asking."

Header actions are the same as on the Board tab (Add task, Archive project; no Run task with Claude, Q-001).

## Whole-screen states
- **Loading CLAUDE.md**: editor area shows "Reading CLAUDE.md…".
- **Can't read or write the file**: inline error under the card heading with the reason (R-OS-11 wording), editor read-only.
- **Archived**: everything read-only; CLAUDE.md shown as text; no Save, Change folder, Name, Colour, Archive or Delete; Open folder and Copy path stay.

## Exits
Board tab; Archive confirmation; Delete confirmation (Q-006); Explorer (Open folder).

## Acceptance criteria
1. Given the folder has no CLAUDE.md, when Juan presses Create CLAUDE.md, then the editor opens with the template and no file exists on disk until he presses Save.
2. Given Juan edits CLAUDE.md and presses Ctrl+S, then the file on disk has the new text with its original line endings and the toast "Saved CLAUDE.md" appears.
3. Given the file changed on disk after it was opened, when Juan saves, then a dialog asks before overwriting, and the disk version is not lost unless he picks Overwrite.
4. Given the project is archived, then the editor is read-only and no control can change the file, name, colour or folder.
5. Given Juan clears the Name field and leaves it, then the previous name comes back and nothing is saved.
6. Given Juan presses Copy path, then the full folder path is on the clipboard and the toast "Copied path" appears.
7. Given the CLAUDE.md is saved, then the app never runs `git commit` (R-PROJ-6).
8. Given Playground has 5 tasks, when Juan presses Delete project, then the confirmation says 5 tasks will be deleted, and nothing is deleted until he confirms.
9. Given Juan deleted a project, when he presses Undo while its toast shows, then the project and all its tasks come back as they were; the folder on disk was never changed.

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: Q-013, Q-030, Q-031, Q-040, Q-041, Q-045, Q-001, Q-006.
