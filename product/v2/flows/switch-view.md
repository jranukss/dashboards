# Switch a session between chat and terminal (v2)

Status: written 2026-11-18 for TR-035 item 4 (the confirm); queued messages on Stop and switch added 2026-11-20 (TR-040 item 2). Requirements: R-CL-53; ticket T17.04. Copy: C-SW-*.

As Juan, I want to drop into Claude Code's own screen when the chat isn't enough (slash commands, its own pickers) and come back, so that I keep one conversation either way.

## Trigger
Juan picks the other side of the session header's **Chat | Terminal** switch.

## Steps
1. Nothing running and nothing waiting → the switch happens at once (step 3).
2. A turn is running, or a request is waiting → the confirm opens (alertdialog, focus on Cancel): title C-SW-1, body C-SW-2 (running) or C-SW-3 (waiting; when both, C-SW-3), plus C-SW-6 when messages are queued, buttons C-SW-4.
   - Cancel or Escape: nothing changes; focus returns to the switch.
   - Stop and switch: the turn is stopped (or the request cancelled). This is not shown as "Stopped by you" and does not move the task to Waiting for you, because Juan is still in the session; the task stays In progress until the new view's next turn ends. Queued messages turn Paused, like after Stop (TR-040 item 2; screens/session-view.md "Paused messages"); they show when Juan is back in the chat view, and a turn typed in the terminal does not send them (*assumed, pending Q-074*).
3. → The composer shows C-CHAT-17 and the switch is disabled until the other view is ready (normally under 5 s). The same conversation continues in the other view (same folder, mode and model). The session remembers the view (it reopens in it).
4. → Chat after Terminal: the chat shows the turns typed in the terminal, after the C-CHAT-4 divider where history starts. Terminal after Chat: Claude Code's own screen shows the conversation as it does on `--resume`.

## Rules
- Never two Claude processes on one conversation (R-CL-53).
- Read-only sessions (general conversations) switch too, and stay read-only.
- Archived project: the switch is disabled (sessions.md rule 22).
- The project's or task's status is never changed by the switch itself.

## Failures
| What fails | What Juan sees |
| --- | --- |
| The other view can't start | C-SW-5; the session stays in the view it was in, idle, and the next message continues there. |
| The old process won't exit | It is ended after 5 s (T17.04 AC 5); Juan sees only a slower switch. |

## Acceptance criteria
1. Given an idle chat, when Juan picks Terminal, then no confirm shows and Claude Code's screen opens on the same conversation.
2. Given a running turn, when Juan picks Terminal, then the confirm "Stop Claude and switch to the terminal?" shows with focus on Cancel; Cancel leaves the turn running (negative).
3. Given Stop and switch, then the turn stops, the terminal opens, and the task is not moved to Waiting for you and shows no "Stopped by you" (negative).
4. Given a pending permission card, then the confirm uses "Claude is waiting for your answer…".
5. Given Juan typed a turn in the terminal, when he switches to Chat, then that turn shows in the chat history.
6. Given a reload, then the session opens in the view it last used.
7. Given a running turn with two queued messages, when Juan picks Terminal, then the confirm also reads "Your 2 queued messages will be paused; they wait for you in the chat."; after Stop and switch and back to Chat, both show "Paused" and Claude got neither (negative).

## Accessibility
The switch is a two-option radio group (or Segmented) labelled "View". The confirm is an `alertdialog` labelled by its title and described by its body. While switching, the busy state is announced politely once ("Switching to the terminal").

## Priority
Must once the terminal view ships (E17).
