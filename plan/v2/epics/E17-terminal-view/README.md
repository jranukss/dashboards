# E17 · Terminal view

Status: in progress (2026-12-06: T17.01 to T17.07 merged into v2; reopened for T17.08 (BUG-118) and T17.09 (BUG-133), Juan's bug triage)

## Goal
Juan can run any session in the real `claude` CLI inside the app, with the card following its status through hooks, and switch the same session between chat and terminal.

## What Juan can verify when it is done
- Terminals run in the background helper (ADR-020): they keep running when Juan quits the app, and reopening shows their recent output.
- A session opened in Terminal shows the real Claude Code interface, keeps its output when the pane is closed and reopened, and its task moves on the board as Claude works.
- Chat → Terminal → Chat on one session keeps one conversation (same session id), with the terminal turns visible in the chat history.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T17.01](T17.01-pty-manager-and-bridge.md) | PTY manager in the helper and the terminal WebSocket | T15.02, T15.04, T14.07 | agent | M | no |
| [T17.05](T17.05-child-env-and-input-cap.md) | Programs started by the app do not inherit ELECTRON_RUN_AS_NODE; the terminal input cap counts bytes (CR17.01-01, -02) | T17.01 | agent | S | yes |
| [T17.02](T17.02-terminal-pane.md) | The terminal pane (xterm.js in our design) | T17.01, T17.05, T16.11, T16.02 | agent | M | no |
| [T17.03](T17.03-terminal-status-from-hooks.md) | Terminal sessions drive task status through hooks | T17.01, T14.06, T15.06 | agent | S | yes |
| [T17.04](T17.04-switch-chat-terminal.md) | Switch a session between chat and terminal | T17.02, T17.03, T16.02 | agent | M | no |
| [T17.06](T17.06-terminal-spec-row-refresh.md) | The terminal app tests for links and copy survive a repaint under load (CR17.02-05; test-only) | T17.02 | agent | S | yes |
| [T17.07](T17.07-switch-not-stopped-by-you.md) | After Stop and switch the chat shows no "Stopped by you"; a cancelled request leaves its C-PERM-14 receipt (BUG-117) | T17.04 | agent | M | yes |
| [T17.08](T17.08-no-conhost-left-after-terminal.md) | Closing a terminal leaves no conhost.exe behind on Windows (BUG-118) | none | agent | S | yes (not with T17.09) |
| [T17.09](T17.09-switches-in-a-row.md) | Two switches in a row on one session run one after the other (BUG-133) | T17.08 | agent | S | no |
