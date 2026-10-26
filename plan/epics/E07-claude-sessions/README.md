# E07 · Claude sessions: start, follow, respond (the core)

Status: in-progress

## Goal
Any project task starts in Claude in one click; its card follows the session live (working, waiting with the question, in review with the final message), and Juan answers from the card, Home, a toast or a notification.

## What Juan can verify when it is done
- Start in Claude opens the desktop app with the task; after pressing send there, the card shows Claude's activity within 5 s.
- When Claude asks something, the card moves to Waiting for you with the question and Respond; a toast says Claude needs an answer.
- More options → In the background runs without a window; the reply box in the drawer answers it; Stop stops it.
- Restart the server: every card still follows its session.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T07.01](T07.01-transcript-and-status.md) | Read transcripts and map them to a status | T01.07, T02.01 | agent | M | yes |
| [T07.02](T07.02-desktop-records-and-linker.md) | Desktop session records, the live registry and session linking | T07.01 | agent | M | no |
| [T07.03](T07.03-session-follower.md) | The follower: keep every linked task in step with Claude | T07.02, T02.06 | agent | M | no |
| [T07.04](T07.04-start-in-claude-desktop.md) | Start in Claude (desktop app), with launch pending and Try again | T07.03, T06.04, T01.06 | agent | M | no |
| [T07.05](T07.05-more-options-and-background.md) | More options dialog, background runs and Stop | T07.04 | agent | M | no |
| [T07.06](T07.06-respond-and-open.md) | Respond, the reply box and Open in Claude | T07.05 | agent | M | no |
| [T07.07](T07.07-drawer-conversation-and-live-banner.md) | Drawer: the conversation, the live banner and session details | T07.06 | agent | M | no |
| [T07.08](T07.08-card-live-states-and-pulse.md) | Live lines on cards and the pulse-on-change rule | T07.03, T06.02 | agent | S | yes |
| [T07.09](T07.09-archive-delete-stop-runs.md) | Archiving and deleting stop background runs | T07.05, T05.07, T05.08 | agent | S | no |
| [T07.10](T07.10-question-toasts-and-notifications.md) | Question and finished toasts; Windows notifications | T07.06, T04.02 | agent | M | no |
| [T07.11](T07.11-status-registry-edge-cases.md) | Question detection and session parsing edge cases | — | agent | S | yes |
