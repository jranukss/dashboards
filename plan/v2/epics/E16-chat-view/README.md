# E16 · Chat view

Status: todo (blocked on design: TR-036 to the ux-designer and TR-035 to the product owner, both being relayed by the main thread after 2026-11-18; Juan's TQ-009, TQ-013 and TQ-016 answers are in)

## Goal
Juan opens a Claude session from a task, a project or a general conversation and talks to Claude right there in our design: streaming replies, tool activity, permission and question cards, stop, and mode and model controls.

## What Juan can verify when it is done
- Start in Claude on a task opens the chat in the app; Claude's reply streams in; the card moves on the board.
- A permission card and a question card can be answered in the chat, from Home's Waiting list, or from the toast.
- A project can have sessions without tasks; general conversations run read-only.

## Why the tickets are blocked
New UI must use our design system, and the product rules for where sessions live and what Start in Claude does are not written yet. The exact list of what is needed is in `plan/v2/requests.md` (TR-035, TR-036). When the answers land, the tech lead fills the layout, copy and accessible names into each ticket and sets them to `todo`. Behaviour, data and tests below do not depend on the answers.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T16.01](T16.01-chat-design-system-port.md) | Port the chat design-system components | TR-036 | agent | M | yes |
| [T16.02](T16.02-chat-view.md) | The chat view: history, streaming, send, stop | T16.01, T15.07 | agent | M | no |
| [T16.03](T16.03-permission-and-question-cards.md) | Permission and question cards, and Respond opens them | T16.02 | agent | M | no |
| [T16.04](T16.04-start-in-claude-in-app.md) | Start in Claude opens an in-app session | T16.02, TR-035 | agent | M | no |
| [T16.05](T16.05-project-and-general-sessions.md) | Sessions from a project and general conversations | T16.02, TR-035 | agent | M | no |
| [T16.06](T16.06-mode-and-model-controls.md) | Permission-mode and model controls in the composer | T16.02 | agent | S | yes |
