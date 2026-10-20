# Tag (atom)
Status: reviewed.

- **Purpose:** a small label: `claude` marks a task with a Claude conversation; `outline` + `mono` for file names (CLAUDE.md); `accent` for highlights ("Due Tuesday · in 3 days"); `neutral` for the rest.
- **Where it appears:** task cards, drawer header, project header (CLAUDE.md), Weekly sync header, command bar preview.
- **Content and data:** short text (about 24 characters; longer text is cut with an ellipsis and a tooltip); optional icon.
- **Behavior:** not interactive by itself. When it must act (the CLAUDE.md tag opening the Context tab) it is wrapped in a link whose accessible name says where it goes ("CLAUDE.md, open in Context" or "Create CLAUDE.md").
- **States:** four tones; light and dark; overflow (ellipsis). Hover and focus only through the wrapping link. Disabled, loading, empty, error, live: n/a. Read-only: unchanged.
- **Rules:** the Claude tag appears on every task with a conversation and on nothing else; a Tag is never a status.
- **Accessibility:** text contrast 4.5:1; icon `aria-hidden`.
- **Acceptance criteria:**
  1. Given a task with a linked session or a general conversation, then its card shows the Claude tag.
  2. Given a task with no conversation, then no Claude tag appears (negative).
- **Priority:** Must.
- **Questions (decided):** none.
