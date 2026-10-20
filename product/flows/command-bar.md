# Use the command bar

Status: reviewed. Requirements: R-CMD-1; SPEC "Quick commands".

## Trigger
Ctrl K anywhere, or the CommandTrigger on Home.

## Steps
1. → The command bar opens with focus in the input and a few real examples.
2. Juan types plain English and presses Enter.
   → The text goes to `claude -p` with a JSON schema of allowed actions (Q-020) and the list of active projects and open tasks. "Reading…" shows (decided, Q-019).
3. → "Claude understood" shows the action and its fields (Command, Title, Project, Due, or the task it matched). Nothing has happened yet.
4. Juan presses Enter or the primary button. → The app performs the action itself (never Claude); toast as for the same action elsewhere; the bar closes.
5. Escape at any point closes the bar without acting.

## Failures
| What fails | What Juan sees |
| --- | --- |
| Not understood | "Couldn't tell what to do." with an example and Edit in form. |
| Claude unavailable or slow (over 20 s, decided Q-019) | "Couldn't reach Claude." with Edit in form (Add task prefilled with the text as the title). |
| Matched task is ambiguous | The preview lists up to 5 candidates to pick from. |
| Names an archived project | "‹project› is archived." with Unarchive as a secondary action. |

## Acceptance criteria
1. Given Juan presses Ctrl K on any page, then the bar opens with focus in the input.
2. Given a command is understood, then nothing is created or changed until Juan confirms.
3. Given Juan presses Escape, then the bar closes and focus returns where it was.
4. Given "sync: initech pushed the kickoff to nov", then the text goes to the Weekly sync Assistant and the toast offers Open.

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: Q-019, Q-020.
