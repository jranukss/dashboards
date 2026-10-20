# Sidebar (organism)
Status: reviewed (Q-005, Q-007 decided 2026-10-17).

## Purpose
The app's navigation on every screen: pages, notebooks, active projects with open-task counts, archived projects and connection status.

## Where it appears
Every screen, inside AppShell. Narrow windows: behind a menu button (Q-018).

## Content and data (top to bottom)
1. Brand: "CC" mark and "Command Center", as text (not a link, as built in the design system; Home is the first row).
2. Pages: **Home**; **Due dates** with its count (decided, Q-010: open tasks due today or overdue; hidden at zero; red when any is overdue); **General tasks** with its open count.
3. "Notebooks" overline, then **Weekly sync notes** with "due Tue" ("due today" on Tuesday).
4. "Projects" overline, then each active project: ColorDot, name, open-task count (non-Done tasks; Done is never counted here). Alphabetical, ignoring case (decided, Q-027). Then **New project** (muted, plus icon) → New project dialog.
5. **Archived projects** (muted disclosure with count) only when at least one exists; collapsed by default; opens to faded rows without counts. It opens automatically when the current page is an archived project.
6. Spacer; then, at the bottom (decided, Q-007): a **Settings** item (NavItem, settings page; active when on Settings) and the connection status lines (caption): "Claude CLI connected · saving to data/" (or "Claude CLI not found" with the off dot), "Google Calendar via connector" (or "Google Calendar unavailable · last updated 09:40"). Each status line is also a link to Settings → Machine (screens/settings.md).

Sources: the store (projects, tasks), the notebook (due weekday), the machine report (R-OS-5), the calendar cache (R-MEET-1).

## Behavior
- Click or Enter on a row navigates; the active row is highlighted (`accent-soft`).
- Counts update live as tasks move (no reload).
- A newly imported project appears in place without moving focus.
- Many projects: the sidebar scrolls as one column when it is taller than the window (the design system defines no sticky regions), and the active project is scrolled into view on load.

## States
Default; hover; focus; active row; archived group open/closed; many projects (scroll); no projects (only New project under Projects); Claude CLI missing (status line off); calendar unavailable; narrow (Q-018); light and dark. Disabled, loading (counts render as soon as data loads; rows without counts until then), error (status lines), read-only, live: n/a.

## Rules
- No page-specific actions here (design system).
- Archived projects never appear in Projects and are never counted (settled).
- The count on a project equals that project's Board tab count and the open part of its ProjectCard.

## Accessibility
`nav` named "Main"; group labels are headings or `aria-labelledby` groups; the disclosure has `aria-expanded`; active row `aria-current="page"`; counts read with their meaning ("5 open tasks", "2 due today or overdue"); rows 44px; focus visible on the dark or light sidebar background.

## Acceptance criteria
1. Given Playground has 5 open tasks, then its sidebar count, Board tab count and project card summary all agree.
2. Given a project is archived, then it disappears from Projects and appears under Archived projects with a faded dot and no count.
3. Given no archived projects, then the Archived projects row is not shown (negative).
4. Given a task becomes overdue at midnight, then the Due dates count updates without a reload.
5. Given the Claude CLI is not found, then the status line says so with the off dot.
6. Given 40 projects, then every project is reachable by scrolling and the active one is visible on load.
7. Given any page, when Juan activates Settings or a connection status line, then Settings opens (status lines land on its Machine section) and the Settings item shows as active.

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: Q-010, Q-018, Q-027, Q-035, Q-005, Q-007.
