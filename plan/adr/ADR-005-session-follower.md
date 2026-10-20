# ADR-005 · Server-side session follower: polling every 3 s, hook events as nudges, a pure status function
Status: accepted · 2026-10-19 · Expertise: AI engineering (Claude Code internals), backend

## Context
- This covers R-CL-20 to R-CL-27 and the decisions Q-004, Q-039 and Q-043.
- The POC polled from the browser (`POST /api/sessions`) and kept desktop launch state in memory, so links were lost on restart.
- Hooks (Q-042) give instant events, but Juan can remove them, so nothing may depend on them.

## Decision
- **The follower:** one loop in `server/claude/follower.ts`. It runs every 3 s, and also at once on start and on any hook event. It covers every task with a session that isn't cancelled, including archived projects (quietly, Q-039).
- **The status function:** `claude/status.ts` is pure, `(transcript tail, live registry, run record, latest hook event, now) → {status, activity, question, finalText}`, and is unit-tested against fixtures.
- **What is persisted:** transitions are written to the task (status, top of lane, history, question, askedAt, finalText). Activity goes to the in-memory LiveMap.
- **Manual moves (Q-004):** recorded as `session.manualMoveAt`. Detection overrides a manual move only when `lastActivityAt > manualMoveAt`.
- **Pending launches (R-CL-5, Q-024, Q-043):**
  - `session.launch.at` is persisted, and the linker matches desktop records created after it.
  - A move out of In progress deletes the session, which cancels the launch.
  - There is no timeout. Try again re-opens the deep link and keeps `launch.at`, so a send from either attempt links.
- **Hooks:** they only nudge the follower and give exact links (`SessionStart.cwd` plus `session_id`) and permission prompts (`Notification`). Status still comes from the files, so polling alone is always correct.
- **Desktop stall rule (45 s):** applies only when hooks aren't installed, or no hook event has been seen for that session.

## Options considered
- **Polling from the browser (POC).** It stops when no tab is open, so a question isn't recorded until a tab opens. The work runs once per tab, and linking can't be made reliable.
- **Hooks only.** Juan can remove them, and it isn't proven that they fire for desktop sessions (spike T12.02).
- **`fs.watch` on transcripts.** Unreliable on Windows for files that are appended to constantly, and noisy. Polling the tail of at most about 30 sessions every 3 s is cheap (R-Q-4 budget: under 300 ms).

## Consequences
- Status survives restarts, and the status rules live in one testable place.
- The server raises notifications once per `askedAt`, deduplicated across tabs.
