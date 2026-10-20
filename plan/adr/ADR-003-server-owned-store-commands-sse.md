# ADR-003 · The server owns the data; typed commands with field-level concurrency; SSE push
Status: accepted · 2026-10-19 · Expertise: data, backend, frontend state

## Context
- The POC's client PUTs the whole document with a base revision (the file's mtime).
- v1 has server-side writers: the 3 s follower, project import every 2 minutes, archive stopping runs, hook events, and the Assistant filing notes.
- With whole-document saves, every server write would make any open tab's next save return 409. Juan would see "Loaded newer data saved in another tab" all day, and the drawer's save-on-blur would fail at random.
- R-DATA-3's goal: a stale tab can never overwrite newer data.

## Decision
- **The server holds the store; clients never write it directly.**
- **Commands:**
  - Clients send `POST /api/commands {type, payload, expect}`, with the types in `shared/commands.ts`.
  - `expect` holds the old values of the fields being changed (patches), `{status, order}` (moves), or the record's `rev` (lifecycle changes).
  - On a mismatch the server answers 409 with the current records. Otherwise it applies the command, bumps `rev`, persists, and broadcasts.
- **Push:** `GET /api/events` (SSE) sends `changes`, `live`, `reload` and notification events. The client reconnects with backoff and refetches `GET /api/state`.
- **Live session details** (activity, working minutes, "replying") are kept in memory only and pushed as `live` events (architecture §3).
- **REQUIREMENTS.md R-DATA-3** is reworded to match. The goal and what Juan sees don't change. Logged in `plan/decisions.md`.

## Options considered
- **Whole-document PUT with a file revision (POC).** Spurious conflicts, as above.
- **A per-record rev on every command.** A status change from Claude bumps the task's rev and breaks a details edit made at the same moment.
- **WebSocket.** Two-way messaging isn't needed. SSE is plain HTTP, passes the same guard, and reconnects on its own.
- **Client polling every 3 s.** Each tab polls separately, updates arrive later, and it still can't push the follower's results.

## Consequences
- The client is a cache with optimistic updates: a command is applied locally, then confirmed or rolled back on 409.
- Every change has one code path on the server, testable without a browser.
- Undo is made of server commands plus `pendingDeletes` (architecture §4.1).
