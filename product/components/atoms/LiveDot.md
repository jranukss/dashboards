# LiveDot (atom)
Status: reviewed (Q-048 decided 2026-10-19; Q-051 decided 2026-10-19).

- **Purpose:** say that something is happening now: Claude working (`progress`) or Claude waiting on Juan (`waiting`).
- **Where it appears:** task cards (live line), Home header meta, AttentionPanel heading, the Waiting StatTile when above zero, the drawer live banner, the Claude is working on panel.
- **Content and data:** derived from session status (R-CL-20, R-CL-22), never from a timer.
- **Behavior (decided, Q-048):** when its state starts or changes (a task starts working, a question arrives, working turns into waiting), the dot pulses 3 times, then stays as a steady dot with a static ring. The 3 pulses end within 5 s in total, so the motion needs no stop control (WCAG 2.2.2 Pause, stop, hide: https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html). With `prefers-reduced-motion`, it never pulses: the steady dot and ring show at once. Dots already in their state when a page loads or Juan moves to another page show steady, without pulsing (decided, Q-051).
- **States:** progress, waiting; pulsing (first 5 s after a change) and steady; reduced motion; light and dark. Hover, focus, disabled, loading, empty, error, read-only, overflow: n/a (decorative, not interactive). Archived projects: no dot (Q-039, nothing live is raised).
- **Rules:** only for live state; at most one per row; it disappears the moment the state ends (answered question, finished session); for general tasks only while Claude is replying (Q-022). Nothing pulses continuously anywhere in Command Center.
- **Accessibility:** `aria-hidden`; the text next to it states the situation ("Claude is working", "Asked 4 min ago").
- **Acceptance criteria:**
  1. Given a question is answered, then within one poll no LiveDot for it remains on any page.
  2. Given reduced motion is on, then no dot animates at any time (negative).
  3. Given a question arrives while Home is open, then the waiting dots for it pulse 3 times, all within 5 s, then stay steady with a ring.
  4. Given a task has been waiting for an hour, then no dot on screen is moving (negative).
  5. Given a task is already waiting when Juan opens Home, then its dots show steady and do not pulse (decided, Q-051).
- **Priority:** Must.
- **Questions:** decided Q-022, Q-032, Q-048, Q-051.
