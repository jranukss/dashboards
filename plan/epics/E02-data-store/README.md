# E02 · Data: the store, commands and live updates

Status: in-progress

## Goal
All of Command Center's data lives in one versioned JSON file owned by the server, changed only through typed commands that can't overwrite newer data, and pushed live to every tab.

## What Juan can verify when it is done
- Juan's existing POC data (projects, tasks, notebook) shows up after the first start, imported from `data/store.json` into `data/cc-store.json`.
- Editing the same task in two tabs: the stale tab shows "Loaded newer data saved in another tab" instead of overwriting.
- Killing the server mid-save leaves a valid `cc-store.json`; `data/backups/` holds recent copies.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T02.01](T02.01-shared-model.md) | Shared model types and pure helpers | T01.01 | agent | S | yes |
| [T02.02](T02.02-store-engine.md) | The store: load, persist, watch, back up | T02.01, T01.03, T01.05 | agent | M | no |
| [T02.03](T02.03-migrations-and-poc-import.md) | Migrations, and importing the POC's data | T02.02, T01.07 | agent | S | no |
| [T02.04](T02.04-task-commands.md) | Task commands with conflict checks | T02.02 | agent | M | no |
| [T02.05](T02.05-project-notebook-settings-commands.md) | Project, notebook and settings commands | T02.04 | agent | M | no |
| [T02.06](T02.06-sse-and-client-cache.md) | Live updates and the client data cache | T02.05 | agent | M | no |
| [T02.07](T02.07-selectors-and-counts.md) | Counts and selectors that agree everywhere | T02.01 | agent | S | yes |
| [T02.08](T02.08-fixture-stores.md) | Named fixture stores for the engineer and QA | T02.03, T01.07 | agent | S | no |
| [T02.09](T02.09-undo-delete-into-archived.md) | Undo of a task delete works even if its project was archived meanwhile | T02.05 | agent | S | yes |
| [T02.10](T02.10-store-file-robustness.md) | The store opens a file saved with a BOM and cleans up temp files left by a killed save | — | agent | S | yes |
| [T02.11](T02.11-pending-delete-edge-cases.md) | Pending project deletes keep task ids unique and `deletedFolders` honest | — | agent | S | yes |
| [T02.12](T02.12-stale-temp-locked-file.md) | A locked stale temp file never stops backups from being pruned | T02.10 | agent | S | yes |
