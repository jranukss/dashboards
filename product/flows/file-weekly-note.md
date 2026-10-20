# File a weekly note

Status: reviewed. Requirements: R-NB-1, R-NB-3; SPEC "Notebooks". Settled: the Assistant files under clients, fixes wording, asks when the client or a detail is missing; clients are their own list.

## Trigger
Juan types in the Assistant composer on Weekly sync notes, or uses the command bar "sync: …" / "note: …" from anywhere.

## Steps
1. Juan writes what happened in his own words ("we need new auth on the system, sso with okta") and sends (Enter sends, Shift+Enter adds a line; Q-029).
   → His message appears right-aligned with the time; the composer is disabled; "Assistant is writing…" shows.
   → The app sends the message with today's date and the client list to the week's session (`--session-id` for the first message of the week, `--resume` after; lean setup, R-NB-1).
2. → The reply arrives (`{reply, add[], newClients[]}`):
   - `newClients` are created first (R-NB-3).
   - Each `add` becomes a note under its client in the current week, with Juan's original words kept as `raw`.
   - The reply shows as an Assistant message; each filed note shows as a receipt ("Filed under Acme Corp." + the note) with **Undo**.
   - If the client or a key detail is missing, the reply is a question ("Which client is the SSO with Okta requirement for: Acme Corp, Globex, Initech or Umbrella Health?"); clear facts in the same message are filed right away.
3. Juan answers ("acme"). → The same session resumes, remembers the context, files the note.
4. From the command bar: the text goes to the Assistant without opening the page; toast "Sent to Weekly sync notes" with **Open**; if the Assistant asks a question, the toast reads "The Assistant has a question" with **Open**.

## End state
Notes appear in the client cards immediately; the header note count updates.

## Failures
| What fails | What Juan sees |
| --- | --- |
| Claude CLI missing or the call fails | Juan's message marked "Not sent · Try again"; nothing filed. |
| Reply not valid JSON for the schema | "The Assistant's answer couldn't be read. Try again." Nothing filed. |
| Assistant names a client that does not exist and is not in `newClients` | The note is not filed; the reply says "I don't know ‹name›. Add it as a client?" (handled by the Assistant's instructions; the app never files under an unknown client). |
| Undo on a receipt | The note is removed; the receipt shows "Undone". |

## Acceptance criteria
1. Given Juan writes two facts, one naming Globex and one with no client, then the Globex note is filed and the Assistant asks which client the other is for.
2. Given Juan says "yes add Hooli", then Hooli is created as a client before its note is filed.
3. Given a note was filed, then its text is cleaned up and the original words are stored with it.
4. Given Juan presses Undo on a receipt, then that note is removed from the client card.
5. Given it is a new week, then the first message starts a new session.
6. Given the Assistant is unavailable, then nothing is filed and Juan's text is not lost.

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: Q-029.
