# Technical change requests (TR-###)

The tech lead sends these to the product owner or the ux-designer. An agent's answer is not Juan's decision. When a request needs Juan, it becomes a TQ.

| TR | To | Title | Sent | Answer | Landed in |
| --- | --- | --- | --- | --- | --- |
| TR-001 | product owner | What "the deep link fails" means (R-CL-43): only "no `claude:` handler registered" or "the opener failed to start" can be detected | 2026-10-19 | **Accepted.** Correction: "Open in a terminal" is never a way out for desktop sessions (CR-001, R-CL-32). If the opener fails at Start, the card shows "Couldn't start Claude: ‹reason›" and the task stays Pending | product/flows/answer-claude.md, flows/start-task-with-claude.md, product/decisions.md; REQUIREMENTS.md R-CL-43; ADR-007 |
| TR-002 | product owner | Where the Windows notification permission is asked: a "Windows notifications" row in Settings → Claude, never asked automatically | 2026-10-19 | **Accepted.** New check: no browser prompt appears unless Juan presses the button | product/screens/settings.md, flows/answer-claude.md, product/decisions.md; REQUIREMENTS.md R-CL-25; ADR-010; T07.10, T12.01 |
| TR-003 | ux-designer | Draw the notifications row; heads-up that Browse opens the native Windows folder dialog | 2026-10-19 | **Accepted, with copy changes.** The button reads "Turn on notifications" (CR-016, accepted by the product owner). Blocked state: fix text, no button; it re-checks when the tab regains focus. Browse failure uses a Field error: "Couldn't open the folder picker. Type or paste the folder path instead." Focus returns to Browse, and a picked folder replaces what was typed. Drawn on canvas `1792466428-2036` | handoff/screens/settings.md, handoff/open-items.md items 9 and 12; ADR-008, ADR-010; T05.03, T12.01 |
| TR-004 | product owner | Settings: one Claude model for the Assistant, the command bar and the calendar (TQ-002 B). Section renamed "Claude model" with a caption; read-only 7-day cost line from the call log; AC 4 reworded | 2026-10-19 | **Needs Juan:** the product owner wants the coordinator to confirm Juan's answer before changing settings.md, and opened Q-052 (the one model knob) and Q-053 (the cost line) | T12.01, T12.06 (both follow the answer) |

None is marked `not sent`.
