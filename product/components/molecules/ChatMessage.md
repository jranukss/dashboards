# ChatMessage (molecule)
Status: reviewed.

- **Purpose:** one message in a conversation with the Weekly sync Assistant or with Claude; a filed note shows as a receipt with Undo.
- **Where it appears:** ChatPanel (Weekly sync notes, general task conversations), the drawer's conversation for project tasks (R-CL-33).
- **Content and data:** `from`: you (right, accent), assistant or claude (left, surface); time 24-hour; text with bold, code and quotes only (no other markdown); receipt: client and the filed note text, Undo. Project-task transcripts also show tool steps collapsed to one line ("Edited calc.py"), styled as a quiet line, not a bubble.
- **Behavior:** Undo removes the filed note (receipt then reads "Undone"); long code scrolls sideways inside the bubble.
- **States:** you; assistant; claude; receipt; undone receipt; not sent ("Not sent · Try again"); overflow (wraps, code scrolls); light and dark. Hover/focus: on Undo and Try again. Disabled, loading (the "writing…" line belongs to ChatPanel), read-only (archived: no Undo), live: n/a.
- **Rules:** name Claude as Claude and the notebook assistant as Assistant.
- **Accessibility:** each message starts with a visually hidden sender ("You said", "Assistant said"); receipts name the client; text 4.5:1 on both fills.
- **Acceptance criteria:**
  1. Given a receipt, when Juan presses Undo, then the note leaves the client card and the receipt says "Undone".
  2. Given a message with a markdown table, then it shows as plain text (negative: no rendered tables or headings).
- **Priority:** Must.
- **Questions (decided):** none.
