# ADR-021 · A tray icon while the app runs, Orca's close behaviour per platform, attention when Claude needs Juan
Status: accepted (behaviour: Juan, TQ-019 = C and TQ-022 = B, 2026-11-19; design: tech lead) · 2026-11-19 · Expertise: local runtime, frontend (Electron), AI engineering

## Context
- Juan chose (TQ-019 = C, 2026-11-19) "a tray icon like Orca's": an icon in the Windows notification area and the macOS menu bar that swaps to an attention image when Claude needs him, with a menu (Open, Quit, Quit and stop Claude). He also chose no one-time notice (Q-062 A).
- Then (TQ-022 = B, 2026-11-19) Orca's default close behaviour: **on Windows, closing the window quits the app**; Claude keeps working in the helper, and nothing alerts Juan until he opens the app again. **On macOS, closing the window leaves the app running** in the menu bar and the Dock (the platform norm, as Orca does); Cmd+Q quits it. So the tray and its attention icon exist only while the app process runs.
- Sessions live in the background helper (ADR-020), which is the app's executable run as Node (`ELECTRON_RUN_AS_NODE=1`). In that mode Electron's `Tray`, `Notification` and `nativeImage` do not exist, so the helper cannot draw a tray or post a native notification itself.
- Orca, read as reference only (`src/main/tray/system-tray.ts`, `tray-attention-icon.ts`, `startup/quit/window-all-closed-quit-policy.ts`, `window/main-window/main-window-close-lifecycle.ts`; docs `model/session-restore.mdx`, `notifications.mdx`):
  - The tray lives in the Electron main process and exists only while that process runs. Quitting ends the app process and its tray; the daemon keeps the agents running, unseen.
  - `shouldQuitWhenAllWindowsClosed`: quit on the last window close everywhere except macOS. Windows' "minimize to tray on close" setting (default off) is not taken (TQ-022 = B).
  - Attention is set when an agent finishes or rings the bell while no window is visible, and cleared when the window is shown or restored. Windows composes an amber dot on the 16 px app icon; macOS swaps the template image for a tinted, non-template one and redraws it when the menu bar theme changes.
  - Lessons: keep a module-level reference to the `Tray` (garbage collection removes the icon); on macOS, change the tray image outside AppKit callbacks (Orca saw deadlocks); a failed attention image falls back to the plain one.

