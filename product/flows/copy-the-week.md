# Copy the week

Status: reviewed. Requirements: R-NB-2. Settled: plain report, client name then one "- " bullet per note, no title, clients without notes left out; no "Prepare report" step.

## Trigger
**Copy this week** in the Weekly sync notes header, or **Copy as text** inside an opened past week.

## Steps
1. Juan presses Copy this week.
   → The app builds the text: for each client with notes this week, in the Clients list order, the client name on its own line, then each note as "- ‹note›" on its own line, oldest first. No blank lines, titles or dates are added: the settled format is only names and bullets. Notes use the cleaned text, not the raw words.
   → The text goes to the clipboard. Toast "Copied this week's notes".
2. Juan pastes it into his report.

## End state
Clipboard holds the plain report. Nothing in the app changes.

## Failures
| What fails | What Juan sees |
| --- | --- |
| No notes this week | The button is disabled with the hint "Nothing to copy yet". |
| Clipboard blocked | Warning toast "Couldn't copy. Your browser blocked the clipboard." and a Dialog showing the text selected, ready for Ctrl+C. |

## Acceptance criteria
1. Given Acme has one note and Globex two, then the clipboard is "Acme Corp\n- Note 1\nGlobex\n- Note 2\n- Note 3".
2. Given a client has no notes this week, then its name is not in the copied text.
3. Given the copied text, then it contains no title, date, heading marks or bold.
4. Given a past week is opened and copied, then only that week's notes are copied.

## Priority
Must.

## Questions (all decided 2026-10-17)
None. (Blank lines between clients are not part of the settled format; the requirement copies none.)
