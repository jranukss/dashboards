# Drawer (organism)
Status: reviewed. Content of the task drawer: screens/task-drawer.md.

## Purpose
A side panel over the page for one task: header, scrolling body, footer.

## Where it appears
The task drawer, opened from any board, Due dates, Home and toasts. One drawer at a time.

## Content and data
Eyebrow (StatusBadge, Claude tag, project), title, Close; body sections; footer actions. Width about 560px on desktop; full width minus 16px gutters on narrow windows.

## Behavior
- Slides in from the right over a scrim (no slide under reduced motion); the page behind is inert.
- Escape, Close or a scrim click close it. A reply or details text being typed is kept as a draft for that task until the page reloads, so closing never loses it.
- Focus moves to the title on open and returns to the opener on close.
- Opening another task (from a toast) replaces the drawer's content; it never stacks.
- The URL reflects the open task (Back closes it).
- Body scrolls; header and footer stay fixed.

## States
Open; loading (task data not yet loaded: skeleton body); task deleted elsewhere (closes with an info toast); read-only (archived); live (sections update in place without moving focus); overflow (body scrolls); light and dark. Hover/focus on controls. Disabled: n/a.

## Rules
Not for moving between pages (design system).

## Accessibility
`role="dialog"`, `aria-modal="true"`, labelled by the task title; focus trapped; Close is 44px; footer buttons reachable without scrolling the body.

## Acceptance criteria
1. Given the drawer is open, when Juan presses Escape, then it closes and focus returns to the card that opened it.
2. Given Juan typed a reply and closes the drawer, then reopening the same task shows the draft (negative: the draft is not lost on close).
3. Given a toast's Open while a drawer is open, then the drawer shows the new task and only one drawer exists.
4. Given a long conversation, then the footer stays visible.

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: Q-014.
