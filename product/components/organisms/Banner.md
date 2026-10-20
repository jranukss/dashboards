# Banner (organism)
Status: reviewed (Q-008 decided 2026-10-17).

- **Purpose:** a page-level notice with an icon and at most one action.
- **Where it appears:** archived project ("Archived Oct 17." + Unarchive project, neutral); folder missing on a project page (warning, Change folder); the one-time "Command Center added its hooks to Claude Code" notice on Home, or why it couldn't (neutral or warning, **Open Settings** action, closable, flows/install-claude-hooks.md); server unreachable on any page (warning, no action, "Showing the last data loaded at 14:02"). The design system's "paused-session notice" is not used: since Q-008 nothing is described as paused.
- **Content and data:** bold first sentence, one or two plain sentences, one action.
- **Behavior:** the action does what it says. A notice about a one-time event (the hooks notice) has Close and never returns after it. A banner for a condition that still holds (archived, folder missing, server unreachable, CLI not found) has no Close; it disappears when the condition ends (CR-004).
- **States:** neutral, warning, accent; with or without action; narrow (action wraps below the text); light and dark. Hover/focus on the action. Disabled, loading, empty, live, read-only: n/a.
- **Rules:** not for confirmations (Toast) or decisions (Dialog). The archived banner says exactly which sessions were stopped and which keep running, with counts: "‹N› background run(s) were stopped; their conversations are kept." / "‹N› conversation(s) in the Claude desktop app keep running there." It never says "paused" (decided, Q-008).
- **Accessibility:** `role="status"` for neutral, `role="alert"` when it appears because something broke; icon `aria-hidden`.
- **Acceptance criteria:**
  1. Given an archived project, then the banner shows the archive date and Unarchive project.
  2. Given the folder comes back, then the folder-missing banner disappears without a reload (negative: no stale banner).
- **Priority:** Must.
- **Questions (decided):** Q-038, Q-008.
