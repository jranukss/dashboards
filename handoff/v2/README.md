# Command Center v2: design handoff for Claude in the app

Answer to TR-036 (`plan/v2/requests.md`), 2026-11-19. v2 runs Claude Code inside the app: a chat view and a terminal view of one session, a background helper that keeps sessions running after the app quits, and the entry points to both. This folder adds to `../` (the v1 handoff); everything not named here is unchanged from v1.

## Reading order
1. `design-spec.md`: what is new in tokens, layout, motion, keyboard, copy; the two accessibility decisions that need a technical answer.
2. `components.md`: the 14 new components and the changes to Menu, ChatMessage, AttentionPanel (props, states, accessibility contract).
3. `screens/`: `session-page.md` (chat and terminal), `session-lists.md` (project tab, General conversations, sidebar), `entry-points.md` (task card, drawer, Home, toasts, dialogs), `background-helper.md`.
4. `traceability.md`: each TR-036 item and `product/v2` requirement to artboard and component, gaps marked.
5. `open-items.md`: what is not settled, owner, whether it blocks.

## Sources
- Design system working copy: `../../design/system/project/` (READMEs, previews, `index.d.ts`, `tokens.json`). Published artifact: https://claude.ai/artifact/3TquFiAHpDG2xh7CQkQwSc (version in `plan/v2/requests.md`).
- Canvas working copy: `../../design/canvas/project/`; page "Redesign" has the 14 artboards named "App · …" (below the v1 screens), page "UI parts" has "Session components" (light and dark). https://claude.ai/artifact/5XcwYBaVTSLELPgYRufTsV
- Requirements: `../../product/v2/` (README, `copy.md` string IDs, `sessions.md`, `flows/`, `screens/session-view.md`); questions Q-055 to Q-064.
- Design records: `../../design/` (changelog, open-questions DQ-006 to DQ-009, review/po-requests.md CR-V2-01 to CR-V2-05).

## What this review decided
- Where a session lives: a full page `/sessions/:id` (assumed, DQ-006). The drawer keeps task details and one button into the session.
- Pending permission, question and plan cards dock above the composer (assumed, DQ-007); queued messages sit above the box.
- Chat and terminal are one session behind a Chat | Terminal switch in the header; the terminal leaves with Ctrl Shift M (assumed, DQ-008) and follows the app theme (assumed, DQ-009).
- Project sessions: third project tab "Claude sessions" (Q-055 = C, assumed). Free-standing conversations: sidebar item "General conversations" (Q-056 = A, assumed). Sessions without a task show on Home and raise toasts (Q-057 = A, assumed).
- Counts: 14 new components, 4 changed, 4 new icons, 22 new tokens (21 colours, 1 size), 16 artboards.
- 5 change requests to the product owner (CR-V2-01 to CR-V2-05), none delivered (SendMessage refused); text in `design/review/po-requests.md`.

## Open risks for the tech lead
1. **Whole-window helper states are static pages.** The helper is the server, so "couldn't start", "keeps stopping" and "can't reach" cannot be React routes served by it. Electron must serve them from its own files with `tokens.css` and `bundle.css` inlined; Try again and Copy log path need a path to main (preload exposes only `version` and `pickFolder`).
2. **xterm accessibility.** `screenReaderMode` is off; the Chat view of the same session is the accessible equivalent. Confirm that is acceptable for the use (one sighted user today).
3. **Claude Code's own colours in a light terminal.** Tokens and `minimumContrastRatio: 4.5` cover it; the terminal spike must look at Claude Code's theme setting (DQ-009).
4. **Fonts in xterm.** Load Geist Mono before `term.open()` (see design-spec); self-host the three families in the packaged app (no Google Fonts at runtime).
5. **Menu focus changes** (opens onto the checked or first item, closes on blur) apply to the v1 Move menu too; the v1 e2e specs that open it should be re-run.
6. **Not verified:** no browser, no axe, no screen reader was run on the new components. They were server-rendered under Node, contrast-checked by calculation and read against the standards. T16 and T17 acceptance should include an axe pass per state.
