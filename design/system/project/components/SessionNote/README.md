# SessionNote

A one-line system row in a session log: the result line, the divider above resumed history, Stopped, an error, a note.

**Level:** Molecule

**Use (`kind`):**
- `result`: "Worked for 2 min 14 s" (C-CHAT-3, duration only, assumed pending Q-064). Quiet, one line, a check mark.
- `divider`: "Earlier in this conversation" (C-CHAT-4) above history read from the transcript.
- `stopped`: "Stopped by you. Send a message to continue." (C-CHAT-8), or the helper and archive variants (C-CHAT-9 to C-CHAT-11).
- `error`: C-CHAT-5 to C-CHAT-7; Try again (in `action`) only when Claude never got the message. Usage limits show Claude's own text and are never retried automatically.
- `info`: anything else (for example "Switched to the terminal").

**Avoid:** Not for a question or permission (cards). One note per event; never stack two errors.

**You provide:** `kind`, `title`, `children`, `hint`, `action`, `icon`.

**States:** Result, divider, stopped, error with action, info, long text (wraps), light and dark.

**Accessibility:** An error is `role="alert"`; other kinds are plain text inside the log. The icon is `aria-hidden`; the word carries the meaning. The divider is text between two decorative rules.
