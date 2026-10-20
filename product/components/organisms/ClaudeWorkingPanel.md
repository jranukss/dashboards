# ClaudeWorkingPanel (organism, new)
Status: reviewed. Added by Q-021 (2026-10-17): the redesign's Home panel "Claude is working on" was custom markup; Juan decided to keep it and make it a design-system component. The name is a proposal following the design system's rule "name components by what people see"; the design system owner may rename it.

## Purpose
Answer "what is Claude doing right now?" from Home: one row per task with a live Claude session, each opening its task.

## Where it appears
Home's side column, under AgendaPanel.

## Content and data
- Heading: LiveDot (progress) when anything is running, "Claude is working on", and on the right "N session(s)" in caption.
- One row per task In progress with a live session in an active project (desktop or background, R-CL-20/22), most recently started first. General tasks appear only while Claude is writing a reply (Q-022), as "General task · replying".
- Row: task title (`body-strong`, 2 lines then ellipsis); caption "‹project› · running N min" (durations "now", "N min", "N h"). The current activity ("Editing calc.py") may replace "running" when known.
- Desktop launches not yet sent (R-CL-4) are not listed (nothing is running yet).
- Empty: "Claude isn't working on anything right now."
- Limit: the first 5 rows, then "Show N more".

## Behavior
- A row is a link: click or Enter opens the task drawer.
- Rows appear and disappear with polling (3 s) or hooks; a row leaves when the task leaves In progress.

## States
Empty; one or more rows; many (Show N more); loading (skeleton); live (a row's LiveDot pulses 3 times when it starts, then stays steady; no pulse under reduced motion; Q-048); overflow (title ellipsis); light and dark. Hover/focus on rows. Disabled, error, read-only: n/a (archived projects never appear, Q-039).

## Rules
Takes data as props and never fetches (design system rule). Counts agree with the In progress tile only for tasks with a live session; manually moved tasks without a session count in the tile but are not listed here.

## Accessibility
`section` named "Claude is working on"; rows are a list of links named "‹title›, ‹project›, running 6 minutes"; row changes are not announced (they would be noisy); 44px rows.

## Acceptance criteria
1. Given two tasks with live sessions, then both rows show with their project and running time, newest first.
2. Given a task moves to In review, then its row disappears within one poll.
3. Given an archived project with a desktop conversation still running, then it does not appear here (negative; Q-039).
4. Given nothing is running, then the empty sentence shows and no dot shows.

## Priority
Must.

## Questions (decided)
Q-021, Q-022, Q-039.
