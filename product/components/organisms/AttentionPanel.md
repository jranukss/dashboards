# AttentionPanel (organism)
Status: reviewed (Q-003 decided 2026-10-17).

## Purpose
"Waiting for you" on Home: every Claude session that stopped to ask Juan something, so he can answer from one place.

## Where it appears
Top of Home's main column.

## Content and data
- Heading "Waiting for you" with a waiting dot when there are items (3 pulses when a question arrives, then steady, Q-048; no dot otherwise) and "N question(s)" / "Nothing needs you" on the right.
- One item per task in Waiting for you in an active project. General tasks never appear: they have no Waiting for you status (settled three-lane board). Order: oldest question first.
- Item: task title (2 lines then ellipsis), project dot and name, the question (first 4 lines then "Show all" expands in place; the whole question is always available, R-CL-24), time asked ("Asked 4 min ago"), and the action(s).
- Permission-prompt waits (R-CL-22) read "Approve the step in Claude".
- Empty: "When a Claude session stops to ask you something, it shows up here and you get a notification."
- Limit: all items show; above 5 the panel shows the first 5 and "Show N more".

## Behavior
- Actions (decided, Q-003): one button, **Respond** (Q-036): desktop session → opens the Claude desktop app at that conversation, and Command Center starts no process; background run → opens the drawer with the reply box focused. The mockup's second button "Open in Claude" is not built.
- Clicking the title opens the task drawer.
- The item disappears within one poll after Claude continues.

## States
Empty; one item; many items (Show N more); long question (Show all); permission prompt; loading (skeleton); live (the dot pulses 3 times when a question arrives, then stays steady, Q-048); reduced motion; light and dark. Hover/focus on buttons and title. Disabled, error, read-only: n/a (archived projects are excluded).

## Rules
Only questions from Claude belong here (design system). Archived projects excluded (settled). Count equals the Home header count and the Waiting tile.

## Accessibility
`section` named "Waiting for you"; each item is a list item with the title as its heading; Respond named "Respond to ‹title›"; new items are not announced by the panel (the notification does that once).

## Acceptance criteria
1. Given two waiting tasks, then the panel lists both, oldest first, and its count matches the Waiting tile.
2. Given no waiting tasks, then the empty sentence shows and no waiting dot shows (negative).
3. Given a desktop session item, when Juan presses Respond, then the desktop app opens at that conversation and no process starts.
4. Given a question of 2,000 characters, then the item shows 4 lines and Show all reveals the rest.
5. Given a waiting task in an archived project, then it does not appear.

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: Q-032, Q-036, Q-003.
