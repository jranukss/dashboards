# ChatPanel

A conversation surface: heading, message log and one composer.

**Level:** Organism

**Use:** The Weekly sync Assistant; a general task's conversation with Claude in the drawer.

**Avoid:** One composer per panel. Project-task transcripts in the drawer have no composer (`readOnly`).

**You provide:** `title`, `description`, `messages` `[{from, time, text, filed, undone, failed, onRetry, onUndo, final}]`, `placeholder`, `hint` (default "Enter sends · Shift+Enter for a new line"), `sendLabel`, `inputId`, `inputLabel`, `value`, `onChange`, `onSend`, `busy`, `busyText`, `emptyText`, `readOnly`.

**States:** Empty log, sending, replying ("Assistant is writing…" / "Claude is replying…", composer disabled), not sent, long log (scrolls), read-only, light and dark.

**Accessibility:** The log is `role="log"` (polite) and focusable (`tabIndex` 0) so it scrolls by keyboard; Enter sends, Shift+Enter adds a line, Enter during IME composition is ignored; composer labelled "Message"; the hint is linked to it; focus stays in the composer after sending.
