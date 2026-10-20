# TaskCard (molecule)
Status: reviewed (Q-003, Q-004 decided 2026-10-17).

## Purpose
One task on a board: what it is, where it stands, whether Claude is on it, and the single next thing Juan can do.

## Where it appears
Project boards (five lanes), General tasks (three lanes), archived boards (read-only). Not on Home or Due dates (they use AttentionPanel and DueRow).

## Content and data
| Element | Source | Format and limits |
| --- | --- | --- |
| Status rail | task `status` | colour of the status; the lane header carries the word |
| Title | task `title` | `body-strong`; wraps to 3 lines, then ellipsis; full title in the drawer and in the accessible name |
| Grip | n/a | shown unless read-only; the keyboard drag handle and the Move menu button (Q-049); tooltip "Drag to move, or click for options" |
| Live line | session activity (R-CL-22) | LiveDot + text: In progress "Claude is working · 6 min" or the current activity ("Editing calc.py · 2 min"); Waiting "Asked 4 min ago"; desktop launch pending "Opened in Claude desktop · confirm the folder and press send" (R-CL-4); after 2 minutes without a session "Not started yet? Press send in Claude desktop, or try again." (Q-024; no timeout); general tasks only "Claude is replying…" (Q-022). Durations: "now", "N min", "N h", then "Oct 16" |
| Question | Claude's question (Waiting only) | `small`, first 3 lines then ellipsis (R-CL-24 shortened on the card, whole in the drawer); `[NEEDS INPUT]` marker stripped (R-CL-23) |
| Claude tag | task has a session or general conversation | "Claude" |
| Project | project name and colour | shown only where the board mixes projects; never on a project's own board (the mockups omit it there) |
| Due | task `due` | clock icon + short date "Oct 24"; "Today", "Tomorrow"; **overdue in `danger` with "2 d late"** (R-TASK-6; the component has no overdue state yet: design gap) |
| Priority | task `priority` | bar glyph with accessible name "High priority"; levels None, Low, Medium, High, Q-012; nothing when None |
| Action | rules below | one `sm` Button |

## The one next action (settled: exactly one, never more)
| Task | Button |
| --- | --- |
| Project task, no conversation, not Done | **Start in Claude** (play icon) |
| Any task with a conversation, Claude not waiting | **Open conversation** (chat icon) |
| Claude is waiting | **Respond** (primary, chat icon) |
| Done, no conversation | none (decided, Q-023) |
| General task, no conversation | none (decided, Q-023) |
| Read-only (archived) | none |
| Desktop launch pending, under 2 minutes | none (the live line says what to do in Claude desktop) |
| Desktop launch pending, 2 minutes or more | **Try again** (opens the deep link again; the launch never times out, decided Q-024) |
| Desktop launch cancelled by moving the card out of In progress | **Start in Claude** again (decided, Q-043) |

Open conversation: desktop session → desktop app at that conversation (R-CL-30); background session or general task → the drawer, scrolled to the conversation. Respond (decided, Q-003): desktop → desktop app; background → drawer reply box focused).

## Behavior
- Click anywhere except the button (and without moving 5 px): opens the task drawer.
- Enter on the focused card: opens the drawer. Tab order inside a card: card → grip → action button. The grip is the keyboard drag handle (Space picks up) and opens the Move menu on click, tap or Enter (decided, Q-049; flows/move-task.md). The grip is a move control, not a next action: the card still shows exactly one action button.
- Drag: mouse press-and-move 5 px, touch hold 200 ms; while dragging the card lifts (`shadow-raised`) and a placeholder holds the slot.
- Hover: lifts to `shadow-raised`; cursor grab on the card body.
- Updates live from polling without losing focus or an in-progress drag.

## States
| State | What changes |
| --- | --- |
| Default | as above |
| Hover | raised shadow |
| Focus | 2px focus outline around the card; the button has its own ring |
| Active / dragging | lifted with `shadow-raised`; a placeholder holds its slot in the lane |
| Disabled | n/a (cards are never disabled; read-only covers archived) |
| Loading | n/a for the card; Start in Claude shows the Button loading state while the deep link opens |
| Empty | n/a (an empty lane shows EmptyState or "Nothing here") |
| Error | Start failed: the live line reads "Couldn't start: ‹short reason›" in `danger` until the next attempt |
| Read-only | no grip, no action, no shadow; click opens the drawer read-only (Q-014) |
| Live: working | progress LiveDot + activity |
| Live: waiting | waiting LiveDot, question, Respond |
| Overflow | title 3 lines, question 3 lines, meta wraps |
| Light and dark | tokens |

## Rules
- No owner field and no Me/Claude marker (settled).
- Statuses and lanes per R-TASK-2. Manual move of a linked task (decided, Q-004): it sticks until Claude shows new activity in that session; then live status takes over.
- A task that changes lane on its own goes to the top of its new lane (SPEC).

## Accessibility
- The card is an `article` containing a focusable element named "‹title›, ‹status›, ‹due›, ‹priority›" that opens the drawer; the action button is separate and named by its label plus the title ("Respond to Wire Google Calendar…") for screen readers.
- Live line updates are not announced on every poll; a change into Waiting is announced once by the global notification (R-CL-25).
- Grip: named "Move ‹title›", `aria-haspopup="menu"`; the Move menu is a `menu` with `menuitem`s, arrow keys move between items, disabled items are `aria-disabled`. The grip's hit area is at least 24px (WCAG 2.5.8) and grows to 44px on touch.
- Targets: the `sm` button is 32px tall inside a card with spacing from other targets (WCAG 2.5.8); the card itself is well over 44px.
- Reduced motion: no lift animation, no pulse.

## Acceptance criteria
1. Given a Pending project task with no conversation, then the card shows exactly one button, Start in Claude.
2. Given a task where Claude is waiting, then the card shows the waiting dot, "Asked N min ago", a shortened question and only Respond.
3. Given a task In review with a conversation, then the card shows only Open conversation.
4. Given a task due yesterday, then its due date is red and reads "1 d late".
5. Given an archived project, then its cards show no grip and no button, and cannot be dragged (negative).
6. Given Juan clicks the card's title area without moving, then the drawer opens; given he clicks the button, then the drawer does not open (the action runs instead).
7. Given a card is focused with the keyboard, then pressing Enter opens the drawer; on the grip, Space picks the card up and Enter opens the Move menu.
8. Given the question contains `[NEEDS INPUT]`, then the marker never shows (negative).
9. Given Juan clicks the grip without moving, then the Move menu opens and the drawer does not (negative; Q-049).

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: Q-003, Q-004, Q-012, Q-014, Q-022, Q-023, Q-024, Q-036, Q-038, Q-043, Q-048, Q-049.
