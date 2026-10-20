# BoardColumn (organism)
Status: reviewed (Q-005 decided 2026-10-17).

- **Purpose:** one status lane: StatusBadge, count, cards and, for Pending, Add task.
- **Where it appears:** inside Board.
- **Content and data:** status word, two-digit count of cards in the lane (Done: tasks done in the last 7 days, Q-005; the header keeps "Done" and the "Show older (N)" row explains the rest, CR-009), TaskCards by `order`; Pending ends with "Add task" (opens Add task with the board's project or No project).
- **Behavior:** a drop target for drags; highlights when a card is over it; Add task opens the dialog.
- **States:** default; drop target active; empty (count `00`; Pending shows EmptyState on an empty board and hides its own Add task row while it shows, CR-011; other lanes show only the header); read-only ("Nothing here", no Add task); Done with older tasks ("Show older (N)", decided Q-005); light and dark. Hover/focus: Add task only. Disabled, loading (skeleton), error, live, overflow (the lane grows; it never scrolls on its own): as described.
- **Rules:** never hidden when empty; lanes never scroll on their own (design system).
- **Accessibility:** `section` named "‹status›, N tasks"; Add task is a real button named "Add task to ‹project›"; target highlight also announced during keyboard drags.
- **Acceptance criteria:**
  1. Given an empty Waiting for you lane, then it still shows with `00` (negative: never hidden).
  2. Given Juan presses Add task in Pending on Playground, then the dialog opens with Project = Playground.
  3. Given an archived board, then Pending has no Add task and empty lanes say "Nothing here".
- **Priority:** Must.
- **Questions (decided):** none (Q-005 decided).
