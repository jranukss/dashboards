# ADR-016 · Claude sessions become store records with one owning process; chat and terminal hand over by resume
Status: accepted · 2026-11-18 · Expertise: data, AI engineering

## Context
- Sessions start from a task, a project or a general conversation (Juan). v1 keeps a session inside its task (`TaskSession`).
- A session can switch between chat and terminal on the same Claude session id. Two processes writing one transcript corrupt it.

## Decision
- Schema v5 adds `Store.sessions: ClaudeSession[]` (architecture §4). `TaskSession.kind` gains `'app'` with `appSessionId`, so task views keep working.
- The migration turns v1 background sessions into records. Desktop links follow TQ-009.
- `server/claude/sessions` keeps one lock per `claudeSessionId`. Chat, terminal, adopted v1 runs and the switch all take it.
- A switch happens only when no turn runs and no prompt is pending (otherwise Juan confirms and Claude is stopped). It waits for the old process to exit, then resumes in the other view without forking.

## Options considered
- **A (chosen):** records plus one owner.
- **B:** keep sessions inside tasks and create placeholder tasks for project and general sessions. Pollutes boards and counts.
- **C:** Orca's "continue as a copy" (fork). Two conversations where Juan asked for one.

## Consequences
- `shared/model.ts`, the migration chain and the commands grow. v1's selectors and counts are untouched.
