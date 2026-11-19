# ADR-021 · The app process stays in the tray when its window closes, and shows when Claude needs Juan
Status: accepted (behaviour: Juan, TQ-019 = C, 2026-11-19; design: tech lead) · 2026-11-19 · Expertise: local runtime, frontend (Electron), AI engineering

## Context
- Juan chose (TQ-019 = C, 2026-11-19) "a tray icon like Orca's": an icon in the Windows notification area and the macOS menu bar that swaps to an attention image when Claude needs him, with a menu (Open, Quit, Quit and stop Claude). He also chose no one-time notice (Q-062 A): the tray makes the background work visible.
- Sessions live in the background helper (ADR-020), which is the app's executable run as Node (`ELECTRON_RUN_AS_NODE=1`). In that mode Electron's `Tray`, `Notification` and `nativeImage` do not exist, so the helper cannot draw a tray or post a native notification itself.
- Orca, read as reference only (`src/main/tray/system-tray.ts`, `tray-attention-icon.ts`, `startup/quit/window-all-closed-quit-policy.ts`, `window/main-window/main-window-close-lifecycle.ts`; docs `model/session-restore.mdx`, `notifications.mdx`):
  - The tray lives in the Electron main process. It exists only while that process runs. Quitting (Cmd+Q, tray Quit) ends the app process and its tray; the daemon keeps the agents running, unseen.
  - macOS keeps the app process alive when the last window closes (platform default). Windows quits when the last window closes, unless the setting "minimize to tray on close" is on (default off).
  - Attention is set when an agent finishes or rings the bell while no window is visible, and cleared when the window is shown or restored. Windows composes an amber dot on the 16 px app icon; macOS swaps the template image for a tinted, non-template one and redraws it when the menu bar theme changes.
  - Lessons: keep a module-level reference to the `Tray` (garbage collection removes the icon); on macOS, change the tray image outside AppKit callbacks (Orca saw deadlocks); a failed attention image falls back to the plain one.

## Decision
- **Who owns the tray: Electron main, which stays resident with no window.**
  - Closing the window (X, Alt+F4, Cmd+W) destroys the window and keeps the app process with its tray. The renderer's memory is freed. Nothing stops: the helper keeps the sessions (ADR-020).
  - `window-all-closed` never quits on either platform (assumed, pending TQ-022). Only Quit and Quit and stop Claude end the app process.
  - **Open** (tray menu, Windows left click, macOS Dock click, a second launch, a notification click) runs `ensureHelper()` (the helper may have exited when idle), then creates the window on the route it last showed, or Home.
- **Three ways out:**
  - Close the window: app in the tray, Claude keeps working, Juan is told when Claude needs him.
  - **Quit** (tray, macOS app menu, Cmd+Q): the app process exits; the helper keeps the sessions; no tray and no notifications until the app is opened again (Orca's behaviour).
  - **Quit and stop Claude** (tray, app menu, Settings → Machine; T20.06): stops the helper and quits; nothing is left.
- **Attention from the helper over the control pipe.** Main keeps one connection open and sends `subscribe`. The helper answers with a snapshot and pushes on every change:
  - `attention { waiting, working, unseenFinished, notify }`, where `waiting` is the same "waiting on Juan" set that the Machine row and the sidebar count (product rule 17) and `notify` mirrors Settings → Notifications;
  - `notify { kind: 'waiting' | 'finished', sessionId, taskId?, title }` for each new waiting prompt or finished turn;
  - `exiting { reason: 'idle' | 'stop' }` before a deliberate exit, so main does not count it as a crash.
  - The subscription does not count as a window for the helper's idle exit.
- **Attention rule** (assumed, pending the product owner, TR-037): the icon shows attention while `waiting > 0`, or after a turn finished while no window was visible, until the window is shown. The tooltip names the count.
- **Images are static files, not drawn at run time.** Windows: the 16 px app icon and an attention version with the dot (`build/tray/tray.ico`, `tray-attention.ico`, sizes 16, 20, 24, 32). macOS: a template image (`trayTemplate.png`, `@2x`) and two non-template attention images for light and dark menu bars (`tray-attention-light.png`, `tray-attention-dark.png`, `@2x`), swapped on `nativeTheme` `updated`. The ux-designer supplies them (TR-037). This is leaner than Orca's bitmap compositing and keeps the pixels in the designer's hands.
- **OS notifications while the window is closed:** main posts Electron `Notification`s from the helper's `notify` messages, with v1's copy (C-NOTE-1, C-NOTE-2) and Settings switch. While a window exists the renderer keeps posting them as in v1. Because closing destroys the window, there is never a window and main posting at once, so a notification never shows twice. On Windows, main sets the AppUserModelID to the builder's `appId`. Toasts need the installer's Start menu shortcut, so T19.01 checks them in the installed app.
- **macOS Dock badge:** `app.dock.setBadge` shows `waiting` when it is above 0 (Orca mirrors its unread count there). Windows gets no taskbar badge: an overlay icon needs a window.
- **Crash restart** (ADR-020) applies whenever the app process runs, with or without a window, so orphans are swept promptly.
- **No launch at login.** After a reboot the helper and its sessions are gone (they resume on the next message), so a tray started at login would have nothing to show.
- Linux: no tray (not a v2 platform).

## Options considered
- **A (chosen): Electron main stays resident in the tray.** One more resident process while the window is closed (Electron main with no renderer, typically tens of MB). It reuses Electron's `Tray`, `Notification` and `nativeImage` and the single-instance lock main already holds. It is Orca's shape.
- **B: the helper spawns a small tray process.** On both platforms that process has to be a full Electron main as well (the only way to get a tray and native notifications without native code), so it costs the same memory as A, plus a third kind of process, its own single-instance rules next to the app's, and a second channel to the helper. It also has to open the app, which A already is.
- **C: per-OS tray code started by the helper** (PowerShell `NotifyIcon` on Windows, a Swift helper on macOS). No Electron while closed, but two extra codebases to write, sign and test, and it would not survive the next Windows or macOS change without effort.
- **D: tray only while the window is open** (Orca's Windows default: closing quits). Least change, but the attention icon would never be seen while the window is closed, which is the point of Juan's choice.

## Consequences
- New tickets: T20.08 (tray, menu, close to tray), T20.09 (attention over the pipe, attention icon, Dock badge), T20.10 (OS notifications while the window is closed). T20.02 restarts a crashed helper while the app process runs, with or without a window. T20.06 gains the tray entry point. T20.07 loses the one-time notice (Q-062 A).
- The control pipe protocol grows `subscribe`, `attention`, `notify` and `exiting` (protocol constant 2).
- Windows hides new tray icons in the overflow by default. T19.01 asks Juan to pin it (Settings → Personalization → Taskbar → Other system tray icons).
- After a real Quit, nothing tells Juan when Claude needs him until he opens the app, as in Orca. The tray is the way to keep being told.
- ADR-020's "No tray icon and no launch at login" is replaced by this ADR; its option D ("hide to a tray instead of quitting") stays rejected, because quitting still keeps the helper's sessions.
