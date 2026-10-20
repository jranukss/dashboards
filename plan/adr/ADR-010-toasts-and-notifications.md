# ADR-010 · One toast queue; Windows notifications through the browser Notification API
Status: accepted · 2026-10-19 · Expertise: frontend, accessibility

## Context
- Toast rules: Q-025, Q-046, Q-047 and Q-050, in product/components/molecules/Toast.md. The handoff (screens/dialogs-and-toasts.md) gives the queue model: each toast is `persistent` or not and `hasAction` or not.
- R-CL-25 asks for a Windows notification as a SHOULD (CR-012).
- TR-002 and TR-003 were accepted on 2026-10-19. The Settings row is drawn on canvas `1792466428-2036`, and CR-016 makes "Turn on notifications" the label.

## Decision
- **The queue:** `features/toasts/queue.ts` is a pure reducer over `{current, questionToast, waiting[]}`.
  - A new toast replaces `current`.
  - The question toast never replaces a toast that has an action. It shows only when `current` is empty, and it steps aside when a short toast arrives.
  - Several questions merge into one toast, with the count taken live from the store.
  - Timers: a toast without an action closes after 5 s, paused on hover or focus. A toast with an action has no timer.
  - Unit tests cover every acceptance criterion in Toast.md.
- **Ctrl+Z:** a global keydown handler runs the showing toast's Undo, unless focus is in an input, a textarea or a contenteditable.
- **Windows notifications** (`features/notifications.ts`):
  - The permission is asked only from Settings → Claude → "Turn on notifications".
  - The permission is checked again whenever the window gets focus, because the Blocked text says "then come back".
  - One notification per question (task, askedAt), deduplicated across tabs with a BroadcastChannel.
  - Clicking it focuses the window and runs Respond.

## Consequences
- Notifications work only while a Command Center tab is open, which the row's caption says.
