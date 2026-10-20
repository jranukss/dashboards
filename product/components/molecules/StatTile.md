# StatTile (molecule)
Status: reviewed (Q-005 decided 2026-10-17).

- **Purpose:** a big two-digit count for one status, so Juan sees the shape of all his work at a glance.
- **Where it appears:** Home, "All tasks" row, five tiles in status order.
- **Content and data:** count of tasks in that status across active projects and general tasks (archived excluded). Two digits (`02`); 100 and more show in full. Done counts tasks done in the last 7 days (decided, Q-005), so its label reads "Done · 7 days" (CR-009).
- **Behavior:** not interactive in v1.
- **States:** default; zero (dimmed value, faded rail); Waiting above zero (waiting LiveDot: 3 pulses when a question arrives, then steady, Q-048); light and dark; reduced motion (no pulse). Hover, focus, disabled, loading (skeleton on first load), error, overflow: n/a.
- **Rules:** counts must equal the sums shown elsewhere (project cards + general tasks; the Waiting tile equals the AttentionPanel count).
- **Accessibility:** read as "Waiting for you, 1" (the Done tile: "Done in the last 7 days, 4", CR-009); the leading zero is not read ("01" is announced "1"); rail `aria-hidden`.
- **Acceptance criteria:**
  1. Given one task waiting, then the Waiting tile shows `01` with a waiting dot and equals the AttentionPanel count.
  2. Given an archived project with tasks, then none of them are counted (negative).
- **Priority:** Must.
- **Questions (decided):** none (Q-005 decided).
