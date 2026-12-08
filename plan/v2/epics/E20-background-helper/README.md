# E20 · Background helper

Status: in progress (2026-12-07: T20.01 to T20.14 and T20.16 merged into v2; T20.15 blocked on TR-047 (BUG-127); T20.17 todo after T19.02 (BUG-131, BUG-132); T20.18 todo, low priority, not scheduled until Juan answers TQ-025; Windows tray hand check from T20.09 still with Juan, macOS checks in T19.02)

## Goal
Claude sessions keep running when Juan quits the app (TQ-012 = B, 2026-11-18). One lean background helper per user owns the server, the store and every Claude session. The app starts or adopts it, it recovers from crashes without leaving orphans, it can be stopped, it survives updates safely, and reopening the app shows everything exactly where it is.

## What Juan can verify when it is done
- Start a long session, quit the app, wait, reopen: the session is still working (or waiting for him) and the chat or terminal picks up where it is.
- Settings → Machine shows "Background helper: running since ‹time›, ‹n› Claude sessions" with Stop, which stops them all.
- While the app runs, a Command Center icon sits in the notification area (menu bar on macOS); it changes when Claude waits for him or finishes, and its menu opens the app, quits it, or quits and stops Claude (TQ-019 = C, ADR-021). On Windows closing the window quits the app (Claude keeps working; no alerts until reopened); on macOS closing the window keeps the app in the menu bar and the Dock, with notifications (TQ-022 = B).
- Killing the helper in Task Manager while the app is open: it comes back within seconds, the killed sessions show as stopped and continue on the next message, and no `claude` process is left over.

## Design
ADR-020; `plan/v2/architecture.md` §2.1. Orca's `src/main/daemon/` was read as reference only; only the ideas listed in architecture §10 are used.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T20.01](T20.01-helper-lifecycle.md) | The helper runs detached, is adopted on app start and survives quitting | T14.03 | agent | M | no |
| [T20.02](T20.02-helper-crash-and-orphans.md) | Helper crash recovery and orphan cleanup | T20.01, T15.02 | agent | M | no |
| [T20.03](T20.03-stop-helper-and-updates.md) | Stop the helper, version changes and installers | T20.01, T14.07, T20.02 | agent | M | yes |
| [T20.04](T20.04-sessions-survive-quit.md) | Sessions keep running after quit and reconnect on reopen | T20.02, T15.07, T17.01 | agent | M | no |
| [T20.05](T20.05-helper-startup-pages.md) | Whole-window helper pages: couldn't start, keeps stopping, can't tell | T20.02, T16.11 | agent | M | yes |
| [T20.06](T20.06-quit-and-stop-claude.md) | Quit and stop Claude | T20.03, T20.02 | agent | M | yes |
| [T20.07](T20.07-helper-sidebar-line-and-notice.md) | The sidebar's helper line | T20.02, T15.07 | agent | S | yes |
| [T20.08](T20.08-tray-and-close-to-tray.md) | A tray icon while the app runs, and Orca's close behaviour per platform | T20.06, T20.02, T14.08, T14.07 | agent | M | no |
| [T20.09](T20.09-tray-attention.md) | The tray shows when Claude needs Juan (attention icon, tooltip, Dock badge) | T20.08, T15.06, T16.14 | agent | M | no |
| [T20.10](T20.10-notifications-while-closed.md) | macOS notifications while the app runs with no window | T20.09, T14.05 | agent | S | no |
| [T20.11](T20.11-one-stopped-row.md) | A session stopped by the app shows one stopped row, never "Stopped by you" (BUG-108) | T20.03 | agent | S | yes (not with T16.21 or T20.06) |
| [T20.12](T20.12-crash-spec-flake.md) | crash.spec waits for the new helper's origin before navigating (BUG-109) | T20.02 | agent | S | yes |
| [T20.13](T20.13-crash-spec-load-waits.md) | crash.spec under load: the restart loop waits on the supervisor, and the launch helper's quit cannot hang (BUG-114, BUG-115; test-only) | T20.12 | agent | S | yes (not with T20.06 if it edits launch.ts) |
| [T20.14](T20.14-crash-spec-kill-after-adopt.md) | crash.spec kills a restarted helper only after the app adopted it, and a helper that fails to start leaves a line in host.log (BUG-122; test plus one log line) | T20.13 | agent | S | yes (not with another ticket editing electron/helper.ts or crash.spec.ts) |
| [T20.15](T20.15-sidebar-sticks.md) | The sidebar stays in view, so Settings and the status lines are always visible (BUG-127; blocked on TR-047, ux-designer) | TR-047 answered | agent | S | yes |
| [T20.16](T20.16-startup-page-navigation-guard.md) | The helper's startup pages cannot be navigated away (BUG-129) | none | agent | S | yes (not with T20.14 on electron/main.ts unless rebased) |
| [T20.17](T20.17-macos-notification-click-edges.md) | A clicked macOS notification lands on the task without an app session, and on the session once the helper is back (BUG-131, BUG-132) | T19.02, T20.10 | agent | S | yes |
| [T20.18](T20.18-slow-app-exit-under-load.md) | Find where the app's 20 s exit goes on a busy machine, and remove any of it that is ours (low priority; not scheduled, TQ-025) | none | agent | S | yes (not with another ticket editing electron/main.ts) |

Copy and design come from `product/v2/flows/background-helper.md`, `product/v2/copy.md` (C-HLP-*) and `handoff/v2/screens/background-helper.md` (answered 2026-11-19). Product rule (2026-11-18): only sessions that were working or waiting get a stopped reason and count in the helper's number.

Juan, 2026-11-19: tray icon like Orca's (TQ-019 = C, ADR-021; T20.08 to T20.10), Orca's close behaviour (TQ-022 = B: Windows quits on close, macOS keeps running), no one-time notice (Q-062 A; removed from T20.07), Quit and stop Claude confirmed (Q-063 B). TR-037 answered the same day: tray copy C-HLP-21 to C-HLP-29, the designer's images in `handoff/v2/tray/` (shipped by T14.07), the attention rule (waiting = Home's header count; the finished dot clears on shown and focused), the Quit and stop Claude confirm with a Settings → Machine button and a failure path. Assumed pending Juan: DQ-014 B (status row), DQ-017 A (the `>_` picture). DQ-015 decided by Juan 2026-11-25: Orca's way, Quit and stop Claude always asks, even when nothing runs (T20.06, T20.08).
