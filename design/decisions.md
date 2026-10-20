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
