# Answer Claude

Status: reviewed (Q-003 decided 2026-10-17). Requirements: R-CL-22 to R-CL-25, R-CL-30 to R-CL-32.

## Trigger
Claude ends its turn asking something (`[NEEDS INPUT]` for background runs, a question in the last 300 characters otherwise, R-CL-23), or stops mid-step for 45 s on a desktop permission prompt (R-CL-22).

## Steps
1. → Within one poll the task moves to Waiting for you (top of the lane). The card shows the waiting LiveDot, "Asked N min ago", a shortened question, and **Respond** (primary). Permission prompt: the question reads "Approve the step in Claude".
2. → Home: the header count, Waiting tile and Waiting for you panel update. A warning toast "Claude needs an answer in ‹project›" with **Respond** (Q-036) stays until answered or closed (Q-025). Two or more questions merge into one toast, "Claude needs answers in ‹N› tasks", whose Respond opens Home at Waiting for you; the toast steps aside while any other toast shows and comes back after it (decided, Q-046; components/molecules/Toast.md). R-CL-25: the in-app notification is this warning toast (one surface, Q-025). Windows notification (SHOULD; only when turned on in Settings → Claude → Windows notifications and a Command Center tab is open, TR-002): title "Claude needs an answer", body "‹task title› · ‹project›"; clicking it focuses Command Center and does what Respond does; shown once per question (CR-012).
3. Juan presses Respond (card, Home panel, toast or notification).
   - **Desktop session** (decided, Q-003): opens the desktop app at the conversation (`claude://claude.ai/epitaxy/<local_id>`). Juan answers there. No process is started by Command Center (R-CL-32).
   - **Background run** (the only case with a reply box in the dashboard, Q-003): the drawer opens on the question with the reply box focused. Juan types and presses Send reply (Enter sends, Shift+Enter adds a line; Q-029). → `claude -p --resume <id>` runs in the same folder; toast "Reply sent. Claude is working again."
4. → New activity moves the task back to In progress (R-CL-22); the Waiting panel item disappears; its dots go away (they pulsed only for the first 5 s, Q-048).

## End state
The question is answered; the task is In progress again, then In review or Waiting again.

## Failures
| What fails | What Juan sees |
| --- | --- |
| Deep link fails: no handler is registered for `claude:` (the desktop app is not installed) or the opener process fails to start (TR-001). Command Center cannot see where the app lands, so a link that opens the app at an unexpected place triggers no fallback. | Fallback `claude --resume <id>` in a terminal, with the toast "Opened in a terminal because Claude desktop didn't respond" (R-CL-43). |
| Background reply fails to start | "Couldn't send your reply: ‹reason›"; the typed text stays in the box. |
| Session has no folder on record | "Can't resume this session: Command Center doesn't know which folder it ran in." (R-OS-34) |
| Claude answered in the desktop app but no new activity is detected yet | Task stays in Waiting until the next poll; no duplicate notification. |

## Acceptance criteria
1. Given a linked session asks a question, then within 3 s the card is in Waiting for you with the question and Respond, and Home shows it in Waiting for you.
2. Given the question is 2,000 characters long, then the drawer shows all of it (scrollable) and the card shows a shortened version (R-CL-24).
3. Given a desktop session, when Juan presses Respond, then the desktop app opens at that conversation and no `claude` process is started by Command Center.
4. Given a background session, when Juan sends a reply, then the same session id is resumed in the same folder and the task returns to In progress.
5. Given the question was answered, then no dot for it remains on any page.
6. Given a question arrives while Juan is on another page, then a toast and a notification appear once, not on every poll.
7. Given a second question arrives while the first is unanswered, then there is still one question toast, reading "Claude needs answers in 2 tasks" (Q-046).

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: Q-025, Q-029, Q-032, Q-036, Q-003.
