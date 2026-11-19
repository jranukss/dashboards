# E20 · Background helper

Status: todo

## Goal
Claude sessions keep running when Juan quits the app (TQ-012 = B, 2026-11-18). One lean background helper per user owns the server, the store and every Claude session. The app starts or adopts it, it recovers from crashes without leaving orphans, it can be stopped, it survives updates safely, and reopening the app shows everything exactly where it is.

## What Juan can verify when it is done
- Start a long session, quit the app, wait, reopen: the session is still working (or waiting for him) and the chat or terminal picks up where it is.
- Settings → Machine shows "Background helper: running since ‹time›, ‹n› Claude sessions" with Stop, which stops them all.
- Killing the helper in Task Manager while the app is open: it comes back within seconds, the killed sessions show as stopped and continue on the next message, and no `claude` process is left over.

## Design
ADR-020; `plan/v2/architecture.md` §2.1. Orca's `src/main/daemon/` was read as reference only; only the ideas listed in architecture §10 are used.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T20.01](T20.01-helper-lifecycle.md) | The helper runs detached, is adopted on app start and survives quitting | T14.03 | agent | M | no |
| [T20.02](T20.02-helper-crash-and-orphans.md) | Helper crash recovery and orphan cleanup | T20.01, T15.02 | agent | M | no |
| [T20.03](T20.03-stop-helper-and-updates.md) | Stop the helper, version changes and installers | T20.01, T14.07 | agent | M | yes |
| [T20.04](T20.04-sessions-survive-quit.md) | Sessions keep running after quit and reconnect on reopen | T20.02, T15.07, T17.01 | agent | M | no |
