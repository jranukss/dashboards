# Banner

A page-level notice with an icon and at most one action.

**Level:** Organism

**Use:** Archived project (neutral, Unarchive project), folder missing (warning, Change folder), server unreachable (warning, no action), Claude CLI not found on Settings (warning), the one-time hooks notice on Home (neutral or warning, Open Settings, Close; CR-004).

**Avoid:** Not for confirmations (use `Toast`) or decisions (use `Dialog`). Never says "paused" (Q-008). Only one-time notices get Close.

**You provide:** `title`, `children`, `tone` (`neutral` · `warning` · `accent`), `icon`, `action` (node), `urgent`, `onClose`, `closeLabel`.

**States:** Neutral, warning, accent, with or without action, closable, narrow (action wraps below), light and dark.

**Accessibility:** `role="status"`; warnings (something broke) are `role="alert"`; icon `aria-hidden`.
