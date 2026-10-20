# MeetingRow

One meeting: time, title, details and Join. `next` turns it into the dark callout for the upcoming meeting.

**Level:** Molecule

**Use:** The agenda: the next (or current) meeting as `next` with a countdown, then plain rows. A meeting that has started shows `startsIn="Now"` with `now` (Q-026).

**Avoid:** No meeting prep (removed by decision).

**You provide:** `time`, `end`, `title`, `meta`, `joinUrl`, `next`, `startsIn`, `now`.

**States:** Row, callout, now, no join link, overflow (title 2 lines), light and dark.

**Accessibility:** Join is named "Join ‹title›" and opens a new tab; the focus ring inside the dark callout uses `on-claude` (accent is under 3:1 there).
