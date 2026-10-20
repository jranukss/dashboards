# Home

Mockup: canvas `redesign` → "Home" and "Home · dark" (`v2-Home.dc.html`, `v2-Home-dark.dc.html`). Status: reviewed.

## Job
Tell Juan, in one look each morning and between meetings, what needs him now (questions from Claude, the next meeting), what Claude is doing, and where every project stands.

## Entry points
- App start (default page).
- Sidebar → Home. Breadcrumb "Home" on project pages.
- Command bar: "open home" (Q-020).
- After archiving a project (the project page closes and Home opens).

## Layout and order of importance
1. **PageHeader** (`size="xl"`): date and 24-hour clock, greeting, meta line, actions.
   - Date: "Saturday, October 17" and time `14:05`, live (updates every minute).
   - Greeting by local time: "Good morning" (05:00-11:59), "Good afternoon" (12:00-17:59), "Good evening" (18:00-04:59), then ", Juan".
   - Meta line: `LiveDot waiting` + "Claude has N question(s) for you" when N > 0, otherwise "Nothing needs you right now" (no dot); then "·"; then "Next meeting in 25 min" / "Next meeting now" / "No more meetings today". Counts from the store (tasks in Waiting for you, active projects and general tasks); meeting from the calendar cache.
   - Actions: **Add task** (primary) only. There is no "Run task with Claude" button (decided, Q-001); Claude is started from a task's card or drawer.
2. **CommandTrigger** with a real example placeholder, `Ctrl K` hint. Opens the command bar (screens/dialogs.md).
3. **AttentionPanel** ("Waiting for you"): every task in Waiting for you from active projects, oldest question first, each with one button, **Respond** (decided, Q-003).
4. **All tasks**: five **StatTile**s in status order, caption "Across every project and general tasks". Counts exclude archived projects. Done counts tasks done in the last 7 days (decided, Q-005); its tile is labelled "Done · 7 days" (CR-009).
5. **Projects**: one **ProjectCard** per active project, caption "Bars show tasks by status"; alphabetical, ignoring case (decided, Q-027). Clicking a card opens its board.
6. Side column: **AgendaPanel** ("Rest of today") with the source line "From Google Calendar · updated N min ago · refreshes every 10 min".
7. Side column: **ClaudeWorkingPanel** ("Claude is working on"; a new design-system organism, decided Q-021, see components/organisms/ClaudeWorkingPanel.md): one row per task In progress with a live session, title plus "‹project or General task› · running N min"; clicking a row opens that task's drawer. When nothing is running it stays visible with "Claude isn't working on anything right now.", so the layout does not jump.

## What Juan should notice first
The waiting dot and question count in the header and the Waiting for you panel; then the next-meeting callout. Nothing else uses `status-waiting`. Dots pulse 3 times only when their state starts or changes, then stay steady (Q-048).

## Consistency rules
- The header's question count = AttentionPanel item count = Waiting tile count = sum of Waiting segments across project cards.
- Stat tiles = sum of all project card counts + general task counts (same 7-day Done window, Q-005).
- Archived projects contribute to nothing on this page (settled).

## Whole-screen states
- **First run / no tasks**: tiles show `00`; AttentionPanel empty text ("When a Claude session stops to ask you something, it shows up here and you get a notification."); project cards show "No tasks yet" (Q-028). No sample data (R-DATA-8).
- **No projects**: Projects section shows EmptyState "No projects yet" with "Projects appear here when Claude works in a folder, or add one now." and action **New project**.
- **Loading** (data not yet read from the server): page frame and headings render; numbers and lists show neutral skeleton blocks, never zeros, for at most the first load.
- **Store unreachable** (server down): Banner (warning) at the top: "Can't reach Command Center's server. Showing the last data loaded at 14:02." Actions that save are disabled.
- **Calendar unavailable**: AgendaPanel shows the cached list and "Couldn't refresh from Google Calendar · last updated 09:40" (R-MEET-1); with no cache: "Calendar unavailable right now." plus Refresh.
- **Claude CLI not found**: sidebar status line turns off ("Claude CLI not found"); Start in Claude buttons stay visible and explain the problem when pressed.

## Narrow window (decided, Q-018)
Order becomes: header, command trigger, Waiting for you, Agenda, Claude is working on, All tasks (tiles wrap to 2-3 per row), Projects (one per row). Sidebar collapses behind a menu button.

## Exits
- Waiting item → Respond (desktop session: the Claude desktop app; background run: the drawer's reply box; flows/answer-claude.md), or its title → drawer.
- Stat tile: not interactive in v1 (they are counts, not filters).
- Project card → Project board.
- Agenda Join → meeting URL in the browser (new tab).
- Running row → task drawer.
- Add task → Add task dialog.

## Acceptance criteria
1. Given two tasks are Waiting for you in active projects, when Home loads, then the header reads "Claude has 2 questions for you", the Waiting tile shows `02` and the AttentionPanel lists both.
2. Given a project is archived, when Home loads, then none of its tasks count in the tiles, the panel or the header, and it has no project card.
3. Given no task is waiting, when Home loads, then the header shows "Nothing needs you right now" and no waiting dot shows.
4. Given it is 12:00 local time, when Home renders, then the greeting reads "Good afternoon, Juan".
5. Given the next meeting starts in 25 minutes, when Home renders, then the header says "Next meeting in 25 min" and the agenda shows that meeting as the callout.
6. Given the calendar call fails and a cache from 09:40 exists, when Home renders, then the cached meetings show with "last updated 09:40" and no error dialog appears.
7. Given Juan presses Ctrl K on Home, then the command bar opens with focus in its input.
8. Given there are no tasks at all, when Home renders, then no sample tasks, projects or meetings appear.
9. Given a general task, then it never appears in the Waiting panel (general tasks have no Waiting for you status), but it does count in the Pending, In progress and Done tiles.
10. Given the Home header, then it has no "Run task with Claude" button (negative; Q-001).
11. Given a task was done 8 days ago, then the Done tile does not count it (Q-005).
12. Given a question has been waiting for 30 minutes, then nothing on Home is moving (negative; Q-048).

## Priority
Must, including the "Claude is working on" panel (Q-021).

## Questions (all decided 2026-10-17)
Decided: Q-018, Q-021, Q-026, Q-027, Q-028, Q-001, Q-003, Q-005.
