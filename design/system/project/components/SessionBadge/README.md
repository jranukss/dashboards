# SessionBadge

The state of a Claude session, as a word and a mark.

**Level:** Atom

**Use:** The session header, session rows, the drawer's Session card. A task keeps its five statuses (`StatusBadge`); a session has its own words: Working, Waiting for you, Idle, Stopped (C-SES-1).

**Avoid:** Never on a task card (use `StatusBadge`). Never colour alone: each state has its word, and Working and Waiting show a `LiveDot`, Stopped a stop icon, Idle a clock.

**You provide:** `state` (`working` · `waiting` · `idle` · `stopped`), `children` to replace the word, `pulse` (three pulses, only for a change seen while the page is open: Q-048, Q-051).

**Mapping to a task (the app does it):** working = In progress, waiting = Waiting for you, idle = In review (or Waiting when the last text asks a question), stopped and errors = Waiting for you with the reason (TQ-006). Only sessions that were working or waiting can show Stopped.

**States:** The four states, with and without pulse, light and dark.

**Accessibility:** The word is real text; marks are `aria-hidden`.
