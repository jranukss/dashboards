# Open items (v2 design)

| # | Item | Owner | Blocks the build? |
| --- | --- | --- | --- |
| 1 | DQ-006: a page, a wider drawer or a side pane (assumed page) | Juan | T16.01 layout only; page is drawn |
| 2 | DQ-007: dock pending cards above the composer, or inline at the end (assumed dock) | Juan | T16.02, T16.03 placement |
| 3 | DQ-008: leave key for the terminal (assumed Ctrl Shift M) | Juan | T17.02; tech lead also confirms no conflict in Claude Code and Windows |
| 4 | DQ-009: terminal follows the theme (assumed) | Juan | T17.02 |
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
