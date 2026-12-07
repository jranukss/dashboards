# E18 · Retire the v1 hand-off paths

Status: in progress (2026-12-06: T18.01 to T18.06 merged into v2; reopened for T18.07 (BUG-119, BUG-120), Juan's bug triage)

## Goal
Every Claude path in the app goes through in-app sessions. The desktop deep links, desktop-record reader, `claude -p` background runs, the old general-task conversations and the external terminal are gone, or kept only as Juan decides. Existing linked tasks keep their history and continue in the app.

## What Juan can verify when it is done
- Old background, desktop-linked and general-task conversations from v1 open in the app's chat with their history and continue there.
- Settings has no desktop-app or external-terminal rows (TQ-009 = A, TQ-014 = A); Machine no longer says the desktop app is "not installed" (BUG-077).

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T18.01](T18.01-background-runs-become-sessions.md) | Background runs become app sessions | T16.04 | agent | M | no |
| [T18.02](T18.02-general-conversations-in-chat.md) | General-task conversations move to chat sessions | T16.12 | agent | M | yes |
| [T18.03](T18.03-retire-desktop-handoff.md) | Retire the Claude desktop hand-off | T16.04, T17.04 | agent | M | no |
| [T18.04](T18.04-retire-external-terminal.md) | Retire the external terminal | T17.04 | agent | S | yes |
| [T18.05](T18.05-settings-wording-v2.md) | Settings and project Context wording for v2 | T18.03, T18.04 | agent | S | no |
| [T18.06](T18.06-drawer-reads-app-session.md) | The drawer's Session details read the task's app session (BUG-085, BUG-097) | T18.01 | agent | S | yes (not with T18.03) |
| [T18.07](T18.07-one-conversation-per-general-task.md) | A general task gets one conversation even when two tabs send at once; a stale "Talk to Claude" page leads to it (BUG-119, BUG-120) | none | agent | S | yes |
