# ClientNotes

One client's notes for the week, as plain bullets with their dates.

**Level:** Organism

**Use:** Weekly sync notes grid, one card per client, every client shown even when empty. Each note has an Edit button (on hover, keyboard focus, and always on touch); `editingIndex` + `editor` swap a note for the inline editor.

**Avoid:** Keep the plain bullet format: it is what gets copied into the report. Dates in sentence case ("Fri, Oct 16").

**You provide:** `client`, `notes` `[{text, date, onEdit}]`, `editingIndex`, `editor` (node), `emptyText`, `readOnly`.

**States:** Empty, with notes, editing, many, long note, light and dark.

**Accessibility:** Card named by the client; notes are a list; Edit is named "Edit note: ‹first words›…" and is reachable by Tab.
