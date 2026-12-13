# v2 rules: Claude sessions in the app

Status: written 2026-11-18 for TR-035 items 2 and 3; unblocked 2026-11-19 with the main thread's assumed answers to Q-055 to Q-064 (pending Juan, `../decisions.md`). Copy IDs (C-…) are in `copy.md`.

Sources: Juan's v2 decisions and TQ-009 to TQ-018 (`plan/v2/decisions.md`), v1 product decisions (`decisions.md`), `plan/v2/architecture.md` §4 and §5, `REQUIREMENTS.md` R-CL-*, planned changes in `plan/v2/traceability.md`.

## What a session is
A Claude session is one Claude Code conversation that Command Center runs, in the background helper, in one folder. Juan sees it as a chat or as Claude Code's own terminal screen; both are the same conversation (R-CL-53). It belongs to exactly one of:
- **a project task**: started by Start in Claude, More options, Add task's checkbox or the command bar;
- **a project**, with no task: started with **New session** on the project's Claude sessions tab (*Q-055 C, assumed*);
- **nothing** (a general conversation): read-only tools plus web search, in Command Center's conversations folder (R-CL-41). Both: a general task's conversation, and free-standing conversations under General conversations (*Q-056 A, assumed*).

As Juan, I want Claude to work inside Command Center, so that starting, watching and answering Claude happens in one window and keeps going when I close it.

## Rules
### Ownership and counts
1. **One session per task, for the task's whole life** (v1 R-CL-10, R-CL-12; TR-035 item 2 accepted). After a task has a session, Start in Claude is never shown again for it; Open conversation or Respond is (v1 card rule). There is no "new session for this task" and no Link or Unlink (Q-031: R-CL-13 to R-CL-15 stay LATER).
2. **The task follows what Juan sees.** If Juan runs `/clear` or `/resume` inside the terminal view and Claude Code moves to another conversation, the task follows the conversation now in that pane. (Product rule; the tech lead confirms it can be read from the hooks' `session_id`.)
3. Project sessions and general conversations never change a task, a board, a sidebar count, a project card, Due dates or Home's stat tiles (T16.05 AC 5; tiles *assumed, pending Q-065*). They do appear in Home's Waiting for you and Claude is working on, count in Home's header line and panel count, and raise toasts and notifications (*Q-057 A, assumed*; copy C-HOME-1 to C-HOME-4). Home's header count = Waiting for you panel count = waiting tasks + waiting sessions without a task, each session once (rule 11).
4. A general task's conversation keeps its v1 rules: read-only tools, no status change from the conversation (Q-022), and it moves with the task into a project (TQ-004).

### Status of a task with a session (TR-035 item 3)
5. Claude working (a turn running) → **In progress**, top of the lane, live activity line (v1 R-CL-22, unchanged).
6. A permission request, a question card or a plan approval pending → **Waiting for you** (accepted as built). The card's question line is C-ASK-1 to C-ASK-7, not "Allow Bash?" (changed from T15.05/T15.06).
7. A turn that ends with a question in its last 300 characters → **Waiting for you**; any other finished turn → **In review** with Claude's final message (v1 R-CL-23 kept unchanged; accepted as built). Juan settled R-CL-23 for v1, and nothing in v2 changes the reason for it: Claude still asks plain-text questions as well as question cards.
8. An error result → Waiting for you with C-CHAT-6 as the reason (TQ-006 A, v1).
9. A manual move sticks until Claude shows new activity (Q-004). Juan sending a message is new activity: a task in In review or Done goes back to In progress when Claude starts the next turn.
10. Archived projects: statuses still update, with no toast, notification or Home count (Q-039).
11. More than one request pending at once (subagents): each shows as its own card, oldest first; the task's question line is the oldest one plus "(+N more)" (C-ASK-7); Home counts the task once.

### Seeing it, closing it, stopping it
12. **Closing a view never stops Claude.** Closing the chat or terminal, or the drawer or page that holds it, leaves the session running exactly as if it had been started with Don't open (TQ-013 = A). This corrects the traceability line for R-CL-34 ("closing stops the process"), which would make Close and Stop the same thing.
13. **Stop** (composer, header menu, card while working, v1 R-CL-34) interrupts the current turn. The task goes to Waiting for you with "Stopped by you" (v1 wording; T18.01 AC 4). The conversation is kept; the next message continues it. Stop is shown only while Claude is working. Stop pauses the queue (Q-069 C, Juan): messages Juan had queued turn "Paused" and Claude does not start on them by itself. Juan sends, edits or removes each one, removes them all (Remove all, Q-073 B), or presses Resume to send them all in order. Any turn Juan starts in the chat lifts the pause (Q-070 A, Juan): a message from the message box or Send on one paused message starts a turn, and the other paused messages turn "Queued" and follow it in order, one per turn, after it ends normally. An error, a usage limit, a failed send, a crash, an archive and Stop and switch (TR-040) pause the queue the same way. Queued messages can be edited too; an open edit holds that message and the ones after it (Q-071 B, Juan). See screens/session-view.md, "Paused messages" and "Editing a queued message".
14. **Closing the window and Quit never stop Claude** (TQ-012 = B). No dialog and no notice (Q-062 = A). On Windows closing the window quits the app; on macOS the app stays in the menu bar and the Dock (TQ-022 = B). Only **Quit and stop Claude** stops sessions on the way out, after its confirm (Q-063 = B). See `flows/background-helper.md` sections 1, 4a and 5.
15. Behind the scenes a chat process closes after 10 minutes with nothing running and nothing waiting (R-CL-56). Juan sees nothing change: no status move, no message, no toast. The next message resumes it.
16. A session waiting on Juan keeps waiting for as long as it takes: neither the 10-minute close nor the helper's idle exit ends it (T20.04 AC 5). The helper's idle exit also waits while a paused message exists, an archived project's included, so paused messages are not lost to it (Q-072 A, Juan; TR-040 item 1; screens/session-view.md, "Paused messages").
17. **Only a session that was working or waiting can show a "Stopped" reason.** When the helper is stopped or restarts, sessions that were idle (finished turn, In review, Done) keep their status and show no reason; their next message simply resumes them. Sessions that were working or waiting go to Waiting for you with C-HLP-10 or C-HLP-11 (task) or show Stopped with C-CHAT-9 or C-CHAT-10 (project or general). This narrows T20.02 and T20.03, which move every live session.

### When to make noise
18. A session asking for Juan (rule 6 or 7) raises the v1 warning toast and, when turned on, the OS notification, once per request (v1 CR-012, Q-046, Q-050). Copy: C-TOAST-1 to C-TOAST-4, C-NOTE-1, C-NOTE-2.
19. **No toast and no OS notification for the session Juan is looking at**: when that session's chat or terminal is on screen and the window has focus, the card in the chat is the signal. Its status still changes on the board and Home. (Follows v1's general conversation rule: the reply toast shows only when the drawer is closed.)
20. While the app is not running, nothing notifies. While it runs, the tray icon shows attention when something waits or a turn finished unseen (TQ-019 = C; `flows/background-helper.md` section 5), and on macOS with the window closed the OS notifications continue (C-NOTE-4). On opening, the board, Home and each session show what happened (R-APP-4, T20.04).

