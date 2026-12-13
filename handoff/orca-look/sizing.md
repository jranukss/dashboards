# Sizing note for the tech lead

Facts and relative size only; the plan, order and estimates are yours. Counts are from the repository on 2026-12-13 (v2-main worktree) and Orca at 521097c8.

## What the restyle touches (outside the chat, which chat parity already restyles)
| Area | Today | Work | Relative |
| --- | --- | --- | --- |
| Tokens and CSS | `src/ds/styles/cc.css` 825 lines, `tokens.css` 200 | Bring in the `@theme`, `:root` and `.dark` blocks of Orca's `main.css` (lines 1 to about 1,100 of its 6,167; the rest is Orca screens we do not have, and the chat parts arrive with chat parity), plus our 2 deltas and the reduced-motion rule | S |
| UI kit | `src/ds/` 78 component files, 7.3k lines, 78 unit tests | Copy the `components/ui/*` files the app uses (about 25 of Orca's 64: button, input, textarea, select, dropdown-menu, dialog + parts, sheet, tabs, toggle-group, switch, checkbox, radio-group, label, badge, card, command, popover, tooltip, sonner, progress, scroll-area, separator, collapsible, ShortcutKeyCombo, LoadingSpinner, notice-close-button) with the ADR-019 header, and apply the 6 deltas of `design-spec.md` §2 and `accessibility.md` (ring, control border, hit areas, coarse sizes, drawer width) with one test per delta | M |
| Shell and sidebar | `AppShell`, `Sidebar`, `PageHeader`, TR-047 | Orca frame, full-height sidebar with pinned footer, Sheet for narrow; absorbs T20.15 | M |
| Board (drag kept) | `src/features/board/DragBoard.tsx`, `ds` Board, BoardColumn, TaskCard | New lane and card surface on the dnd-kit layer; every drag, keyboard and announcement test must pass unchanged | M, highest regression risk |
| Home | 4 panels, stat tiles | Re-skin | S |
| Drawer, dialogs, toasts, command bar | `Drawer`, `Dialog`, `Toast` with queue logic | Sheet and Dialog swap; Toast queue wraps sonner (question toast steps aside, merge, no timer with action, Ctrl+Z) | M |
| Project context, archived, general, due dates, weekly sync | 5 pages | Re-skin; DateInput stays native | S each |
| Settings | `src/features/settings/` | New section layout (DQ-022), Chat, Voice, Appearance panes, Accounts rows (E21) | L (Voice is the big one, see below) |
| Helper static pages | T20.05, T20.16 | Inline Orca variables | S |
| Features layer | 49 tsx, 9.3k lines; pages 13 tsx, 1.7k | Class and component swaps; no logic change expected | M in total |
| e2e | 79 specs, 60 name `cc-` selectors | Rewrite selectors to role/name | M |

Rough shape: the kit and tokens are the gate (everything imports them); after that the screens are independent of one another except Settings (needs the Voice and Chat panes from chat parity) and the shell. The board is the only place a regression could hurt Juan's daily use.

## Dependencies the design relies on (not confirmed in code)
1. Orca's `ui/*` files are mostly standalone (64 files; only `sonner.tsx` reads Orca's store). They import `useTranslate` (9 files), `overlay-interaction/overlay-focus-ownership` (7), `text-input/ime/*` (3), `wheel-scroll-delta`, `shared-resize-observer`. With Q-076 A these come along; if not, shim `useTranslate` to the English fallback (stack.md already says so).
2. Radix `Dialog` in Orca has no separate `AlertDialog`; destructive confirms use `role="alertdialog"` on `Dialog`. Check that the copied `dialog.tsx` supports passing the role and `aria-describedby`.
3. Tailwind 4's `pointer-coarse:` variant is built in; Electron on a touch laptop reports `pointer: coarse` only when the touch device is the primary pointer. If Juan uses the app only with a mouse, the 44 px rules are inert, which is the intended policy.
4. Orca binds Ctrl/Cmd +, -, 0 to chat text size inside a chat and to UI zoom elsewhere (`app-shell/chrome/zoom-dispatch`); Electron's default zoom accelerators must be removed.
5. Settings deep link to a row (`targetSectionId`, highlight, focus) comes with Orca's `settings-target-focus.ts`; confirm it works without Orca's store (Q-076 A brings the store).
6. `:has()` for the card focus ring (v1 risk) is still used.

## Risks
- **Board regression** (F-147): Orca's board code looks like ours but has no keyboard or touch path. Copy its look, never its drag.
- **Voice (CP-46)** is the largest single piece of Settings (model download, native `transcribe-cpp`, OpenAI key store, microphone test) and sits in the release gate (Q-087 A). It does not block the restyle; the Voice pane can land last.
- **Colour signal shrinks**: Orca has no brand accent. Primary buttons are near-black, selected rows are grey. Juan chose this (Q-077 C); attention now rests on the orange Waiting-for-you hue and on icons plus words.
- **13 px chat default** (Orca) against our 14 px body: set in the Chat UI settings, default left as Orca's.
- **Two sources of truth during the transition** (CC `src/ds/` and `ui/*`): do not mix them on one screen; migrate screen by screen and delete `src/ds/` components as the last screen using each leaves.
- **Licence**: every copied `ui/*` file needs the header; lucide (ISC), Radix (MIT), sonner (MIT), cva (Apache-2.0), tailwind-merge (MIT), tw-animate-css (MIT) go in `THIRD_PARTY_NOTICES.md` (verify each).