## Decision
- **Electron main owns the tray**, on Windows and macOS, for as long as the app process runs. No other process draws one.
- **Closing the window, per platform (TQ-022 = B):**
  - **Windows:** closing the window (X, Alt+F4) quits the app process, and the tray goes with it. The helper keeps the sessions. Nothing alerts Juan until he opens the app again (Orca's default). While the window is open, minimised or behind other windows, the tray and its attention icon work.
  - **macOS:** closing the window (red button, Cmd+W) destroys the window and keeps the app running, with the menu bar icon and the Dock icon. Cmd+Q, or Quit in the menu, quits it. A Dock click, the menu bar's Open, a second launch or a notification click reopens the window.
  - `window-all-closed` quits on `win32` and does nothing on `darwin`, as Orca's policy does.
- **Three ways out, both platforms:** close the window (above); **Quit** (tray, app menu; on Windows the same as closing) ends the app process and leaves the helper with the sessions; **Quit and stop Claude** (tray, app menu, Settings → Machine; T20.06) stops the helper and quits.
- **Open** (tray, macOS Dock, second launch, notification click) runs `ensureHelper()` when no window exists (the helper may have exited when idle), then shows the window, or creates it on macOS on the route it last showed.
- **Attention from the helper over the control pipe.** Main keeps one connection open and sends `subscribe`. The helper answers with a snapshot and pushes on every change:
  - `attention { waiting, working, unseenFinished, notify }`, where `waiting` is the same "waiting on Juan" set the Machine row and the sidebar count (product rule 17) and `notify` mirrors Settings → Notifications;
  - `notify { kind: 'waiting' | 'finished', sessionId, taskId?, title }` for each new waiting prompt or finished turn;
  - `exiting { reason: 'idle' | 'stop' }` before a deliberate exit, so main does not count it as a crash.
  - The subscription does not count as a window for the helper's idle exit.
- **Attention rule** (assumed, pending the product owner, TR-037): the icon shows attention while `waiting > 0`, or after a turn finished while the window was not visible (minimised, hidden behind others without focus, or, on macOS, closed), until the window is shown or focused. The tooltip names the count.
- **Images are static files, not drawn at run time.** Windows: `build/tray/tray.ico`, `tray-attention.ico` (16, 20, 24, 32 px). macOS: a template image (`trayTemplate.png`, `@2x`) and two non-template attention images for light and dark menu bars (`tray-attention-light.png`, `tray-attention-dark.png`, `@2x`), swapped on `nativeTheme` `updated`. The ux-designer supplies them (TR-037).
- **OS notifications:** while a window exists, the renderer posts them as in v1, on both platforms. **On macOS only**, while the app runs with no window, main posts Electron `Notification`s from the helper's `notify` pushes (v1 copy C-NOTE-1, C-NOTE-2; same Settings switch). On Windows a windowless app process never exists, so there is nothing to add there. Because the macOS window is destroyed on close, the renderer and main never post at the same time.
- **macOS Dock badge:** `app.dock.setBadge` shows `waiting` when it is above 0. Windows gets no taskbar badge (the tray attention icon covers the open-window case).
- **Crash restart** (ADR-020) applies whenever the app process runs: on Windows that is while the window is open; on macOS also while it runs windowless.
- **No launch at login.** After a reboot the helper and its sessions are gone (they resume on the next message), so a tray started at login would have nothing to show.
- Linux: no tray (not a v2 platform).

## Options considered (for who owns the tray)
- **A (chosen): Electron main**, for as long as it runs. Reuses Electron's `Tray`, `Notification` and `nativeImage` and the single-instance lock main already holds. Orca's shape.
- **B: the helper spawns a small tray process.** It would have to be a full Electron main too (the only way to get a tray and native notifications without native code): the same memory, a third kind of process, its own single-instance rules and a second channel to the helper. With TQ-022 = B it would also contradict Juan's choice that nothing runs visibly on Windows after the window closes.
- **C: per-OS tray code started by the helper** (PowerShell `NotifyIcon`, a Swift helper). Two extra codebases; rejected for the same reason.

## Options considered (for closing the window; Juan chose, TQ-022)
- **A:** keep the app in the tray on both platforms. Alerts while the window is closed on Windows; one resident app process.
- **B (chosen by Juan):** Orca's default: quit on Windows, stay running on macOS. No resident process on Windows; no alerts there until the app is reopened.
- **C:** A with a Settings choice.

## Consequences
- New tickets: T20.08 (tray, menu, close behaviour per platform), T20.09 (attention over the pipe, attention icon, Dock badge), T20.10 (OS notifications while the app runs windowless: macOS only). T20.02 restarts a crashed helper while the app process runs. T20.06 gains the tray entry point. T20.07 loses the one-time notice (Q-062 A).
- The control pipe protocol grows `subscribe`, `attention`, `notify` and `exiting` (protocol constant 2).
- On Windows, after the window closes, Claude can wait for Juan unseen until he opens the app; Home's Waiting list and the board show it then. This is Juan's choice (TQ-022 = B).
- Windows hides new tray icons in the overflow by default. T19.01 asks Juan to pin it (Settings → Personalization → Taskbar → Other system tray icons).
- ADR-020's "No tray icon and no launch at login" is replaced by this ADR.
- Amended 2026-11-19 the same day: first written with "closing keeps the app in the tray on both platforms" (TQ-022 assumed A); Juan chose B.
