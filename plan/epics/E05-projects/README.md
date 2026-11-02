# E05 · Projects: import, board page, Context tab, archive and delete

Status: in-progress

## Goal
Projects appear on their own from the folders Claude works in, or are added by picking a folder; each has its Board and Context tabs, and can be archived, unarchived and deleted with Undo.

## What Juan can verify when it is done
- Start a Claude session in a new folder: within 2 minutes it is a project in the sidebar.
- New project → Browse opens the Windows folder dialog; the project is created and its board opens.
- Context tab: edit and save CLAUDE.md; the file on disk keeps its line endings.
- Archive a project: it leaves the sidebar, Home and Due dates; Undo brings it back. Delete with Undo restores all its tasks.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T05.01](T05.01-project-import.md) | Import projects from the folders Claude has worked in | T02.05, T01.07 | agent | M | no |
| [T05.02](T05.02-project-board-page.md) | Project board page (without drag yet) | T04.01, T03.08, T05.01 | agent | M | no |
| [T05.09](T05.09-data-folder-never-a-project.md) | The app's data folder is never a project, in any spelling, on every path (BUG-022) | T05.01 | agent | S | yes |
| [T05.03](T05.03-new-project-dialog.md) | New project dialog | T05.01, T05.09, T04.02, T03.10 | agent | M | no |
| [T05.04](T05.04-native-folder-picker.md) | Native Windows folder dialog for Browse | T05.03 | with Juan | S | yes |
| [T05.05](T05.05-claude-md-editor.md) | Context tab: the CLAUDE.md editor | T05.02, T04.02, T04.03, T05.03 | agent | M | no |
| [T05.06](T05.06-context-side-cards.md) | Context tab: Folder, Project and Background runs cards | T05.05, T01.06 | agent | M | no |
| [T05.07](T05.07-archive-unarchive.md) | Archive and unarchive a project | T05.06 | agent | M | no |
| [T05.08](T05.08-delete-project.md) | Delete a project with Undo | T05.06 | agent | S | yes |
| [T05.10](T05.10-leave-guard-back-and-commands.md) | The CLAUDE.md leave guard also stops browser Back and in-app navigation by code (CR05.05-03) | T05.05 | agent | M | yes |
| [T05.11](T05.11-new-project-dialog-polish.md) | New project dialog: mono suggestion paths and a full-width Folder field at 360 px (BUG-043, BUG-044) | T05.03 | agent | S | yes |
| [T05.12](T05.12-guard-new-claude-md.md) | A just-created CLAUDE.md (the template, not yet saved) is guarded like any unsaved edit (BUG-047) | T05.10 | agent | S | yes |
