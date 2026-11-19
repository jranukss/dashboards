# Home

- **Artboards:** "Home", "Home · dark", "Home · 360px", and "Page states" for banners and loading. All on canvas https://claude.ai/artifact/5XcwYBaVTSLELPgYRufTsV, page Redesign.
- **Requirements:** product/screens/home.md (AC 1 to 11), flows/answer-claude.md, flows/command-bar.md, flows/install-claude-hooks.md (first-run banner), R-MEET-1, R-CMD-1, R-DATA-8.

## Components in order
1. **AppShell** + **Sidebar** (active `home`).
2. **Banner**, when one applies. Each sits at the top of main, above the header:
   - Server unreachable: warning, no action.
   - One-time hooks notice: neutral with Open Settings and Close. Shown once; Close is remembered.
   - Hooks failed: warning with Open Settings and Close.
3. **PageHeader** `size="xl"`.
   - Eyebrow: date ("Saturday, October 17") and the 24-hour clock (mono), updated every minute.
   - Title: greeting by time of day.
   - Meta: `LiveDot waiting` + "Claude has N question(s) for you", or "Nothing needs you right now" with no dot; then "·" and the next-meeting text.
   - Actions: **Add task** (primary) only.
4. **CommandTrigger**: the example uses one of Juan's real projects. Disabled with its reason when the CLI is missing.
5. `.cc-home` grid, in DOM order:
   1. **AttentionPanel** (Waiting for you).
   2. `.cc-home__side`: **AgendaPanel**, then **ClaudeWorkingPanel**.
   3. "All tasks" section: h2 plus caption; five **StatTile**s. The Done tile is `label="Done · 7 days"`, `srLabel="Done in the last 7 days"`.
   4. "Projects" section: h2 plus caption; **ProjectCard** grid, alphabetical, or **EmptyState** "No projects yet" with New project.

## Data each part needs
| Part | Data |
| --- | --- |
| Header meta | Count of tasks in Waiting for you (active projects); next meeting start (calendar cache) |
| AttentionPanel | Waiting tasks in active projects, oldest question first: id, title, project {name, color}, question (marker stripped), askedAt, session kind (desktop/background) |
| AgendaPanel | Cached `{title, start, end, joinUrl, meta}`, cache time, last error, refreshing flag |
| ClaudeWorkingPanel | In-progress tasks with a live session (plus general tasks while replying): title, project name, colour, startedAt, current activity |
| StatTiles | Counts per status across active projects and general tasks; Done = last 7 days |
| ProjectCards | Active projects: name, colour, last two path segments, full path, counts per status (Done 7 days), hadTasks |

## States and their triggers
| State | Trigger | What shows |
| --- | --- | --- |
| Loading | First data not read yet | Frame and headings render. Tiles, panels and cards show Skeleton, never `00`. |
| First run, no tasks | Store has no tasks | Tiles `00`, AttentionPanel empty sentence, ClaudeWorkingPanel empty sentence, cards "No tasks yet". |
| No projects | No active project | Projects EmptyState with New project. |
| Questions waiting | Waiting count above 0 | Header dot and count; panel items with Respond; Waiting tile with dot. Pulse length per Q-048. |
| Server unreachable | Store API fails | Warning Banner; buttons that save are disabled with the reason. |
| Calendar stale / unavailable / not connected | Calendar call fails, with or without a cache | AgendaPanel `state` and source line. |
| Claude CLI missing | Machine report | CommandTrigger disabled with reason; sidebar status line off; Start in Claude explains when pressed. |
| Hooks first run | Hooks just installed, or failed | One-time Banner. |

## Responsive
- 1100px and up: two columns (side panels on the right).
- 768 to 1099px: one column in DOM order.
- Below 768px: AppShell top bar; titles step down; tiles wrap 2 to 3 per row; cards one per row.

## Keyboard path
Skip link → main.
Tab order equals visual order, top to bottom, then the right column (CR13.02-03, F-108). Nothing is reordered with CSS or `tabindex`.
1. Banner buttons, only when a banner shows with an action: Open Settings, then Close. The banner sits above the header, so it comes first. It is one-time (Close is remembered), so it does not cost Juan a stop for long. A banner with no action (server unreachable) adds no stop.
2. Add task.
3. Command trigger (Ctrl+K anywhere).
4. Waiting items, one at a time. Per item: title (opens the drawer), then Show all / Show less when the question is long, then Respond. Show all comes before Respond because it sits under the question it expands and Juan reads the question before he answers. Then Show N more at the end of the list.
5. Agenda: Refresh, then Join links.
6. Claude is working on: rows.
7. Project cards.

Not changed on purpose: the visual order stays as drawn. Moving Add task above the banner or Respond above Show all would put the Tab order out of step with what the eye sees (WCAG 2.4.3, 1.3.2).

## Behaviour
- Respond: a desktop session opens the desktop app at the conversation; a background run opens the drawer with the reply box focused.
- An item title opens the drawer.
- A running row opens the drawer.
- A card opens the board.
- Tiles are not interactive.
