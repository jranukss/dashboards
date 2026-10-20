# ADR-002 · One JSON file, schema-versioned, with migrations
Status: accepted · 2026-10-19 · Expertise: data

## Context
- Juan settled "a local JSON store" on 2026-10-14 (project memory), and REQUIREMENTS Open decision 4 recommended JSON.
- Expected size: 500 tasks, 50 projects and a year of weekly notes, about 2 MB.
- The POC writes `data/store.json` with no schema version. It also uses a shared `.tmp` name, which R-OS-60 forbids.

## Decision
- **The file:** `data/cc-store.json` with `schemaVersion: 4`, loaded fully into memory by the server.
- **Writes:** the whole file, debounced 50 ms, through a unique temp file and a rename (R-OS-60, R-DATA-5).
- **Migrations:** a chain of pure `vN → vN+1` steps in `server/store/migrate.ts`, each with a fixture test (R-DATA-6).
- **First start:** if `cc-store.json` is missing and `data/store.json` exists, import it through the chain and record `meta.importedPocAt`. The POC file is left as it is.
- **Backups:** a rolling backup in `data/backups/`, keeping the last 10 saves and anything from the last 7 days (R-DATA-7).
- **External edits:** detected with `fs.watch` and a content hash, then reloaded (R-DATA-3).
- **Other folders under `data/`:**
  - `conversations/` (the cwd for general-task sessions);
  - `notebooks/weekly-sync/` (the cwd for the Assistant);
  - `hooks/` (the hook script and its config);
  - `logs/`.
  These are working folders, not app data. R-DATA-1's "one file" is about the records.

## Options considered
- **SQLite (`node:sqlite`).** It needs Node ≥ 22.13 unflagged, and the machine has 22.12. It is harder to inspect and back up by hand. It would only pay off past about 10 MB or with many concurrent writers, and v1 has one.
- **One file per record.** No atomicity across records, so archiving or deleting a project and its tasks could be left half done.
- **Keep `store.json` and migrate it in place.** That breaks the POC on branch `poc` (TQ-001).

## Consequences
- Simple, inspectable and easy to back up.
- The `StoreBackend` interface (`load`, `save`, `watch`) keeps a later move to SQLite or a hosted store inside `server/store/`.
- Memory use and the cost of writing 2 MB are trivial. If the file passes 10 MB, revisit.
