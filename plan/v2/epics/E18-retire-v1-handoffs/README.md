# E18 · Retire the v1 hand-off paths

Status: todo (Juan answered TQ-009 = A, TQ-013 = A, TQ-014 = A on 2026-11-18; tickets wait on E16 and E17; T18.02 is blocked on TR-035 through T16.05)

## Goal
Every Claude path in the app goes through in-app sessions. The desktop deep links, desktop-record reader, `claude -p` background runs, the old general-task conversations and the external terminal are gone, or kept only as Juan decides. Existing linked tasks keep their history and continue in the app.

## What Juan can verify when it is done
- Old background, desktop-linked and general-task conversations from v1 open in the app's chat with their history and continue there.
- Settings has no desktop-app or external-terminal rows (TQ-009 = A, TQ-014 = A); Machine no longer says the desktop app is "not installed" (BUG-077).

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T18.01](T18.01-background-runs-become-sessions.md) | Background runs become app sessions | T16.04 | agent | M | no |
| [T18.02](T18.02-general-conversations-in-chat.md) | General-task conversations move to chat sessions | T16.05 | agent | M | yes |
| [T18.03](T18.03-retire-desktop-handoff.md) | Retire the Claude desktop hand-off | T16.04, T17.04 | agent | M | no |
| [T18.04](T18.04-retire-external-terminal.md) | Retire the external terminal | T17.04 | agent | S | yes |
