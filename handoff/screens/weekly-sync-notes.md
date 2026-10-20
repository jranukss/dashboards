# Weekly sync notes

- **Artboards:** "Weekly sync notes", "More dialogs and command bar states" (Clients, Assistant instructions, Copy fallback), "Page states" (no clients, not sent).
- **Requirements:** product/screens/weekly-sync-notes.md (AC 1 to 7), flows/file-weekly-note.md, flows/copy-the-week.md, R-NB-1 to R-NB-3, Q-029.

## Components in order
1. AppShell + Sidebar (active `sync`; meta "due Tue", or "due today" on Tuesday).
2. **PageHeader**:
   - Overline "Notebook", title.
   - Meta: "This week: Wed, Oct 14 – Tue, Oct 20" (semi-bold), accent Tag (clock) "Due Tuesday · in 3 days" or "Due today", and the note count in mono.
   - Actions: **Copy this week** (secondary; disabled with the hint "Nothing to copy yet" when the week is empty) and a **Menu** (⋯, "Notebook settings and clients") with the items Assistant instructions and Clients.
3. Main column:
   - Grid of **ClientNotes**, one per client in Clients-list order, empty ones included ("Nothing this week.").
   - Each note has an Edit pen. Its inline editor holds: TextArea; client Select; Save, Cancel and Delete (Undo toast); Enter adds a line; Escape cancels.
4. **Previous weeks**: a disclosure with a count. Each week is its own row ("Wed, Oct 7 – Tue, Oct 13 · 2 notes"). Open, it shows **Copy as text** and ClientNotes for clients with notes.
5. Side: **ChatPanel** "Assistant" with its description, placeholder and hint "Enter sends · Shift+Enter for a new line". Receipts are "Filed under ‹client›: ‹note›" with Undo.

## States
| State | What shows |
| --- | --- |
| No clients | EmptyState "No clients yet" with Add client (opens the Clients dialog) |
| Empty week | Every card says "Nothing this week."; Copy disabled with its hint |
| Assistant replying | Composer disabled; "Assistant is writing…" in the log |
| Assistant unavailable | The message is marked "Not sent" with Try again; nothing filed |
| Clipboard blocked | Warning toast, plus the "Copy this week's notes" dialog with the text selected |
| Clients dialog | Rename inline, remove (Undo toast), add; a duplicate gives the error "‹name› is already in the list." |
| Assistant instructions | Mono TextArea, Reset to default, Save (toast "Instructions saved. They apply from your next message.") |

## Keyboard path
Copy this week → ⋯ menu (arrow keys) → client cards (Edit per note) → Previous weeks → composer (Enter sends) → Send.
