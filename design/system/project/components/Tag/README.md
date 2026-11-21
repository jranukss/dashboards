# Tag

A small label: `claude` marks a task with a Claude conversation, `outline` with `mono` for file names, `accent` and `neutral` for the rest.

**Level:** Atom

**Use:** Put the Claude tag on every task card that has a conversation, and on nothing else. Use `mono` for `CLAUDE.md` and file names. When a Tag must act (the CLAUDE.md tag), wrap it in a link whose name says where it goes ("Create CLAUDE.md").

**Warning tone** (TR-041): the waiting colours (`status-waiting-soft` with `status-waiting-ink`, 6.2:1 light and 10:1 dark). Used for "Paused" on a message Claude has not read. Always carries a word.

**Avoid:** Not a button. Not a status (use `StatusBadge`).

**You provide:** `children`, `tone` (`neutral` · `claude` · `outline` · `accent` · `warning`), `mono`, optional `icon`, `title` (tooltip for cut text).

**Overflow:** the tag never grows past its container: long text is cut with an ellipsis (`max-width: 100%`), and the full text goes in `title`.

**States:** Four tones, overflow (ellipsis, full text in `title`), light and dark.

**Accessibility:** Text 4.5:1; icon `aria-hidden`.
