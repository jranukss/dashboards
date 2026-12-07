# E15 · Claude sessions in the background helper

Status: done (2026-12-06: T15.01 to T15.13 all merged into v2; T15.13 merged ea8ebb8)

## Goal
The app can run Claude Code sessions itself through the Agent SDK on Juan's installed `claude`: start or resume, stream messages, hold permission and question prompts until answered, drive task status, and stop every process it owns. No new screens yet; all of it is reachable through `/api/sessions` and SSE.

## What Juan can verify when it is done
- With the fake SDK, `curl` can start a session on a fixture task, see streamed `chat` events, answer a permission prompt, and watch the task move In progress → Waiting for you → In review on the board.
- Every `claude` process is owned and stoppable: stopping the background helper (E20) leaves none behind. Quitting the app keeps sessions running (TQ-012 = B).
- A message queued before a Stop, an error, a usage limit, a crash or an archive is held as Paused and never sent by itself (Juan's Q-069 C); `curl` can send one, edit, remove, remove all or resume them; Juan's next message sends them after it (Q-070 A); a queued message being edited is held (Q-071 B).
- All of it runs in the background helper (ADR-020); the browser harness runs the same code in the Vite process.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T15.01](T15.01-session-records-schema-v5.md) | Claude sessions as store records (schema v5) | T14.02 | agent | M | yes |
| [T15.02](T15.02-claude-process-spawner.md) | Our own Claude process spawner, environment and version check | T14.01 | agent | M | yes |
| [T15.03](T15.03-fake-sdk.md) | A scripted fake SDK for tests and fixtures | T14.01 | agent | S | yes |
| [T15.04](T15.04-chat-session-manager.md) | Chat session manager: start, resume, stream, interrupt, close | T15.01, T15.02, T15.03 | agent | M | no |
| [T15.05](T15.05-permission-and-question-prompts.md) | Permission and question prompts held until Juan answers | T15.04 | agent | M | no |
| [T15.06](T15.06-session-drives-task-status.md) | An app session drives its task's status, toasts and notifications | T15.05 | agent | M | no |
| [T15.10](T15.10-paused-queue.md) | The queue pauses after Stop, an error or a crash (Paused messages in the manager) | T15.06, T20.01 | agent | M | no |
| [T15.07](T15.07-sessions-api-and-events.md) | Sessions API, chat events and history (with the paused-message routes) | T15.10 | agent | M | no |
| [T15.11](T15.11-queued-edit-hold.md) | The edit hold on a queued message (the queue waits at it; lapses 2 minutes after the page closes) | T15.07 | agent | S | no |
| [T15.08](T15.08-archive-and-delete-stop-sessions.md) | Archiving or deleting stops the Claude sessions it owns | T15.07 | agent | S | yes |
| [T15.09](T15.09-prompt-text-juan-approves.md) | What Juan approves is complete and clean (prompt summaries, sanitising, every question answered) | T15.05 | agent | S | yes |
| [T15.12](T15.12-invisible-answers-and-long-tool-names.md) | An answer of only invisible characters is refused, and a long tool name cannot stretch the summary (BUG-090, CR15.09-01) | T15.09 | agent | S | yes |
| [T15.13](T15.13-archived-sessions-refused-on-server.md) | An archived project's sessions refuse send, stop, settings changes, answers and the terminal on the server (BUG-093) | T15.07, T16.13 | agent | S | yes (not with T20.11 or T18.01) |
