> **2026-12-13: look superseded.** Juan moved the whole app to Orca's look (Q-077 C, Q-090 A). Colours, type, radii, icons, CC component names and artboard links in this file are replaced by [orca-look/README.md](../orca-look/README.md). States, keyboard, copy and responsive rules here still apply.

# Command Center v2: design handoff for Claude in the app

Answer to TR-036 (`plan/v2/requests.md`), 2026-11-19. v2 runs Claude Code inside the app: a chat view and a terminal view of one session, a background helper that keeps sessions running after the app quits, and the entry points to both. This folder adds to `../` (the v1 handoff); everything not named here is unchanged from v1.

## Reading order
1. `design-spec.md`: what is new in tokens, layout, motion, keyboard, copy; the two accessibility decisions that need a technical answer.
2. `components.md`: the 14 new components and the changes to Menu, ChatMessage, AttentionPanel (props, states, accessibility contract).
3. `screens/`: `session-page.md` (chat and terminal), `session-lists.md` (project tab, General conversations, sidebar), `entry-points.md` (task card, drawer, Home, toasts, dialogs), `background-helper.md`, `tray-and-quit.md` (tray icon, attention, quit; added for TR-037, with the images in `tray/`).
4. `traceability.md`: each TR-036 item and `product/v2` requirement to artboard and component, gaps marked.
5. `open-items.md`: what is not settled, owner, whether it blocks.

## Sources
- Design system working copy: `../../design/system/project/` (READMEs, previews, `index.d.ts`, `tokens.json`). Published artifact: https://claude.ai/artifact/3TquFiAHpDG2xh7CQkQwSc (version in `plan/v2/requests.md`).
- Canvas working copy: `../../design/canvas/project/`; page "Redesign" has the 14 artboards named "App · …" (below the v1 screens), page "UI parts" has "Session components" (light and dark). https://claude.ai/artifact/5XcwYBaVTSLELPgYRufTsV
- Requirements: `../../product/v2/` (README, `copy.md` string IDs, `sessions.md`, `flows/`, `screens/session-view.md`); questions Q-055 to Q-064.
- Design records: `../../design/` (changelog, open-questions DQ-010 to DQ-017, review/po-requests.md CR-V2-01 to CR-V2-08).
- **Numbering:** the v2 design questions were first numbered DQ-006 to DQ-009, which v1 already used. Renumbered 2026-11-19: DQ-006 → DQ-010 (where a session lives), DQ-007 → DQ-011 (docked cards), DQ-008 → DQ-012 (terminal keys, answered), DQ-009 → DQ-013 (terminal theme). `plan/` and `product/v2/` may still carry the old numbers followed by "(v2)".

## What this review decided
- Where a session lives: a full page `/sessions/:id` (assumed, DQ-010). The drawer keeps task details and one button into the session.
- Pending permission, question and plan cards dock above the composer (assumed, DQ-011); queued messages sit above the box.
- Chat and terminal are one session behind a Chat | Terminal switch in the header; the terminal's keys are Ctrl+] and Ctrl+[ (Cmd on a Mac), which move between the session page's areas (Juan, DQ-012, 2026-11-19; area list assumed, DQ-016); the terminal follows the app theme (assumed, DQ-013).
- **Tray (TR-037, Juan 2026-11-19):** a tray icon while the app runs, with an attention image when Claude needs him (images in `tray/`, spec in `screens/tray-and-quit.md`); on Windows closing the window quits the app, on macOS it stays in the menu bar and Dock; Quit and stop Claude confirms in our Dialog; no "Claude keeps working" notice. Removed from the design: the one-time notice Banner (C-HLP-17).
- Project sessions: third project tab "Claude sessions" (Q-055 = C, assumed). Free-standing conversations: sidebar item "General conversations" (Q-056 = A, assumed). Sessions without a task show on Home and raise toasts (Q-057 = A, assumed).
- Counts: 14 new components, 4 changed, 4 new icons, 22 new tokens (21 colours, 1 size), 17 artboards (the 17th is "App · Tray and quit"), 8 tray images.
- 8 change requests to the product owner (CR-V2-01 to CR-V2-08). CR-V2-01 to -05 were relayed and answered; CR-V2-06 to -08 (tray strings, quit confirm, terminal keys and areas) are not sent (product owner unreachable); text in `design/review/po-requests.md`.

## Open risks for the tech lead
1. **Whole-window helper states are static pages.** The helper is the server, so "couldn't start", "keeps stopping" and "can't reach" cannot be React routes served by it. Electron must serve them from its own files with `tokens.css` and `bundle.css` inlined; Try again and Copy log path need a path to main (preload exposes only `version` and `pickFolder`).
2. **xterm accessibility.** `screenReaderMode` is off; the Chat view of the same session is the accessible equivalent. Confirm that is acceptable for the use (one sighted user today).
3. **Claude Code's own colours in a light terminal.** Tokens and `minimumContrastRatio: 4.5` cover it; the terminal spike must look at Claude Code's theme setting (DQ-013).
4. **Fonts in xterm.** Load Geist Mono before `term.open()` (see design-spec); self-host the three families in the packaged app (no Google Fonts at runtime).
5. **Menu focus changes** (opens onto the checked or first item, closes on blur) apply to the v1 Move menu too; the v1 e2e specs that open it should be re-run.
6. **Closing the window on Windows quits the app (TQ-022 = B).** Claude keeps working but cannot alert Juan until he reopens the app: a request raised meanwhile waits unseen. Juan chose this; the design adds no notice (Q-062 = A). The tray and its attention image exist only while the app runs.
7. **Tray images are drawn, not photographed on real hardware.** Contrast is calculated and the pixels were inspected on a preview sheet; look at them on a real Windows taskbar (light and dark, 100% to 200%) and a real macOS menu bar before release. The translucent macOS bar makes the dot's contrast a range, not a number.
8. **Keys that move between areas.** Ctrl+[ no longer works as Escape inside the app's terminal (Claude Code vim mode). Ctrl+] and Ctrl+[ must be matched by physical key and swallowed in xterm's key handler, or xterm sends them to Claude. Test on a non-US layout.
9. **Not verified:** no browser, no axe, no screen reader was run on the new components. They were server-rendered under Node, contrast-checked by calculation and read against the standards. T16 and T17 acceptance should include an axe pass per state.
