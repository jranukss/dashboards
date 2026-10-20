# Talk to Claude about a general task

Status: reviewed. Requirements: R-TASK-7, R-CL-41; SPEC "General tasks and conversations".

## Trigger
**Talk to Claude about this** in a general task's drawer, or the command bar "talk to Claude about …" (creates the task and starts the conversation in one go).

## Steps
1. Juan presses Talk to Claude about this. → The drawer's conversation composer opens prefilled with the title and details; Juan can edit it.
2. Juan sends. → `claude -p --session-id <new uuid>` in `data/conversations` with read-only tools plus web (R-CL-41). The message shows; "Claude is replying…" shows on the card and in the drawer. The task's status does not change (decided, Q-022).
3. → Claude's reply appears (about 5 s). If the drawer is closed, toast "Claude replied about “‹task›”" with Open.
4. Later messages → `--resume <id>`. **Continue in terminal** opens `claude --resume <id>` in the conversations folder; anything said there shows in the drawer too.

## End state
The conversation is saved with the task; the card shows the Claude tag and Open conversation.

## Failures
| What fails | What Juan sees |
| --- | --- |
| CLI missing or call fails | The message is marked "Not sent · Try again"; the text is kept. |
| Transcript missing on disk | The drawer shows the saved messages and "Can't continue this conversation: its transcript is gone." |

## Acceptance criteria
1. Given a general task with details, when Juan presses Talk to Claude about this, then the composer holds the title and details before anything is sent.
2. Given a conversation, then Claude cannot edit files (only read-only and web tools are allowed).
3. Given a reply arrives with the drawer closed, then a toast offers to open it.
4. Given the task is moved into a project, then its conversation stays with it.

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: Q-022, Q-023, Q-029.
