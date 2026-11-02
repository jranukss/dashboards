# E09 · Home

Status: todo

## Goal
Home answers "what needs me now" in one look: questions from Claude, the next meeting, what Claude is working on, all tasks by status and every project.

## What Juan can verify when it is done
- Home greets Juan by time of day, shows the date and a live clock.
- Two waiting questions: the header, the Waiting tile and the Waiting for you panel all say 2; Respond works from the panel.
- "Rest of today" lists the remaining meetings from Google Calendar with Join, and keeps the cache when a refresh fails.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T09.01](T09.01-home-layout-and-counts.md) | Home: header, stat tiles and project cards | T04.01, T02.07, T03.07, T06.01 | agent | M | no |
| [T09.02](T09.02-waiting-and-working-panels.md) | Home: Waiting for you and Claude is working on | T09.01, T07.06, T07.08 | agent | M | no |
| [T09.03](T09.03-calendar-spike.md) | Spike: the calendar call, its flags, speed and cost | T01.08 | with Juan | S | yes |
| [T09.06](T09.06-calendar-spike-token-fix.md) | Calendar spike script counts each streamed message once and can repeat a call (BUG-061) | T09.03 | agent | S | yes (spike script only) |
| [T09.07](T09.07-calendar-busy-day-rerun.md) | Calendar call on a day with timed meetings and join links, and the repeat-call cache | T09.06 | with Juan | S | yes |
| [T09.04](T09.04-calendar-backend.md) | Calendar backend: cache, refresh and states | T09.03, T02.06, T09.07 | agent | M | no |
| [T09.05](T09.05-agenda-panel.md) | Rest of today: AgendaPanel, next meeting and the sidebar line | T09.04, T09.01 | agent | S | no |
