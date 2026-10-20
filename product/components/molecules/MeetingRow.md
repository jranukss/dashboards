# MeetingRow (molecule)
Status: reviewed.

- **Purpose:** one of today's meetings: time, title, details, Join; `next` makes it the dark callout with a countdown.
- **Where it appears:** AgendaPanel on Home.
- **Content and data:** from the cached Google Calendar result (`{title, start, end, joinUrl}`, R-MEET-1): start time 24-hour (`14:30`), end for the callout (`14:30 – 15:00`), title (2 lines then ellipsis), meta (duration "30 min" / "1 h", attendee count, place or "Google Meet"), countdown "in 25 min" / "Now" (Q-026), Join when a URL exists.
- **Behavior:** Join opens the meeting URL in a new browser tab (through the browser; R-OS-20 when the app must open it itself). The countdown updates every minute.
- **States:** default row; next (callout); in progress (decided, Q-026: callout reads "Now"); no join link (no button); overflow (title 2 lines); light and dark. Hover/focus: on Join only. Disabled, loading, error, live, read-only: n/a.
- **Rules:** no meeting prep (settled). Only meetings from calendars connected to Juan's claude.ai account.
- **Accessibility:** Join named "Join ‹title›"; time is text; the callout is not a live region (the header meta carries the countdown).
- **Acceptance criteria:**
  1. Given a meeting without a join URL, then no Join button appears and the place shows in meta.
  2. Given the next meeting starts in 25 minutes, then the callout shows "in 25 min" and updates each minute.
  3. Given any meeting, then no prep notes or prep action appear (negative).
- **Priority:** Must.
- **Questions (decided):** Q-026.
