# E08 · General-task conversations with Claude

Status: in-progress

## Goal
Any general task can have a conversation with Claude, saved with the task, continued in a terminal, and kept when the task moves into a project.

## What Juan can verify when it is done
- Open a general task → Talk to Claude about this: the composer holds the title and details; Claude replies in about 5 s.
- Close the drawer before the reply: a toast offers to open it.
- Continue in terminal: anything said there shows in the drawer.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T08.01](T08.01-conversation-backend.md) | Conversation backend for general tasks | T07.01, T02.06, T01.08 | agent | M | yes |
| [T08.02](T08.02-general-drawer-chat.md) | Drawer chat for general tasks | T08.01, T06.04, T03.09 | agent | M | no |
| [T08.03](T08.03-conversation-hardening.md) | Conversation backend hardening: general tasks only, no unhandled rejection, no duplicate after a retry | T08.01 | agent | S | yes |
