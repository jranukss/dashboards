# Toast

A short confirmation after an action, or a notice from elsewhere, with at most one action and a Close button.

**Level:** Molecule

**Use:** Bottom centre, one at a time (Q-025). Render inside one persistent region (`cc-toast-region`) so screen readers announce it; with the drawer open the region moves left of the drawer so it never covers the drawer footer (WCAG 2.4.11).

**Avoid:** Not for errors that need a decision (use `Dialog`). Never stacked.

**Region rules (Juan, Q-025, Q-046, Q-047, 2026-10-19):** one toast shows at a time. A toast without an action closes after 5 s (paused on hover or focus). A toast with an action (Undo, View, Open) has no timer: it stays until Juan closes it, uses its action, or the next toast replaces it; while an Undo toast shows, Ctrl+Z runs its Undo (`shortcut="Ctrl Z"` shows the key). "Claude needs an answer" is persistent: when a short toast arrives it steps aside, the short toast plays, then it comes back. A new question waits behind any toast that has an action, until that toast is closed, used or replaced (Q-050, assumed A, pending Juan's confirmation); several questions merge into one toast, "Claude needs answers in N tasks", whose Respond opens Home's Waiting for you. It leaves when every question is answered or Juan closes it.

**You provide:** `children`, `tone` (`success` · `info` · `warning`), `action`, `onAction`, `shortcut`, `onClose` (pass `null` to hide Close), `icon`.

**States:** Success, info, warning (its action is primary), with action, overflow (wraps, max 520px), light and dark.

**Accessibility:** Success and info are `role="status"`, warning is `role="alert"`; focus is never moved to a toast.
