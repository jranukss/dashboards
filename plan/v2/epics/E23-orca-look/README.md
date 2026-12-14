# E23 · Orca's look across the app

Status: todo · created 2026-12-13 (tech lead) from Juan's chat-parity decisions (Q-076 to Q-093, `product/decisions.md`), `product/chat-parity/`, and the designer's `handoff/orca-look/` with Juan's DQ-022 = A, DQ-023 = A, DQ-024 = B. The v2 release waits for this epic (Q-087 A).

## Goal and what Juan can verify when it is done
Every screen looks like Orca (tokens, kit, icons, type, Orca's own title bar, Settings in Orca's layout) while layouts, routes, keys and behaviour stay ours; drag on the board is unchanged.

## Design
ADR-023 (Orca's chat stack: vendored tree, store, bridge, adapter, journal), ADR-024 (Orca's look), ADR-025 (Git checkpoints), ADR-019 and ADR-022 as amended; architecture §12. Orca is reading material at 521097c8 (upstream 58442480 touched none of the chat, accounts or rate-limit code); each ticket re-checks its files before it starts.

## Order
- T23.01 and T23.02 (e2e selectors by role and name) can start now: they depend on nothing and make every later restyle ticket test-neutral.
- After T22.04: T23.03 tokens → T23.04 atoms → T23.05 menus, dialogs, toasts → T23.06 shell (absorbs T20.15) → T23.07 title bar → T23.08 heights. T23.13 (Settings layout) needs only T23.05.
- Then the screens in parallel (T23.09 Home, T23.10 board, T23.11 drawer, T23.12 project pages, T23.16 other pages, T23.18 helper pages); T23.17 session chrome after T22.17; T23.14 and T23.15 Settings panes after T23.13. E21's UI tickets follow the screen they add to (ADR-024 decision 5). T23.19 sweeps last.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T23.01](T23.01-e2e-selectors-by-role-part-1.md) | e2e specs find elements by role and name, not `cc-` classes (board, drawer, Home, dialogs, command bar) | none | agent | M | yes (T23.02; any ticket that does not edit these specs) |
| [T23.02](T23.02-e2e-selectors-by-role-part-2.md) | e2e specs find elements by role and name (Settings, project pages, Weekly sync, General, helper, DS gallery specs) | none | agent | M | yes (T23.01) |
| [T23.03](T23.03-app-tokens-type-motion.md) | The app's tokens, type and motion become Orca's, with our two deltas | T22.04 | agent | M | no |
| [T23.04](T23.04-atoms-on-orca-kit.md) | Atoms on Orca's kit and lucide (Button, IconButton, inputs, Select, Choice, Swatch, Badge, Kbd, Skeleton) | T23.03 | agent | M | no |
| [T23.05](T23.05-menus-dialogs-toasts.md) | Menus (incl. the Move menu), Combobox, Tabs, Segmented, Dialog and the toast queue on Orca's kit and sonner | T23.04 | agent | M | no |
| [T23.06](T23.06-shell-sidebar-command-bar.md) | The app frame, the full-height sidebar with its pinned footer (absorbs T20.15), the narrow Sheet and the command bar | T23.05 | agent | M | no |
| [T23.07](T23.07-orca-title-bar.md) | Orca's own title bar: 36 px bar, window options per platform, overlay colours and height kept in step | T23.06 | agent | M | no |
| [T23.08](T23.08-title-bar-heights.md) | The 36 px bar in every height: shell, sheets, dialogs, docked chat cards re-measured | T23.07 | agent | S | no |
| [T23.09](T23.09-home.md) | Home in Orca's look | T23.06 | agent | M | yes (T23.10 to T23.12, T23.16 to T23.18 after T23.06) |
| [T23.10](T23.10-board-cards-drag.md) | The board, lanes and cards in Orca's look, on our dnd-kit drag (highest regression risk) | T23.06 | agent | M | yes (T23.09, T23.11, T23.12, T23.16 to T23.18) |
| [T23.11](T23.11-drawer-and-task-dialogs.md) | The task drawer (Sheet) and task dialogs in Orca's look | T23.06 | agent | M | yes (T23.09, T23.10, T23.12, T23.16 to T23.18) |
| [T23.12](T23.12-project-pages.md) | Project header, tabs, Context, archived project and the Claude sessions tab in Orca's look | T23.06 | agent | M | yes (T23.09 to T23.11, T23.16 to T23.18) |
| [T23.13](T23.13-settings-layout.md) | Settings in Orca's layout: section list and one pane, search, deep links (DQ-022 A) | T23.05 | agent | M | no |
| [T23.14](T23.14-appearance-and-chat-ui.md) | Settings → Appearance: theme, zoom, reduce visual effects, and the Chat UI group | T23.13, T22.05 | agent | M | yes (T23.16 to T23.18); not with T24.11, T25.20, T26.14 (Settings) |
| [T23.15](T23.15-settings-machine-claude-look.md) | Settings → Machine and Claude rows in Orca's row look | T23.13 | agent | S | yes (T23.16 to T23.18); not with T23.14, T24.11, T25.20, T26.14 |
| [T23.16](T23.16-other-pages.md) | Weekly sync, Due dates, General tasks and Conversations in Orca's look | T23.06 | agent | M | yes (T23.09 to T23.12, T23.17, T23.18) |
| [T23.17](T23.17-session-chrome-and-terminal.md) | Session header, new-session page, session lists and the terminal pane frame in Orca's look | T23.06, T22.17 | agent | M | yes (T23.09 to T23.12, T23.16, T23.18) |
| [T23.18](T23.18-helper-static-pages.md) | Startup and helper pages: Orca's variables inlined and the title-bar drag strip | T23.03, T23.07 | agent | S | yes (any E23 ticket after T23.07) |
| [T23.19](T23.19-look-sweep.md) | Sweep: delete unused `src/ds`, settle the gallery, contrast audit at 360 and 320 px | T23.07, T23.08, T23.09, T23.10, T23.11, T23.12, T23.14, T23.15, T23.16, T23.17, T23.18 | agent | S | no |

## Batches (2026-12-13)
Juan approved the simplified pipeline: one engineer run per batch, one commit per sub-ticket, every acceptance criterion kept; QA only for batches with UI or board drag. Scope unchanged. Full table: `../../batches.md`.

| Batch | Sub-tickets | Depends on | Pipeline |
| --- | --- | --- | --- |
| B23.01 | T23.01, T23.02 | none | review → QA → merge |
| B23.02 | T23.03, T23.04 | B22.03 | review → QA → merge (touches board drag) |
| B23.03 | T23.05 | B23.02 | review → QA → merge (touches board drag) |
| B23.04 | T23.06, T23.07, T23.08 | B23.03 | review → QA → merge (touches board drag) |
| B23.05 | T23.09, T23.16 | B23.04 | review → QA → merge |
| B23.06 | T23.10 | B23.04 | review → QA → merge (touches board drag) |
| B23.07 | T23.11, T23.12 | B23.04 | review → QA → merge |
| B23.08 | T23.13, T23.14, T23.15 | B22.04, B23.03 | review → QA → merge |
| B23.09 | T23.17, T23.18 | B22.10, B23.02, B23.04 | review → QA → merge |
| B23.10 | T23.19 | B23.04, B23.05, B23.06, B23.07, B23.08, B23.09 | review → QA → merge |
