# Answer Claude in the app (v2)

Status: written 2026-11-18 for TR-035 items 3 and 4; updated 2026-11-19 for CR-V2-01 to CR-V2-03 (cards docked above the composer, DQ-011 A assumed, numbered DQ-007 before 2026-11-19; Home rows, Q-057 A assumed). Replaces `../../flows/answer-claude.md` when v2 starts. Requirements: R-CL-22 to R-CL-25, R-CL-30, R-CL-51; tickets T15.05, T15.06, T16.03, T18.01. Copy: `../copy.md` (C-PERM-*, C-Q-*, C-PLAN-*, C-ASK-*, C-TOAST-*, C-NOTE-*).

## Trigger
Claude, in any session the app runs, does one of:
- asks permission to use a tool (permission request);
- asks Juan one to four questions with options (question card);
- in Plan mode, asks to start on its plan (plan approval);
- ends its turn with a plain-text question (v1 R-CL-23).

## Steps
1. → The request is held in the background helper until Juan answers (R-CL-51); it survives the window closing and the app quitting (T20.04).
2. → A task's session moves the task to the top of Waiting for you with the question line (C-ASK-*). Home's header line (C-HOME-1), Waiting for you panel (C-HOME-2, row tag C-HOME-3) and Waiting tile update. A project session or general conversation appears in Home's Waiting for you too, tagged the same way, with its owner line C-HOME-4, and raises the same toast and notification *(Q-057 A, assumed)*; it never changes the Waiting tile, a board, the sidebar or a project card *(assumed, pending Q-065)*.
3. → Unless Juan is looking at that session (sessions.md rule 19): the warning toast C-TOAST-1 to C-TOAST-4 with **Respond** (merging, waiting and stepping aside as v1 Q-046, Q-050), and the OS notification C-NOTE-1 and C-NOTE-2 once per request when Settings → Notifications is on (v1 CR-012, TR-002). Clicking the notification brings Command Center forward and does what Respond does.
4. Juan presses **Respond** (card, drawer, Home row, toast or notification).
   → The session page opens with the pending cards docked above the composer, and focus on the **oldest card's heading** (not on Allow once, so a second Enter never approves anything; follows `handoff/v2/screens/session-page.md`). For a plain-text question, the session opens with the composer focused. A stopped session opens with the composer focused.
5. Juan answers on the card:
   - **Permission request:** Allow once; Always allow (only when Claude offers a rule; the caption C-PERM-6 says what is saved and where, and Claude Code saves it, not Command Center, R-DATA-2); Deny sends at once. The button C-PERM-11 "Tell Claude what to do instead" (a disclosure button, `aria-expanded`) shows the optional note field C-PERM-7; with text in it, Deny sends the note with the denial (CR-V2-01).
   - **Question card:** each question is single or multi-select as Claude asks, with "Other" for free text (C-Q-2). Send answers is disabled with C-Q-1 until every question has an answer; an "Other" with no text does not count as an answer.
   - **Plan approval:** the plan shows in full (markdown). Start with Accept edits (the session's mode becomes Accept edits), Start and ask before edits (mode becomes Ask), or Keep planning (stays in Plan). The button C-PLAN-5 "Tell Claude what to change" shows the optional note field C-PLAN-3, sent with Keep planning (CR-V2-01).
   - **Plain-text question:** Juan types in the composer and sends.
   → The card leaves the dock and its one-line receipt (C-PERM-8, C-Q-3, C-PLAN-4) stays in the chat history where the request was made. Claude continues; the task goes back to In progress with new activity; the Waiting item and its toast disappear; no dot remains (Q-048).
6. Answers in the terminal view: the terminal shows Claude Code's own prompt and Juan answers there; the card does not appear in the terminal. The task status follows the hooks (permission prompt → Waiting for you; T17.03).

## Rules
- A request is answered once. A second answer (another window, a double click) is refused quietly and the card shows the answer that won.
- If Claude withdraws a request (it was cancelled or the turn ended), the card shows C-PERM-9 and no answer can be sent.
- A request cancelled by Command Center gets the receipt that says why: helper stopped C-PERM-12, helper restarted C-PERM-13, switched view C-PERM-14, project archived C-PERM-15 (CR-V2-01). Each ends "Claude asks again when it continues."
- A request Command Center cannot read is denied for Juan and shows C-PERM-10 (T15.05).
- Questions and plan approval are never answered automatically, in any permission mode (T15.05).
- Changing the permission mode while a request is pending does not answer it (T16.06 exploration): the card stays until Juan answers.
- Tool text on cards is shown as plain text, with terminal colour codes and control characters removed (T15.05). Long commands wrap; Edit changes show the file path, and the old and new text when Claude sends them (each capped at 2,000 characters with "Show all" for the rest; design per TR-036 item 3).

## End state
Every request is answered or withdrawn; the task is In progress again, then In review or Waiting for you again.

## Failures
| What fails | What Juan sees |
| --- | --- |
| The helper is unreachable when Juan answers | The card's buttons are disabled with C-CHAT-15; the answer is not lost because nothing was sent; the card is answerable once reconnected. |
| The helper stopped or restarted with a request pending | The request is gone; the card shows C-PERM-9; the task shows C-HLP-10 or C-HLP-11; the next message continues and Claude asks again. |
| Juan switches view with a request pending | The switch asks first (C-SW-3). |
| The answer reaches Claude after it withdrew the request | C-PERM-9; nothing else happens. |

## Acceptance criteria
1. Given a task session asks to run `npm test`, then within 3 s the card is at the top of Waiting for you reading "Run `npm test`?" with Respond, and Home lists it once.
2. Given Juan is on another page, then one warning toast "Claude needs an answer in ‹project›" with Respond shows, and with notifications on, one OS notification "Claude needs an answer" whose body names the task, the project and the request line.
3. Given Juan presses Respond, then the session page opens with that card docked above the composer and focus on its heading "Claude wants to run a command"; pressing Enter again approves nothing (negative).
4. Given Allow once, then the command runs, the card reads "Allowed once", and the task returns to In progress.
5. Given Claude offered no rule, then Always allow is not shown (negative).
6. Given Deny with "Use pnpm", then Claude receives the denial with that note and the card reads "Denied: “Use pnpm”".
7. Given a question card with one single-select, one multi-select and an "Other" left empty, then Send answers stays disabled and says "Answer every question to send."; when the Other text is filled, then it is enabled.
8. Given a plan approval answered with Start with Accept edits, then the session's mode pill reads Accept edits and Claude starts on the plan.
9. Given a request was raised while the app was closed, when Juan opens the app, then the card is in Waiting for you and answering it continues the same turn (T20.04).
10. Given a request is answered in one window, then a second answer from another window changes nothing (negative).
11. Given Plan or Auto mode, then a question card still waits for Juan (negative: never auto-answered).
12. Given the request was answered, then no dot, toast or Waiting item for it remains anywhere.

## Accessibility
Each card is a `region` labelled by its heading. When a card appears in the session Juan is reading, it is announced once politely ("Claude wants to run a command"), not while he is typing in the composer. Buttons are at least 44 px tall. The question card's options are radio or checkbox groups with visible labels and descriptions linked by `aria-describedby`; the disabled Send answers keeps its reason as visible text. Answered and cancelled states are text, not only colour.

## Priority
Must.

## Open questions
Q-057 (project and general sessions on Home and toasts).
