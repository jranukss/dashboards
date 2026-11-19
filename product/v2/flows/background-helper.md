# The background helper (v2)

Status: written 2026-11-18 for TR-035 item 5; updated 2026-11-19 for CR-V2-01 and CR-V2-05 (Q-062 B and Q-063 B assumed by the main thread, pending Juan). Requirements: R-APP-4, R-APP-5, R-APP-6, R-OS-42 (v2); ADR-020; tickets T20.01 to T20.04. Copy: C-HLP-*, C-SET-*. Non-blocking: Q-062 (one-time notice), Q-063 (quit and stop). TQ-019 (notifications while closed) is Juan's, planned A.

As Juan, I want Claude to keep working when I close Command Center, so that a long task is done or waiting for me when I come back.

## What Juan should know, and nothing more
The helper is invisible in daily use. Juan meets it in five places only: Settings → Machine, the one-time notice (Q-062), a stopped reason on a session, the rare full-window error or update banner, and the sidebar line C-HLP-20 while sessions work or wait *(assumed, pending Q-066)*.

## 1. Quitting and reopening
- Quitting (window close or Quit) never stops Claude and never shows a dialog (TQ-012 = B).
- While closed, nothing notifies (TQ-019, planned A).
- Opening the app again shows every task and session where Claude got to: finished turns are In review, requests are pending cards in Waiting for you, running chats keep streaming, a terminal shows what it printed meanwhile (up to 1 MB) (T20.04). There is no "while you were away" summary: the board, Home's Waiting for you and the sessions are that summary.
- After a reboot or log-out the helper is gone; sessions that were working or waiting show Stopped with C-HLP-11 on next open (sessions.md rule 17) and continue on the next message.
- **One-time notice** *(assumed, pending Q-062)*: the first time a session starts in the app, a closable Banner C-HLP-17 shows at the top of the page with Open Settings and Close. Once closed it never returns (v1 CR-004 rule for one-time notices).

## 2. Settings → Machine: the helper row
- Label C-HLP-1; state C-HLP-2; details C-HLP-3 with the button **Copy path** (copies the log path; toast "Copied path", v1); caption C-HLP-4. Button order: Stop background helper, Copy path.
- "Claude sessions working" counts sessions that are working or waiting on Juan, the same number the Stop confirm uses. Idle sessions are not counted.
- **Stop background helper** (C-HLP-5, secondary):
  - With one or more sessions working or waiting: the confirm (alertdialog, focus on Cancel) C-HLP-6, C-HLP-7, C-HLP-8.
  - With none: no confirm.
  - On Stop helper: every Claude process stops (sessions.md rule 17 decides which show a reason; pending requests get C-PERM-12); a fresh helper starts at once because the window needs one, so there is no "stopped" page or state (CR-V2-05); the button shows a busy state meanwhile; toast C-HLP-9; the row shows the new start time.
  - Cancel: nothing stops.
- Check again (v1) refreshes the row.

## 3. When the helper fails
| Case | What Juan sees |
| --- | --- |
| The helper restarts while the app is open (crash) | The reconnecting banner C-HLP-15 at the top; actions that save are disabled with C-CHAT-15 (v1 rule for the unreachable server); within about 3 s the board reloads. Sessions that were working or waiting show C-HLP-11 / C-CHAT-10 and continue on the next message. |
| It keeps stopping (more than 3 times in 60 s) | Full-window state C-HLP-13 with Try again and Copy log path. No restart loop. |
| It can't start | Full-window state C-HLP-12 with Try again and Copy log path. |
| The app can't tell whether a helper is running | Full-window state C-HLP-14 with Try again and Copy log path. A second helper is never started. |

Full-window states replace the whole app (no sidebar), because nothing in it works without the helper. Try again shows a busy state, and on success the app loads normally. A terminal pane that loses its helper shows C-TERM-3 until it reconnects.

