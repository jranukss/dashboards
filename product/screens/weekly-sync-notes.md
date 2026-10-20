# Weekly sync notes

Mockup: canvas `redesign` → "Weekly sync notes" (`v2-Weekly.dc.html`). Status: reviewed. Note editing, Previous weeks expanded, and the ⋯ menu dialogs are not mocked (design gaps).

## Job
Collect what happened with each client during the week, in Juan's own words, cleaned and filed by the Assistant, so the Tuesday report is a copy and paste.

## Settled (do not reopen)
Weeks run Wednesday to Tuesday; the report is due Tuesday. The Assistant files notes under clients, fixes wording, and asks when the client or a detail is missing. The report is plain: client name, then one "- " bullet per note, no title, clients without notes left out. Clients are their own list, not projects. Assistant instructions sit behind the ⋯ menu. The current week is always shown; past weeks are collapsed. Meeting prep and the old "Take note for…" page are gone.

## Entry points
- Sidebar → Notebooks → "Weekly sync notes" (meta "due Tue"; "due today" on Tuesday).
- Command bar: "sync: …" or "note: …" sends text straight to the Assistant (SPEC); "open notes".

## Layout
1. **PageHeader**: overline "Notebook"; title "Weekly sync notes"; meta: "This week: Wed, Oct 14 – Tue, Oct 20", a Tag (accent, clock) "Due Tuesday · in 3 days" ("Due today" on Tuesday), and the note count in mono ("3 notes"). Actions: **Copy this week** (secondary, copy icon) and the ⋯ IconButton "Notebook settings and clients".
2. Main column: one **ClientNotes** card per active client, every client shown even when empty ("Nothing this week."). Client order: the order of the Clients list (new clients are added at the end). Clients removed from the list still show for weeks where they have notes.
3. **Previous weeks** (collapsed, count in mono). Each past week is its own collapsed row "Wed, Oct 7 – Tue, Oct 13 · 5 notes", newest first; opening one shows its ClientNotes (clients with notes only) and **Copy as text**. All past weeks are kept.
4. Side column: **ChatPanel** titled "Assistant" with the description "Tell it what happened, in your own words. It files each note under the right client, fixes the wording, and asks when something is missing.", placeholder "What happened? e.g. initech pushed the kickoff to nov", hint "Enter sends · Shift+Enter for a new line" (decided, Q-029).

## Behavior
- Sending: flows/file-weekly-note.md.
- Copy this week: flows/copy-the-week.md.
- Each note: edit text, move to another client, delete with Undo; it keeps the words Juan originally typed (SPEC). Shown on hover and keyboard focus as a pen IconButton "Edit note" that turns the note into an inline editor (TextArea, client Select, Save, Cancel, Delete). Toasts: "Moved to ‹client›", "Note deleted" with Undo.
- ⋯ menu: **Assistant instructions** (Dialog with a markdown TextArea, Save, Reset to default; toast "Instructions saved. They apply from your next message.") and **Clients** (Dialog: add, rename, remove; removing keeps past notes, toast "Removed ‹client›. Past notes keep it." with Undo; adding an existing name warns "‹name› is already in the list").
- A new week starts at 00:00 local time on Wednesday: last week moves into Previous weeks and the Assistant starts a fresh session (SPEC: one session per week).

## Whole-screen states
- **No clients**: the grid shows EmptyState "No clients yet", "Add the clients you report on, or just tell the Assistant about one.", action **Add client** (opens Clients).
- **Empty week**: every client card says "Nothing this week."; Copy this week is disabled with the hint "Nothing to copy yet".
- **Assistant replying**: composer disabled, a "Assistant is writing…" line in the log (announced politely).
- **Assistant unavailable** (Claude CLI missing or error): Juan's message stays in the log marked "Not sent · Try again"; nothing is filed.
- **Clipboard blocked**: warning toast "Couldn't copy. Your browser blocked the clipboard."

## Exits
None besides the sidebar; dialogs from the ⋯ menu.

## Acceptance criteria
1. Given today is Saturday Oct 17, then the header reads "This week: Wed, Oct 14 – Tue, Oct 20" and "Due Tuesday · in 3 days".
2. Given it is Wednesday 00:00, then the previous week moves into Previous weeks and the current week starts empty.
3. Given Umbrella Health has no notes this week, then its card shows "Nothing this week." and the copied report does not mention Umbrella Health.
4. Given three notes for two clients, when Juan presses Copy this week, then the clipboard holds exactly "Acme Corp\n- …\nGlobex\n- …\n- …" style text with no title or blank formatting beyond line breaks.
5. Given Juan deletes a note and presses Undo, then the note returns to the same client and week with its original wording.
6. Given a client is removed, then its notes in past weeks still show under its name.
7. Given the Assistant asks which client, then nothing is filed for that fact until Juan answers, and other clear facts in the same message are filed right away.

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: Q-029 (composer key). Design gaps: note editor, ⋯ menu dialogs, Previous weeks expanded.
