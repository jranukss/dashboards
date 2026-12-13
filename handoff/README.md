> **2026-12-13: look superseded.** Juan moved the whole app to Orca's look (Q-077 C, Q-090 A). Colours, type, radii, icons, CC component names and artboard links in this file are replaced by [orca-look/README.md](orca-look/README.md). States, keyboard, copy and responsive rules here still apply.

# Command Center: design handoff for the tech lead

Command Center is a local web dashboard that one person, Juan, uses every day. It shows his projects (each one a folder), the tasks Claude runs for him in those folders, today's meetings from Google Calendar, and his weekly client notes. The interface stays quiet so that the few things that need him stand out: a question from Claude, a meeting about to start, something overdue. It runs on 127.0.0.1 and reads Claude's own files to follow each session's status.

## Reading order
1. `design-spec.md`: tokens, layers, layout and breakpoints, motion, focus and keyboard, icons, copy rules.
2. `components.md`: every component, its props, states and accessibility contract.
3. `screens/*.md`: one per screen, in this order: home, project-board, task-drawer, project-context, archived-project, general-tasks, due-dates, weekly-sync-notes, settings, dialogs-and-toasts.
4. `traceability.md`: requirement to screen, artboard and component.
5. `open-items.md`: what is not settled, who owns it, and whether it blocks the build.

## Sources
- Design system (namespace `CC`), version `1792968625-1a4f`: https://claude.ai/artifact/3TquFiAHpDG2xh7CQkQwSc. A working copy is in `../design/system/project/`.
- Canvas, version `1792467819-c984`: https://claude.ai/artifact/5XcwYBaVTSLELPgYRufTsV. Page "Redesign" has the screens, "UI parts" the component sheets, "Current prototype" is reference only. A working copy is in `../design/canvas/project/`.
- Requirements: `../product/` (README first). `product/decisions.md` overrules `../SPEC.md` and `../REQUIREMENTS.md` where they differ; the stale lines are listed in `open-items.md`.
- Design working files: `../design/` (review checklist, change requests, open questions, changelog).

## What changed in this review (2026-10-19)
- 88 findings (23 major, 45 minor, 19 cosmetic, 1 non-issue).
  - 84 fixed, including the five Juan answered on 2026-10-19 (Q-046 to Q-049, DQ-005).
  - 4 won't fix, with reasons.
  - The full table is in the designer's report to the main thread. The subagent harness did not allow a findings file to be written; `../design/review/README.md` has the counts.
- 15 change requests to the product owner: 10 accepted, 4 turned into questions that Juan has now answered, 1 heads-up. Every requirement change has landed in `product/`.
- Design system:
  - Six new components: ClaudeWorkingPanel, DateInput, Skeleton, SwatchGroup, Combobox, Menu (44 in total).
  - Three new icons: settings, stop, alert.
  - Event handlers on every interactive component.
  - The states that were missing (loading, error, overdue, read-only, launch pending).
  - Accessibility fixes: names, roles, focus, 44px targets, contrast.
- Canvas:
  - Every redesign screen brought in line with the decisions.
  - Seven new artboards: Settings, Task drawer states, More dialogs and command bar states, Page states, Home at 360px, Project board at 360px, Project · Archived · Context.

## Open risks
- **Two late product rules (Q-050, Q-051, option A), confirmed by Juan on 2026-10-19:** a question toast waits behind any toast with an action, and live dots already in their state show steady when a page opens. Both are behaviour flags (the toast queue order and LiveDot `pulse`), so a different answer changes logic, not layout.
- **Undocumented deep links:** `claude://claude.ai/epitaxy/…`, `claude://resume?session=…` and `claude://code/new` (R-CL-43). The Respond and Open in Claude designs assume they open the right conversation. The fallback text is designed ("Opened in a terminal because Claude desktop didn't respond").
- **Hooks write into Claude Code's settings file** (Q-042). R-DATA-2 and R-RUN-2 need the written exceptions in REQUIREMENTS.md before the build (open-items.md).
- **Drag and drop is a hard requirement.** The DS TaskCard and Board only render; the drag layer (prototype: dnd-kit with a keyboard sensor) supplies `dragging`, `dropTarget` and the announcements. The design assumes that layer stays.
- **One unconfirmed technical fact:** CSS `:has()` draws the focus ring around a whole TaskCard. It works in current Chromium and Firefox. If the target browser lacks it, put the ring on the title button instead.
