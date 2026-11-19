# Findings

From the ux-designer review on 2026-10-19. Severity uses Nielsen's scale: 0 = not a problem, 1 = cosmetic, 2 = minor, 3 = major, 4 = catastrophic. "Breaks" names the decision (Q-###), requirement (R-*), WCAG 2.2 criterion or heuristic (H#) that the finding breaks.

Totals: 88 findings. By severity: 23 major, 45 minor, 19 cosmetic, 1 not a problem. By status: 84 fixed, 4 won't fix.

| ID | Where | Breaks | Sev | Fix | Status |
|---|---|---|---|---|---|
| F-001 | Home header | Q-001 | 3 | Run button removed | fixed |
| F-002 | Board header | Q-001 | 3 | Run removed; "Archive project" opens the confirmation | fixed |
| F-003 | Context header | Q-001 | 3 | Same as F-002, plus the CLAUDE.md tag | fixed |
| F-004 | Archived banner | Q-008 | 3 | No "paused"; session sentences added | fixed |
| F-005 | AttentionPanel | Q-003/Q-036 | 3 | One Respond button per item | fixed |
| F-006 | Drawer | Q-003/Q-029 | 3 | No Quick reply on desktop sessions | fixed |
| F-007 | Drawer | not drawn | 3 | Full layout plus 7 states | fixed |
| F-008 | Toasts | Q-036 | 2 | Respond, not Reply | fixed |
| F-009 | Toast | WCAG 4.1.3, 2.4.11 | 2 | Roles, Close button, one region, clear of the drawer | fixed |
| F-010 | Dates | voice | 1 | Sentence case | fixed |
| F-011 | Due dates | Q-009–011 | 2 | Five groups, new filter | fixed |
| F-012 | Sidebar | Q-007 | 3 | Settings item and gear icon | fixed |
| F-013 | Settings | not drawn | 3 | New artboard | fixed |
| F-014 | Claude is working on | Q-021 | 2 | New ClaudeWorkingPanel component | fixed |
| F-015 | TaskCard | R-TASK-6, WCAG 1.4.1 | 3 | Overdue state | fixed |
| F-016 | TaskCard | WCAG 2.1.1, 4.1.2 | 3 | Card semantics and accessible names | fixed |
| F-017 | Board | Q-005 | 2 | Callbacks, Show older, states | fixed |
| F-018 | Tabs | WCAG 4.1.2 | 2 | Nav of links | fixed |
| F-019 | NavItem | 44px rule | 2 | 44px rows | fixed |
| F-020 | Segmented | WCAG 2.1.1 | 2 | Arrow keys, 44px | fixed |
| F-021 | Swatch | WCAG 4.1.2 | 2 | Radio swatches, SwatchGroup | fixed |
| F-022 | Dialog | WCAG 4.1.2 | 2 | ARIA wiring, alertdialog | fixed |
| F-023 | Drawer | WCAG 4.1.2 | 2 | aria-modal, title as focus target | fixed |
| F-024 | Toast icons | H4 | 1 | Alert icon for warnings | fixed |
| F-025 | Banner | WCAG 4.1.3 | 2 | Alert role, Close for one-time notices | fixed |
| F-026–F-029 | README copy | Q-001/003/008/009/012/029 | 1–2 | Rewritten | fixed |
| F-030 | Reordering | WCAG 2.5.7 | 3 | Move menu on the grip | fixed (Q-049) |
| F-031 | DueRow | WCAG 4.1.2 | 2 | One name per row, "No date", late as word and icon | fixed |
| F-032 | StatTile | WCAG 1.3.1 | 2 | Screen-reader label | fixed |
| F-033 | Loading | H1 | 2 | Skeleton component | fixed |
| F-034 | ProjectCard | Q-028 | 2 | "No tasks yet" | fixed |
| F-035 | CommandTrigger | WCAG 4.1.2 | 2 | Name, shortcut, disabled reason | fixed |
| F-036 | Agenda | R-MEET-1, Q-026 | 2 | Stale/unavailable states, "Now" | fixed |
| F-037 | Chat | Q-029, R-CL-33 | 2 | Composer and message states | fixed |
| F-038 | Client notes | editing | 2 | Edit pen and inline editor | fixed |
| F-039 | EmptyState | heading level | 1 | headingLevel prop | fixed |
| F-040 | Field | WCAG 3.3.1 | 3 | Errors wired and announced | fixed |
| F-041 | Inputs | missing states | 2 | Invalid, disabled, read-only | fixed |
| F-042 | Project picker | 12-option rule | 2 | Combobox | fixed |
| F-043 | Due field | Q-034 | 2 | DateInput | fixed |
| F-044 | Add task checkbox | 44px | 1 | 44px row | fixed |
| F-045 | Sidebar | WCAG 4.1.2, 1.4.1 | 3 | Accessibility fixes | fixed |
| F-046 | AppShell | WCAG 2.4.1, 1.4.10 | 3 | Skip link, narrow layout | fixed |
| F-047–F-050 | Requirement conflicts | — | 2–3 | CR-001 to CR-004 | fixed |
| F-051 | Question toast blocks the queue | H3 | 3 | Steps aside, merges, waits behind toasts with an action | fixed (Q-046, Q-050) |
| F-052 | Undo timing | WCAG 2.2.1 | 3 | No timer, Ctrl+Z | fixed (Q-047) |
| F-053 | Endless pulse | WCAG 2.2.2 | 3 | Three pulses (4.8 s), then steady; steady on page open | fixed (Q-048, Q-051) |
| F-054–F-059 | Copy and requirement gaps | — | 1–2 | CR-009 to CR-012, CR-014, CR-015 | fixed |
| F-060–F-065 | Contrast and touch targets | WCAG 1.4.3, 1.4.11, 2.5.8 | 1–2 | Token and CSS fixes | fixed |
| F-066 | Command bar input | WCAG 2.4.7 | 2 | Visible focus | fixed |
| F-067 | More options dialog | Q-001/002 | 3 | Rebuilt | fixed |
| F-068 | Archive dialog | Q-008/015 | 3 | Copy rewritten | fixed |
| F-069 | New project folder | R-PROJ-4 | 3 | Browse button plus suggestions | fixed |
| F-070 | Dialogs | not drawn | 2 | Seven dialogs drawn | fixed |
| F-071 | Command bar | Q-019/020 | 2 | States drawn | fixed |
| F-072 | Context tab | R-OS-23, Q-040/041/045 | 3 | Copy path, Background runs, archived artboard | fixed |
| F-073 | General live line | Q-022 | 1 | "Claude is replying…" | fixed |
| F-074 | Due count | Q-010 | 2 | Hidden at zero | fixed |
| F-075 | Page states | H1 | 2 | New artboard | fixed |
| F-076 | Menu | ⋯ pattern | 2 | New component | fixed |
| F-077 | Danger button | Dialog rule | 2 | Filled in dialog footers | fixed |
| F-078 | Raw px values | tokens only | 1 | Listed for the port | won't fix |
| F-079 | Hand-built headers on canvas | no custom markup | 1 | Canvas tool limit; the build mounts components | won't fix |
| F-080 | "Projects" crumb | H4 | 1 | Kept per requirement | won't fix |
| F-081 | Waiting colour on lane | WCAG 1.4.11 | 0 | Passes in context | won't fix |
| F-082 | Titles at 360px | WCAG 1.4.10 | 2 | Smaller sizes | fixed |
| F-083 | Drawer title editing | H4, 4.1.2 | 2 | Heading plus Edit title pen | fixed (DQ-005) |
| F-084 | Skeleton shimmer | WCAG 2.2.2 | 1 | Three cycles | fixed |
| F-085 | Stop icon | H6 | 1 | Added | fixed |
| F-086 | "Show" label | WCAG 3.3.2 | 1 | Visible label | fixed |
| F-087 | Home narrow order | WCAG 1.3.2 | 2 | Page order matches the narrow order | fixed |
| F-088 | Prompt-cut note | R-OS-24 | 1 | Drawn | fixed |
| F-108 | Home Tab order (CR13.02-03): banner buttons before Add task; Show all between title and Respond | WCAG 2.4.3, 1.3.2; Nielsen 4 | 2 | Both match the visual order, so the design is kept; the handoff now lists them | fixed (docs only) |
