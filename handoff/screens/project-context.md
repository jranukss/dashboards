# Project context

- **Artboards:** "Project · Context" (Tweak `claudeMd`: exists / missing), "Project · Archived · Context" (read-only) and "More dialogs and command bar states" (CLAUDE.md changed on disk, Discard changes, Delete project).
- **Requirements:** product/screens/project-context.md (AC 1 to 9), flows/delete-project.md, flows/archive-and-unarchive.md, R-PROJ-6, R-PROJ-7, R-OS-23, Q-006, Q-013, Q-030, Q-040, Q-041, Q-045.

## Components in order
1. AppShell + Sidebar.
2. **PageHeader**: the same as on the Board tab, including the CLAUDE.md tag (here a link to `#claude-md`). Actions: Add task, Archive project.
3. **Tabs** (Context active).
4. Main column:
   - **CLAUDE.md card** (`section#claude-md`): mono heading plus caption, then one of:
     - The file exists: TextArea (mono, about 14 lines, grows), **Save** (primary, disabled until changed), **Discard** (ghost, disabled until changed), Kbd "Ctrl S saves", an "Unsaved changes" marker, and the note "Changes apply to the next conversation…".
     - No file: **EmptyState** with Create CLAUDE.md, which opens the editor on the template and writes nothing until Save.
   - "Other files Claude reads here" card.
5. Side column:
   - **Folder** card: path (mono, wraps), caption, **Open folder**, **Copy path** (toast "Copied path"), **Change folder** (ghost; same picker as New project; Q-030 rules).
   - **Project** card:
     - Caption "Changes save when you leave a field".
     - Field Name (max 60; an empty name reverts).
     - **SwatchGroup** (saves on pick).
     - "Background runs" **Segmented**: "Accept edits (default)" / "Allow commands", with the caption explaining both modes (Q-041, Q-045).
   - **Archive or delete** card: explanation, **Archive project**, **Delete project** (danger, opens an alertdialog with the task count, focus on Cancel).

## States and triggers
| State | Trigger | What shows |
| --- | --- | --- |
| Reading | Loading the file | "Reading CLAUDE.md…" in the editor area |
| Can't read or write | fs error | Inline error under the card heading (R-OS-11 wording); editor read-only |
| Unsaved and leaving | Tab or page change while dirty | Dialog "Discard changes to CLAUDE.md?" Keep editing / Discard (danger) |
| Changed on disk | mtime is newer at Save | Dialog "CLAUDE.md changed on disk": Cancel / Load the disk version / Overwrite (danger) |
| Archived | `closedAt` set | Faded header with no actions, the archived banner, CLAUDE.md as preformatted text with "Read-only while the project is archived. Unarchive it to edit.", Folder card with Open folder and Copy path only, Project card as a definition list (Name, Color, Background runs), and "Archive and delete aren't offered here. Unarchive the project first." |

## Responsive
- Below 1100px the side column drops under the main column.
- Below 768px: AppShell narrow.

## Keyboard path
Header → Tabs → CLAUDE.md editor (Ctrl+S saves) → Save → Discard → Open folder → Copy path → Change folder → Name → Color (arrow keys) → Background runs (arrow keys) → Archive project → Delete project.