## 4. Updating the app
- A new version with an idle helper: replaced silently at start (T20.03 AC 3).
- A new version with the helper busy: the update banner C-HLP-16 with **Restart now** (no Close: the condition still holds, CR-004). Restart now, with sessions working or waiting, opens the Stop confirm with its own title and button C-HLP-19 ("Restart the background helper?", Cancel, **Restart helper**; body C-HLP-7, focus on Cancel). With none working or waiting it restarts at once with no confirm (CR-V2-05). Either way the toast is C-HLP-9 and the banner goes away after the restart. Pending requests get C-PERM-13.
- *Proposed, for the tech lead:* when the busy helper becomes idle while the banner shows, the app replaces it silently and removes the banner, the same rule as at start, so two versions never run longer than needed.
- Installing or uninstalling stops the helper first; the data folder is kept (T20.03 AC 6, AC 7).
- **Quit and stop Claude** *(assumed, pending Q-063)*: one command in the app menu and in Settings → Machine that stops the helper and quits, with the Stop confirm (button "Stop and quit"). It is the way to replace the app on the Mac, where Stop background helper alone starts a fresh helper at once.

## Acceptance criteria
1. Given a chat streaming, when Juan quits, then no dialog appears, and when he reopens 5 s later the chat shows everything streamed meanwhile and keeps streaming.
2. Given a permission request raised while the app was closed, when Juan opens the app, then the task is in Waiting for you with the request line and answering continues the same turn.
3. Given the app is closed, then no notification appears for any session (negative; TQ-019 A).
4. Given two sessions working and one In review, then the Machine row reads "Running since ‹time› · 2 Claude sessions working".
5. Given Stop background helper with two sessions working, then the confirm reads "2 Claude sessions stop now. Their conversations are kept, and each one continues when you send it a message.", focus is on Cancel, and Cancel stops nothing (negative).
6. Given Stop helper confirmed, then both sessions show "Stopped when the background helper was stopped. Respond to continue.", the In review task is unchanged, a new start time shows, and the toast reads "Background helper restarted. 2 Claude sessions were stopped."
7. Given no session working or waiting, when Juan presses Stop background helper, then no confirm shows.
8. Given the helper dies 4 times within 60 s, then the full-window "The background helper keeps stopping" shows with the log path and Try again, and no further restart happens on its own (negative).
9. Given the first session started in v2, then the notice "Claude keeps working after you close Command Center…" shows once; after Close it never shows again (negative).
10. Given an update with a busy helper, then the banner "Command Center was updated…" with Restart now shows and has no Close.
11. Given the update banner and one session working, when Juan presses Restart now, then the confirm "Restart the background helper?" shows with Cancel focused and the button "Restart helper"; Cancel restarts nothing (negative).
12. Given the update banner and no session working or waiting, when Juan presses Restart now, then no confirm shows, the helper restarts, the toast "Background helper restarted." shows and the banner goes away.
13. Given Stop helper confirmed, then the app never shows a "helper stopped" page or state (negative); the Machine row shows a new start time within 5 s.
14. Given two sessions working, then the sidebar reads "Background helper: 2 working"; given none, the line is not shown (assumed, pending Q-066).

## Accessibility
The Machine row's state is text. The confirm is an `alertdialog`. Full-window states have one `h1` (the title), the reason as text, Try again focused on load, and the log path selectable. The reconnecting banner is announced politely once, not on every retry.

## Priority
Must: sections 1 to 4, except the one-time notice (Should, pending Q-062) and Quit and stop Claude (Should, pending Q-063).

Acceptance criterion for Quit and stop Claude (pending Q-063): given two sessions working, when Juan picks Quit and stop Claude and confirms "Stop and quit", then both sessions stop with C-HLP-10, the window closes, and no Command Center or `claude` process is left running (negative: no fresh helper starts).

## Open questions
Q-062, Q-063 (assumed B, pending Juan); Q-066 (sidebar line). TQ-019 (Juan's, planned A; if B, the notification copy is C-NOTE-1 and C-NOTE-2 unchanged).
