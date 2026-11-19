# Background helper

- **Artboard:** "App · Background helper".
- **Requirements:** `product/v2/flows/background-helper.md`; copy C-HLP-1 to C-HLP-16, C-HLP-19, C-HLP-20, C-SET-1 to C-SET-4; TR-036 item 9; ADR-020. The tray, the attention icon and Quit and stop Claude are in `tray-and-quit.md`.

## Settings → Machine (Settings page, `#machine`)
- Row **Background helper** (dt) with: state line, a dot plus "Running since ‹09:14› · ‹n› Claude sessions working" (C-HLP-2; n counts sessions working or waiting; "no Claude sessions working" at 0); mono line "Process ‹pid› · Log: ‹path›"; caption C-HLP-4; buttons **Stop background helper** (secondary, small), **Quit and stop Claude** (secondary, small; opens the confirm in `tray-and-quit.md`) and **Copy path** (ghost, small).
- Stop: if any session is working or waiting, an alertdialog "Stop the background helper?" with C-HLP-7 (plus the waiting-requests line when requests wait); buttons Cancel (focus) and **Stop helper** (danger). With none, no dialog. Stopping restarts the helper at once; toast C-HLP-9 "Background helper restarted. ‹n› Claude sessions were stopped."
- Row **Claude Code**: "Claude Code ‹version›" (C-SET-1) or, too old, the alert state with C-SET-2 (waiting colours and an alert icon; the CLI-missing Banner pattern on top).
- Row **Command Center data**: a caption under the path, C-SET-3 (or C-SET-4 when the copy failed).
- Removed rows and card: Claude desktop app data, Terminal, "Opening things" (see `product/v2/changes-to-v1.md`).
- Keyboard: Check again, rows with buttons in order (Stop background helper, Quit and stop Claude, Copy path), then the rest of the page.

## Banners (AppShell `banner` slot, above the page header, every screen)
There is no "Claude keeps working after you close" notice (Q-062 = A, Juan 2026-11-19); the tray icon makes the helper visible instead.
1. Update (C-HLP-16): `accent` Banner, icon refresh, no Close, action **Restart now** (opens the same confirm when sessions work or wait; otherwise restarts at once). It clears when the helper restarts.
2. Reconnecting (C-HLP-15): warning Banner, no action; disappears when the helper answers. Send and the card buttons are disabled with C-CHAT-15 meanwhile.
- A banner's buttons are the first Tab stops in main (Banner rule).

## Whole-window states (StartupNotice, static pages served by Electron)
- Couldn't start (C-HLP-12), keeps stopping (C-HLP-13), can't reach (C-HLP-14): alert icon, h1, body with the reason and "Details are in ‹log path›.", buttons **Try again** (primary, focused) and **Copy log path**.
- Try again shows the button `loading` and announces that the helper is starting again; success reloads into the app.
- Not React routes of the helper: inline `tokens.css` and `bundle.css`, no network. Dark follows `prefers-color-scheme`.
- 360px: card padding and buttons fill the row.

## States
Running with sessions; running with none; Claude Code old; copy failed; stopping (button `loading`, dialog closed); update pending; reconnecting; the three window states.
