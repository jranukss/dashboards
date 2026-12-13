# Design decisions

Juan's answers to the design questions in `open-questions.md`, dated. Settled: never reopen.

## 2026-10-19
| Question | Answer | What it settles | Applied in |
| --- | --- | --- | --- |
| DQ-001 / Q-049 | D | Clicking the grip, or pressing Enter on it, opens the Move menu: Move to top, Move up, Move down, Move to bottom, Move to ‹status›. Space still starts a keyboard drag. There is no Position control in the drawer. | DS: TaskCard grip menu, Board `onMove`. Canvas: Board, General, UI parts › Molecules. |
| DQ-002 / Q-046 | A | The "Claude needs an answer" toast steps aside for a short toast and comes back. Several questions merge into "Claude needs answers in N tasks", whose Respond opens Home's Waiting for you. | Toast README (region rules), canvas Dialogs and toasts |
| DQ-003 / Q-047 | A | A toast with an action has no timer: it stays until closed, used or replaced. Ctrl+Z runs Undo while an Undo toast shows. Toasts without an action close after 5 s. | Toast `shortcut` prop, README, canvas |
| DQ-004 / Q-048 | A | Three pulses, then a steady dot with a static ring. The product owner found that 3 × 1.8 s breaks WCAG 2.2.2's 5 s limit, so the pulse is now 1.6 s (4.8 s in all). | bundle.css `.cc-live--pulse`, LiveDot README, DS README |
| DQ-005 | A | The drawer title is a heading with an "Edit title" pen. | Drawer `titleAction`; canvas Task drawer |

Confirmed by Juan on 2026-10-19 (product owner's Q-050 and Q-051, option A):
- Q-050 A: a question toast waits behind any toast that has an action. Applied in the Toast README and canvas caption.
- Q-051 A: a dot already in its state when a page opens is steady; only a change seen while the page is open pulses. Applied as LiveDot `pulse` (default off), passed through StatTile, AttentionPanel and ClaudeWorkingPanel `pulse` and TaskCard `livePulse`. ChatPanel's writing line always pulses.

## 2026-11-19 · TR-037 (Juan's answers relayed by the main thread)

| Question | Answer | What it settles | Applied in |
| --- | --- | --- | --- |
| DQ-012 (was DQ-008) | Ctrl+] and Ctrl+[ (Cmd on a Mac), like Orca | Next and previous area of the session page; the way out of the terminal. Replaces Ctrl Shift M. Ctrl+[ no longer reaches Claude Code as Escape. | DS TerminalPane (`leaveKey` default, accessible name), canvas Terminal states, handoff/v2 |
| TQ-019 = C | A tray icon like Orca's with an attention image | Images and menu designed | design/tray, canvas "App · Tray and quit", handoff/v2/screens/tray-and-quit.md |
| TQ-022 = B | Windows: closing the window quits; macOS: the app stays | No UI on Windows; macOS keeps the menu bar and Dock | same |
| Q-062 = A | No "Claude keeps working" notice | The neutral Banner is removed | canvas "App · Background helper", Banner README, handoff/v2 |
| Q-063 = B | Quit and stop Claude with a confirm | Confirm drawn in our Dialog; button in Settings → Machine | canvas, handoff/v2 |

## 2026-12-13 · Orca look (relayed by the main thread; product decisions Q-077 C, Q-090 A)
| Question | Answer | What it settles | Applied in |
| --- | --- | --- | --- |
| Q-077 C | The whole app takes Orca's look (shadcn new-york-v4, Tailwind 4, Radix, lucide, Orca's tokens and type, light and dark) | The CC design system stops being the source of the look | handoff/orca-look/ |
| Q-090 A | Our layouts and behaviour stay (board with drag, Home tiles and panels, Due dates, Weekly sync notes) | Look change only; drag must not regress | handoff/orca-look/screen-map.md, F-147 |
| Juan's rule | Copy Orca's ways, do not design from scratch | No new mockups; Orca's components are the reference | handoff/orca-look/supersession.md |

## 2026-12-13 · DQ-022 to DQ-024 (relayed by the main thread)
| Question | Answer | What it settles | Applied in |
| --- | --- | --- | --- |
| DQ-022 | A | Settings = Orca's layout: left section list, one pane at a time, sheet under 768 px | handoff/orca-look/settings.md §1, accounts.md |
| DQ-023 | A | Full access has no confirmation; the picker pill stays warning-coloured with a shield icon | settings.md §6 |
| DQ-024 | B | The app copies Orca's own title bar (hidden native frame, window-controls overlay on Windows, inset traffic lights on macOS) | handoff/orca-look/title-bar.md, design-spec.md §5 |
| TR-049 | Answered by the designer | Accounts design: Orca's account card, our project row, badges, usage chip | handoff/orca-look/accounts.md |
