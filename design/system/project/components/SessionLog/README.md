# SessionLog

The scrolling message list of a session, its live status line and "Jump to latest".

**Level:** Organism

**Use:** The chat view. Children are `ChatMessage`, `ActivityGroup`, `SessionNote` and answered cards, in order. Pending cards are not here: they dock above the composer.

**Behaviour:**
- Sticks to the bottom while Juan is at the bottom. If he scrolls up, new content does not move him, and **New messages** appears (a button, bottom centre; AC 1 of session-view). A pending card is docked outside the log, so "1 request waiting" needs no jump control: the card is always on screen. **The log never gets shorter than `session-log-min` (6rem, about three lines)** however tall the docked cards or the composer are (TR-044, BUG-111); when the window is too short for that, the page scrolls instead. While the log is shorter than 12rem, New messages sits at the right edge instead of the centre, clear of the status line (a container query on the log).
- The last line is the live state: "Claude is working · Editing calc.py  2 min" (a steady `LiveDot` after its three pulses, the activity, the elapsed time updated every 10 seconds), or "Waiting for your answer" while a request is docked. Nothing animates for more than 5 seconds.
- Streaming text grows in place without moving the scroll position when Juan is reading earlier text.
- Empty log: the app shows an `EmptyState`-style line in `children`.

**You provide:** `children`, `working` `{activity, elapsed, pulse}`, `waiting`, `jump`, `jumpLabel`, `onJump`, `status`, `label`.

**Announcements:** the log is `role="log"` with `aria-live="off"`: streaming text is never read word by word. The app writes short sentences into `status` (a `role="status"` region): "Claude is working", "Claude finished", the C-ASK line ("Run npm test?") when a request arrives, "Claude has 2 questions for you", the stopped row's text. One sentence per event.

**States:** Empty, history only, streaming, working, waiting, scrolled up with New messages, long (scrolls), light and dark.

**Accessibility:** The scroll area is focusable (`tabIndex 0`) and named "Session messages", so arrow keys and Page Up and Down scroll it (WCAG 2.1.1). Focus rings are not hidden: the log sits above the composer in normal layout, never under it (WCAG 2.4.11).
