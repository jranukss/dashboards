# ClientNotes (organism)
Status: reviewed. Note editing is not designed yet (design gap).

- **Purpose:** one client's notes for the week as plain bullets with dates, matching what gets copied into the report.
- **Where it appears:** Weekly sync notes grid (every active client, even empty) and inside each opened past week (clients with notes only).
- **Content and data:** client name; notes oldest first, cleaned text, date "Fri, Oct 16" (the mockup's "FRI OCT 16" uppercase does not follow the voice rule "Wed, Oct 14"; requirement: sentence-case short date); empty: "Nothing this week."; removed clients show only in weeks where they have notes.
- **Behavior:** each note: Edit (pen IconButton on hover and focus) → inline editor with text, client Select, Save, Cancel, Delete (Undo toast). Moving to another client shows "Moved to ‹client›". The original words stay stored (SPEC).
- **States:** empty; with notes; editing; many notes (the card grows); long note (wraps); past weeks (stay editable: SPEC does not restrict them); light and dark. Disabled, loading, error (save failed: the editor stays open with "Couldn't save"), live: n/a.
- **Rules:** keep the plain bullet format (design system); clients are not projects (settled).
- **Accessibility:** card heading is the client name; notes are a list; Edit named "Edit note: ‹first words›"; Edit is reachable by keyboard even though it shows on hover.
- **Acceptance criteria:**
  1. Given a client with no notes this week, then its card says "Nothing this week."
  2. Given Juan moves a note to Globex, then it leaves this card and appears under Globex in the same week.
  3. Given a mouse user does not hover, then Edit is still reachable with Tab (negative: never hover-only).
- **Priority:** Must.
- **Questions (decided):** none.
