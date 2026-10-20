# LiveDot

A pulsing dot that says something is happening now: Claude working (`progress`) or Claude waiting on you (`waiting`).

**Level:** Atom

**Use:** Only for live state: a running session, an unanswered question. Text next to it always says the situation ("Asked 4 min ago").

**Avoid:** Never decorative, never more than one per row. With `pulse` it pulses three times at 1.6 s (4.8 s, inside WCAG 2.2.2's 5 s), then stays as a steady dot with a static ring (Q-048). Pass `pulse` only when the state changes while the page is open; a dot already in its state when the page opens is steady (Q-051, assumed A, pending Juan's confirmation). Remount it (new key) so the pulses replay. Reduced motion: never pulses.

**You provide:** `tone`: `progress` or `waiting`; `pulse`. StatTile, AttentionPanel and ClaudeWorkingPanel take `pulse`, TaskCard takes `livePulse`, and ChatPanel's writing line always pulses (it appears only while the page is open).

**States:** pulsing (first 5 s), steady with ring, reduced motion (steady from the start), light and dark.

**Accessibility:** `aria-hidden`; the text beside it carries the meaning.
