# Banner

A page-level notice with an icon and at most one action.

**Level:** Organism

**Use:** Archived project (neutral, Unarchive project), folder missing (warning, Change folder), server unreachable (warning, no action), Claude CLI not found on Settings (warning), the one-time hooks notice on Home (neutral or warning, Open Settings, Close; CR-004).

**v2:** the background helper update notice is an `accent` Banner with icon `refresh`, no Close, and one action: "Restart the background helper to finish updating" with **Restart now** (it opens a confirm when sessions are running). It stays on every screen until the helper restarts. A one-time tip, if the product owner wants one ("Claude keeps working after you close Command Center"), is a neutral Banner with Close.

**Order:** A banner sits above the page header, so its action and Close are the first Tab stops in main, before the header's actions (F-108).

**Avoid:** Not for confirmations (use `Toast`) or decisions (use `Dialog`). Never says "paused" (Q-008). Only one-time notices get Close.

**You provide:** `title`, `children`, `tone` (`neutral` · `warning` · `accent`), `icon`, `action` (node), `urgent`, `onClose`, `closeLabel`.

**States:** Neutral, warning, accent, with or without action, closable, narrow (action wraps below), light and dark.

**Accessibility:** `role="status"`; warnings (something broke) are `role="alert"`; icon `aria-hidden`.