### Archive, unarchive, delete
21. Archiving a project with sessions working or waiting: *assumed, pending Q-059*, every one of them stops, with the conversation kept (as v1 Q-008 did for background runs, now that every session is run by the app). The Archive dialog's v1 lines "‹N› background run(s) stop now…" and "‹N› conversation(s) in the Claude desktop app keep running there." become one line: "‹N› Claude sessions stop now; their conversations are kept." After unarchiving, the task shows Waiting for you with "Stopped when the project was archived. Respond to continue." (Q-038, CR-014).
22. An archived project's sessions open read-only: history shows; the composer is disabled with C-SES-11; no Start, Send, Stop, card answers, switch or New session (Q-014).
23. Deleting a task whose session is working or waiting stops that session (v1 delete-project rule for runs). Undo restores the task with its session link; the session then shows Stopped by you and continues on the next message. Deleting a project does the same for every session it owns; its dialog line becomes "‹N› Claude sessions stop."
24. Claude's own conversation files in `~/.claude` are never deleted or changed by Command Center (R-DATA-2).

### Defaults for a new session
25. Folder: the project's folder (R-OS-10); general: the conversations folder. A missing folder refuses the start with C-START-19 and starts no process (R-CL-6).
26. Permissions: the project's default, which is Accept edits, or Auto when the project's Context tab turns it on (Q-041, Q-045, renamed in `changes-to-v1.md`). Ask and Plan can be chosen per session in More options or the composer. Skipping all permissions was never offered (TQ-016 = A) until Juan reversed it on 2026-12-13 (Q-079 B): **Full access** is offered in the chat's permission picker, per session, never as the mode a session starts in (only there, Q-093 A: not in More options, not a project default); `../chat-parity/composer.md` CP-48. General conversations are read-only and show C-SES-10 instead of a mode choice.
27. Model: *assumed, pending Q-058*, Claude Code's own default, so a session behaves like Juan's terminal. The Settings "Claude model" stays scoped to the Assistant, the command bar and the calendar (Q-052).
28. Prompt for a task: title, a blank line, details (R-CL-2). Nothing is cut: the ~14,000-character cap existed only for desktop links (R-OS-24, removed with TQ-009).
29. Title: a task session shows the task's title, and editing it in the session header edits the task title (one name, one place to change it). A project session or general conversation takes the first line of the first message, up to 60 characters, cut at a word with "…", and Juan can rename it (T16.05). Before the first message it reads C-SES-7.

