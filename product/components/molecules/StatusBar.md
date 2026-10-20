# StatusBar (molecule)
Status: reviewed (Q-005 decided 2026-10-17).

- **Purpose:** a segmented bar of a project's tasks by status.
- **Where it appears:** ProjectCard (md), project header (lg) with a text summary under it.
- **Content and data:** counts per status for one project; segment widths proportional; status order fixed. Done includes only tasks done in the last 7 days (decided, Q-005).
- **Behavior:** not interactive.
- **States:** default, empty (no segments; the label reads "No tasks"), light and dark. Others n/a.
- **Rules:** not a progress bar toward a goal.
- **Accessibility:** `role="img"` with a text label such as "1 in progress, 4 in review" (built in); segments meet 3:1 against the track.
- **Acceptance criteria:**
  1. Given 1 In progress and 4 In review, then the bar has two segments in that order with widths 20% and 80%.
  2. Given no tasks, then no segment is drawn and the label says "No tasks" (negative: never an empty coloured bar).
- **Priority:** Must.
- **Questions (decided):** none (Q-005 decided).
