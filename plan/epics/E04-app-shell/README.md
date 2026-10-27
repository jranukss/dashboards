# E04 · App shell, navigation and toasts

Status: in-progress

## Goal
The real app shell replaces the prototype: the sidebar with live counts, routes for every page, the toast system and the server-unreachable banner.

## What Juan can verify when it is done
- The sidebar shows Juan's real projects alphabetically with open-task counts, the Due dates count and the Weekly sync "due Tue" line.
- At 360 px the sidebar opens from a menu button.
- Stopping the server shows "Can't reach Command Center's server…" and disables saving buttons.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T04.01](T04.01-shell-router-sidebar.md) | App shell, routes and the live sidebar; prototype UI removed | T02.06, T02.07, T02.08, T03.07, T03.10 | agent | M | no |
| [T04.02](T04.02-toast-system.md) | Toasts: one region, the queue rules and Ctrl+Z Undo | T04.01, T03.06 | agent | M | no |
| [T04.03](T04.03-server-unreachable.md) | Server-unreachable banner and disabled saving | T04.01 | agent | S | yes |
| [T04.04](T04.04-shell-nav-fixes.md) | Shell fixes: scrim close returns focus to Menu, same-page links add no history, unknown URLs mark no row | T04.01 | agent | S | yes |
| [T04.05](T04.05-undo-toast-cansave.md) | The Undo toast and Ctrl+Z wait while the server is unreachable | T04.02, T04.03 | agent | S | yes |