## States a session can be in (Juan's words)
| State | Task card / board | Project or general list (C-SES-1) | In the session |
| --- | --- | --- | --- |
| Starting (process starting, under 10 s) | In progress, "Starting Claude…" live line | Working | Claude is working |
| Working | In progress + activity | Working | Streaming, Stop shown |
| Waiting on a request | Waiting for you + C-ASK line | Waiting for you | Pending card(s) |
| Finished a turn | In review, or Waiting for you (rule 7) | Idle + last active | Result line, composer ready |
| Stopped (by you, helper, archive) | Waiting for you + reason | Stopped + reason | Stopped row, composer ready |
| Error | Waiting for you + C-CHAT-6 | Stopped + reason | Error row |
| Read-only (archived project) | as frozen, no actions | as frozen, no New session | History only, composer disabled |

## Acceptance criteria
1. Given a task with a session, when Juan opens its card, drawer or Home row, then Start in Claude appears nowhere for it and exactly one of Open conversation or Respond does.
2. Given a session raises a permission request for `npm test`, then within 3 s its task is at the top of Waiting for you with the line "Run `npm test`?", and Home's Waiting for you shows it once.
3. Given two requests pending in one task's session, then the session shows two cards oldest first, the card line ends "(+1 more)", and Home's Waiting count goes up by one, not two.
4. Given a turn ends with "Should I also update the tests?", then the task moves to Waiting for you; given it ends with "Done. All tests pass.", then it moves to In review with that text.
5. Given Claude is working and Juan closes the chat, then the turn keeps running and the card keeps showing its activity (negative: closing does not stop Claude).
6. Given Juan presses Stop while Claude works, then the turn ends, the task moves to Waiting for you with "Stopped by you", and the next message continues the same conversation.
7. Given a session finished its turn 11 minutes ago and its process closed, then its task is still In review and no message, toast or reason appeared (negative).
8. Given the helper is stopped while one session works and another is In review, then only the working one shows "Stopped when the background helper was stopped. Respond to continue."; the In review task stays In review with no reason (negative).
9. Given Juan is looking at a session's chat in the focused window when Claude asks, then no toast and no OS notification appear for it, and the board still shows Waiting for you.
10. Given the same request while Juan is on another page, then one warning toast and, when notifications are on, one OS notification appear, not one per refresh.
11. Given a project or general session works, waits or finishes, then no board, sidebar count, project card or Due dates entry changes (negative).
12. Given a 20,000-character task description, when Juan presses Start in Claude, then Claude's first message holds all of it.
13. Given a session in an archived project, then its history opens, and no control that sends to, answers, starts or stops Claude is enabled.
14. Given Juan renames a task's session in the session header, then the task's title on the card, the drawer and Due dates shows the new name.

## Priority
Must: rule 1, rules 3 to 29 (rule 21 with Q-059 A, assumed). Should: rule 2 (follow `/clear` in the terminal).

## Open questions
Q-055 to Q-061 (assumed by the main thread on 2026-11-19, pending Juan); Q-065 (Home's Waiting tile); Q-069 C, Q-070 A, Q-071 B, Q-072 A and Q-073 B answered by Juan (rules 13 and 16); Q-074 (a turn typed in the terminal does not lift the pause, A assumed).
