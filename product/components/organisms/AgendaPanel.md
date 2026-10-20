# AgendaPanel (organism)
Status: reviewed.

## Purpose
"Rest of today": Juan's remaining meetings from Google Calendar, with the next one as a callout and a Join link, so he never misses a call.

## Where it appears
Home's side column.

## Content and data
- Heading "Rest of today" with a calendar icon and **Refresh calendar** (IconButton).
- Meetings from the calendar cache (R-MEET-1): `claude -p` with only the calendar tools, today's remaining events `{title, start, end, joinUrl}`, refreshed every 10 minutes and on demand. Only calendars connected to Juan's claude.ai account.
- First upcoming (or in-progress, Q-026) meeting as the MeetingRow callout; then the others in start order as plain rows. All-day events: not shown (they are not meetings to join).
- Footer source line: "From Google Calendar · updated 4 min ago · refreshes every 10 min".
- Empty: "No more meetings today."

## Behavior
- Refresh: the icon spins, `aria-busy`; on success the list and "updated just now" update; toast "Meetings refreshed from Google Calendar" is not needed (the source line changes). A refresh takes about 10 s.
- Meetings that end drop off at their end time without a refresh. At local midnight the list empties and a refresh runs.
- Join: opens the URL in a new tab.

## States
Default; refreshing; empty; stale (call failed, cache exists: source line "Couldn't refresh from Google Calendar · last updated 09:40" in `ink-2` with the warning dot); unavailable (no cache: "Calendar unavailable right now." and Refresh); calendar not connected ("Connect Google Calendar to your claude.ai account to see meetings here."); many meetings (all listed; the panel grows); light and dark; reduced motion (no spinning). Disabled, read-only, live: n/a.

## Rules
No meeting prep (settled). Never blocks Home: Home renders with the cache while a refresh runs.

## Accessibility
`section` named "Rest of today"; Refresh named "Refresh calendar"; the source line updates politely only after a manual refresh.

## Acceptance criteria
1. Given the cache is 4 minutes old, then the source line reads "updated 4 min ago".
2. Given a refresh fails, then the cached meetings stay and the line says it couldn't refresh (negative: no empty list, no dialog).
3. Given the last meeting ended, then the panel shows "No more meetings today."
4. Given Juan presses Refresh, then a single calendar call runs even if he presses it again while it is running.

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: Q-026.
