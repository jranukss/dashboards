# Open items (v2 design)

| # | Item | Owner | Blocks the build? |
| --- | --- | --- | --- |
| 1 | DQ-010 (was DQ-006): a page, a wider drawer or a side pane (assumed page) | Juan | T16.01 layout only; page is drawn |
| 2 | DQ-011 (was DQ-007): dock pending cards above the composer, or inline at the end (assumed dock) | Juan | T16.02, T16.03 placement |
| 3 | DQ-012 (was DQ-008): terminal keys. **Answered by Juan 2026-11-19: Ctrl+] and Ctrl+[ (Cmd on a Mac).** Applied. No Claude Code binding for Ctrl+]; Ctrl+[ was the Escape byte | Closed | No |
| 4 | DQ-013 (was DQ-009): terminal follows the theme (assumed) | Juan | T17.02 |
| 5 | Q-055 (tab), Q-056 (General entry), Q-057 (Home and toasts), Q-062, Q-063: drawn as assumed by the main thread, not yet Juan's | Juan | T16.05, T18.02; the lists are drawn, only placement could change |
| 6 | CR-V2-01 to CR-V2-05 not delivered (product owner unreachable): extra strings, dock layout, counting wording, entry points, helper confirms | Product owner (via main thread) | No: the design uses the proposed strings, marked in the screen files |
| 7 | Whole-window helper states are static pages served by Electron; Try again and Copy log path need a path to main | Tech lead | T20.02 UI |
| 8 | xterm screen-reader mode is off; Chat view is the alternative. Confirm acceptable | Tech lead, Juan | No |
| 9 | Terminal font loading, self-hosted fonts, renderer choice (canvas or WebGL) | Tech lead | No |
| 10 | Menu focus behaviour changed for every Menu; re-run the v1 specs that open the Move menu | Tech lead | No |
| 11 | Hooks give `session_id` after `/clear` or `/resume` so the task can follow (product rule, Should) | Tech lead | No |
| 12 | No browser, axe or screen reader run on the new components; add an axe pass per state to T16 and T17 acceptance | Tech lead | No |
| 13 | Design system and canvas republish: working copies are in `design/`; the published versions are in `plan/v2/requests.md` | Designer | No |
| 14 | A `MachineRow` molecule (Settings rows are markup in v1) | Tech lead | No |
| 15 | Skeleton states for the session lists and log are specified, not drawn | Designer | No |
| 16 | DQ-014: tray menu's first row (waiting, finished, working), or none as Orca (assumed: row) | Juan | T20.08 menu template only |
| 17 | DQ-015: Quit and stop Claude asks only when sessions work or wait (assumed), or always as Orca | Juan | T20.06 |
| 18 | DQ-016: the areas Ctrl+] and Ctrl+[ cycle (assumed Header, Messages, Requests, Message box; Header, Terminal) | Juan | T17.02, T17.04, T16.01 |
| 19 | DQ-017: the tray picture (assumed the `>_` tile, which also seeds the app icon) | Juan | Image files only; no logic |
| 20 | CR-V2-06 to CR-V2-08 not sent: tray strings C-HLP-21 to -28, Quit and stop Claude confirm, terminal hint and areas. The design uses them as proposed | Product owner (via main thread) | No |
| 21 | Attention rule: do finished turns (In review) count? Planned yes while the window is not seen; the product owner confirms | Product owner | T20.09 |
| 22 | The 8 tray images are generated; check them on real hardware (Windows light and dark taskbar at 100% to 200%, macOS light and dark bar) | Tech lead, Juan | No |
| 23 | A failure line in the Quit and stop Claude dialog ("Couldn't stop everything. Try again.", proposed) needs a stop time limit from the helper | Tech lead | No |
| 24 | DQ-018 (assumed A): the C-CHAT-26 line is hidden on an archived project's paused rows | Juan | T16.15 |
| 25 | DQ-019 (assumed A): paused and queued rows show 4 lines, Edit shows all | Juan | T16.15 |
| 26 | CR-V2-09 not sent: edit box name and visible caption (C-CHAT-28) differ; one-line change after the product owner answers | Product owner (via main thread) | No |
| 27 | Design system and canvas changes of TR-038 and TR-041 are in the working copies only; publishing to claude.ai was not done | Main thread | No |
| 28 | DQ-020 (assumed A): at 360 to 480 px wide with a card docked the page scrolls up and down; or compact the header and composer (B) or hide the log (C) | Juan | T16.22 (the floors are built either way) |
| 29 | CR-V2-10 not sent: session-view.md item 1 and AC 12 do not say that a card's heading and buttons stay in view or that the log has a floor. The design (TR-044) follows the proposal | Product owner (via main thread) | No |
| 30 | The middle of a docked card is a scroller with no tabindex; keyboard focus on it relies on Chromium 130 or later (Electron 33 or later). If the shipped Electron is older, add `tabIndex 0` and a group role (components.md PermissionCard) | Tech lead | T16.22 |
