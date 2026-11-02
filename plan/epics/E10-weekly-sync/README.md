# E10 · Weekly sync notes

Status: todo

## Goal
Juan tells the Assistant what happened in his own words; it files clean notes under each client for the Wednesday-to-Tuesday week, asks when something is missing, and the Tuesday report is one Copy.

## What Juan can verify when it is done
- Type "initech pushed the kickoff to nov": a note appears under Initech with a receipt and Undo.
- A message with no client: the Assistant asks which client and files the rest at once.
- Copy this week: the clipboard holds client names and "- " bullets only.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T10.01](T10.01-weekly-page-and-cycle.md) | Weekly sync notes page and the week cycle | T04.01, T02.05, T03.09 | agent | M | no |
| [T10.02](T10.02-assistant-backend.md) | The Weekly sync Assistant backend | T10.01, T01.08 | agent | M | no |
| [T10.03](T10.03-assistant-chat-ui.md) | Assistant chat panel | T10.02 | agent | S | no |
| [T10.04](T10.04-notes-editing-clients-instructions.md) | Editing notes, the Clients dialog and Assistant instructions | T10.01, T04.02 | agent | M | yes |
| [T10.05](T10.05-copy-the-week.md) | Copy this week and Copy as text | T10.01, T10.04 | agent | S | yes |
| [T10.06](T10.06-assistant-prompt-by-file.md) | Long Assistant instructions never break a message (system prompt by file) | T10.04 | agent | S | yes |
| [T10.07](T10.07-assistant-crash-cleanup.md) | After a crash mid-call, no Assistant prompt file stays on disk and the unanswered message reads Not sent (BUG-055, BUG-056) | T10.06 | agent | S | yes |
| [T10.08](T10.08-receipt-undo-unreachable.md) | Assistant receipt Undo waits while the server is unreachable | T10.03 | agent | S | yes |
| [T10.09](T10.09-long-words-wrap.md) | Long unbroken words wrap inside note cards and chat messages (BUG-057, BUG-058) | T10.03, T10.05 | agent | S | yes |
