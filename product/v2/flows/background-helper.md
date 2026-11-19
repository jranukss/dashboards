# The background helper (v2)

Status: written 2026-11-18 for TR-035 item 5; updated 2026-11-19 for CR-V2-01 and CR-V2-05, then for TR-037 and CR-V2-06 to CR-V2-08 with Juan's answers of 2026-11-19: TQ-019 = C (a tray icon like Orca's), TQ-022 = B (Windows: closing the window quits; macOS: the app stays in the menu bar and the Dock), Q-062 = A (no one-time notice), Q-063 = B (Quit and stop Claude, with a confirm). Requirements: R-APP-4, R-APP-5, R-APP-6, R-OS-42 (v2); ADR-020, ADR-021; tickets T20.01 to T20.10. Copy: C-HLP-*, C-SET-*, C-NOTE-4. Design: `handoff/v2/screens/tray-and-quit.md`. Assumed, pending Juan: DQ-014 (tray status row), DQ-015 (no confirm when nothing runs), DQ-017 (tray picture).

As Juan, I want Claude to keep working when I close Command Center, so that a long task is done or waiting for me when I come back.

## What Juan should know, and nothing more
The helper is invisible in daily use. Juan meets it in five places only: the tray icon and its menu while the app runs (section 5), Settings → Machine, a stopped reason on a session, the rare full-window error or update banner, and the sidebar line C-HLP-20 while sessions work or wait *(assumed, pending Q-066)*. There is no notice that Claude keeps working after close (Q-062 = A): closing and quitting say nothing.

## 1. Closing, quitting and reopening
There are three ways out (TQ-022 = B, Juan; ADR-021; Orca's defaults):

| What Juan does | Windows | macOS |
| --- | --- | --- |
| Closes the window (X, Alt+F4; red button, Cmd+W) | The app quits and the tray icon goes. Claude keeps working. Nothing alerts Juan until he opens the app again. | The window closes; the app keeps running in the menu bar and the Dock. The attention icon, the Dock badge and notifications (C-NOTE-4) keep working. |
| **Quit** (tray, app menu; Cmd+Q on macOS) | Same as closing the window. | The app quits and the menu bar icon goes. Claude keeps working. |
| **Quit and stop Claude** (tray, app menu, Settings → Machine) | Section 4a: confirm, stop every session, quit. | Same. |

- Closing the window and Quit never stop Claude and never show a dialog or a notice (TQ-012 = B, Q-062 = A).
- While the app is not running, nothing notifies. On macOS a closed window is not a stopped app: notifications follow C-NOTE-4.
- On macOS, Open Command Center, a Dock click, a notification click or a second launch with no window creates the window on the route Juan last had open.
- Opening the app again shows every task and session where Claude got to: finished turns are In review, requests are pending cards in Waiting for you, running chats keep streaming, a terminal shows what it printed meanwhile (up to 1 MB) (T20.04). There is no "while you were away" summary: the board, Home's Waiting for you and the sessions are that summary.
- After a reboot or log-out the helper is gone; sessions that were working or waiting show Stopped with C-HLP-11 on next open (sessions.md rule 17) and continue on the next message.
- No one-time notice (Q-062 = A). C-HLP-17 is removed.

## 2. Settings → Machine: the helper row
- Label C-HLP-1; state C-HLP-2; details C-HLP-3 with the button **Copy path** (copies the log path; toast "Copied path", v1); caption C-HLP-4. Button order: Stop background helper, **Quit and stop Claude** (C-HLP-26, secondary; section 4a), Copy path.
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

## 4a. Quit and stop Claude (Q-063 = B, Juan; CR-V2-07)
The one way to end everything: how Juan ends the day with nothing running, and how the app is replaced on the Mac, where Stop background helper alone starts a fresh helper at once.
- **Entry points:** the tray menu and the app menu ("Quit and stop Claude…", C-HLP-26), and the Settings → Machine button "Quit and stop Claude".
- **Nothing working or waiting:** no dialog; the helper stops and the app quits at once, without bringing a window forward *(DQ-015 A, assumed; Orca always asks, which would use the body "No Claude sessions are working. Command Center quits and stops the background helper.")*.
- **Sessions working or waiting:** from the tray or app menu the window comes forward first (restored if minimised; on macOS created on the last route if closed), then the confirm opens: `alertdialog`, focus on Cancel, Escape cancels; title, body and buttons C-HLP-18. The body counts sessions working or waiting (the C-HLP-2 count) and adds C-HLP-7's requests line when requests wait. If the count changes while the dialog is open, the body updates; the dialog never closes on its own.
- **Cancel:** nothing stops, nothing quits; focus returns to the Settings button, or stays in the window when the command came from the tray or menu.
- **Stop and quit:** the button shows a busy state; every Claude process stops; sessions that were working or waiting show C-HLP-10 next time (sessions.md rule 17; pending requests get C-PERM-12); the app quits; no fresh helper starts and no `claude` process is left.
- **A process will not stop** within the helper's limit (the tech lead sets it): the dialog stays, the button comes back, and the inline error C-HLP-29 shows. Stop and quit tries again; Cancel leaves the app running, with whatever did stop shown as stopped.
- Plain **Quit** never shows this dialog, with any number of sessions working (TQ-012 = B).

## 5. The tray icon (TQ-019 = C, Juan; ADR-021; CR-V2-06)
The icon exists only while the app runs: on Windows while the window is open (closing quits), on macOS also with the window closed.
- **Picture:** the `>_` tile *(DQ-017 A, assumed)*; images in `handoff/v2/tray/`.
- **Attention** (a dot: a shape change, not colour alone) shows while **anything waits for Juan**, or after **a turn finished while the window was not seen**:
  - Waiting: the same set and number as Home's header line (C-HOME-1: waiting tasks plus waiting sessions without a task, each once; archived projects excluded, Q-039). It clears when nothing waits any more (answered, stopped, or the task moved out of Waiting for you).
  - Finished, not seen: any turn of a non-archived session that ends while the window is minimised, behind another window, unfocused, or (macOS) closed. It clears when the window is shown and focused. A turn that finishes while the window is in front and focused never sets it.
  - Claude working alone never changes the icon (quiet by default). Finished turns are not counted anywhere in the tray; they only set the dot.
- **Tooltip:** C-HLP-22 while something waits, else C-HLP-23 while a finished turn is unseen, else C-HLP-21.
- **Menu**, the same on both platforms, top to bottom: the status row C-HLP-24 (disabled; only when it has text; waiting, then finished, then working, the first that applies) *(DQ-014 B, assumed; Orca has no status row)*, separator, **Open Command Center** (C-HLP-25, always enabled), separator, **Quit and stop Claude…** (C-HLP-26; on macOS with the tooltip C-HLP-28), **Quit** (C-HLP-27).
- **Clicks:** Windows: left click runs Open, right click shows the menu. macOS: a click shows the menu. Keyboard reach is the system's (Windows Win+B; macOS Ctrl+F8); nothing to build.
- **Open Command Center:** shows and focuses the window (restores it if minimised; on macOS creates it if closed), which clears the finished dot.
- **Dock badge (macOS):** the waiting number (C-HOME-1's count), "99+" above 99, nothing at 0. Windows has no taskbar badge.
- **App menu:** the same two commands with the same words, where the platform puts Quit. macOS: the Command Center menu, whose Quit the system labels "Quit Command Center" (Apple HIG, "The menu bar"). Windows: the File menu, labelled "Quit", not "Exit", so one command has one name.
- The tray is never the only place a thing shows: Home, the board, the sidebar and the session say the same.

## Acceptance criteria
1. Given a chat streaming, when Juan quits (Quit, or on Windows closes the window), then no dialog or notice appears, and when he reopens 5 s later the chat shows everything streamed meanwhile and keeps streaming.
2. Given a permission request raised while the app was closed, when Juan opens the app, then the task is in Waiting for you with the request line and answering continues the same turn.
3. Given the app is not running (Windows after the window closed, or after Quit), then no notification appears for any session (negative). Given macOS with the window closed and the app running, when a session asks for permission, then the notification C-NOTE-1 / C-NOTE-2 shows (Notifications On), and clicking it opens the window on that session's card.
4. Given two sessions working and one In review, then the Machine row reads "Running since ‹time› · 2 Claude sessions working".
5. Given Stop background helper with two sessions working, then the confirm reads "2 Claude sessions stop now. Their conversations are kept, and each one continues when you send it a message.", focus is on Cancel, and Cancel stops nothing (negative).
6. Given Stop helper confirmed, then both sessions show "Stopped when the background helper was stopped. Respond to continue.", the In review task is unchanged, a new start time shows, and the toast reads "Background helper restarted. 2 Claude sessions were stopped."
7. Given no session working or waiting, when Juan presses Stop background helper, then no confirm shows.
8. Given the helper dies 4 times within 60 s, then the full-window "The background helper keeps stopping" shows with the log path and Try again, and no further restart happens on its own (negative).
9. Given the first session started in v2, then no notice about the background helper or about closing shows anywhere (negative; Q-062 = A).
10. Given an update with a busy helper, then the banner "Command Center was updated…" with Restart now shows and has no Close.
11. Given the update banner and one session working, when Juan presses Restart now, then the confirm "Restart the background helper?" shows with Cancel focused and the button "Restart helper"; Cancel restarts nothing (negative).
12. Given the update banner and no session working or waiting, when Juan presses Restart now, then no confirm shows, the helper restarts, the toast "Background helper restarted." shows and the banner goes away.
13. Given Stop helper confirmed, then the app never shows a "helper stopped" page or state (negative); the Machine row shows a new start time within 5 s.
14. Given two sessions working, then the sidebar reads "Background helper: 2 working"; given none, the line is not shown (assumed, pending Q-066).
15. Given two sessions working and one request waiting, when Juan picks Quit and stop Claude… in the tray while the window is minimised, then the window is restored and the confirm "Quit and stop Claude?" shows "2 Claude sessions stop now, then Command Center quits…" plus the requests line, with focus on Cancel; Cancel stops nothing and the app keeps running (negative).
16. Given two sessions working, when Juan confirms Stop and quit, then both sessions show "Stopped when the background helper was stopped. Respond to continue." on next open, and no Command Center or `claude` process is left running (negative: no fresh helper starts).
17. Given no session working or waiting, when Juan picks Quit and stop Claude from any entry point, then no dialog shows and the app quits within 5 s with no helper left (assumed, DQ-015 A).
18. Given one session working, when Juan picks Quit in the tray or presses Cmd+Q, then no dialog shows, the app quits and the session keeps working (negative: Claude is not stopped).
19. Given Windows, when Juan closes the window, then the app quits, the tray icon disappears and the session keeps working; given macOS, when he closes the window, then the menu bar icon and the Dock icon stay.
20. Given two requests waiting, then the tray shows the attention image, the tooltip reads "Command Center · 2 waiting for you", the menu's first row reads "2 waiting for you" and is disabled, and on macOS the Dock badge reads 2; the number equals Home's header count.
21. Given the window is minimised, when a turn finishes, then the attention image shows and the tooltip reads "Command Center · Claude finished"; when Juan restores and focuses the window, the plain image returns. Given the window is in front and focused, when a turn finishes, then the icon does not change (negative).
22. Given only Claude working (nothing waits, nothing finished unseen), then the icon stays plain (negative) and the menu's first row reads "1 Claude session working".
23. Given nothing waits, finished unseen or works, then the menu has no status row and starts with Open Command Center.
24. Given 120 requests waiting on macOS, then the Dock badge reads "99+"; given 0, there is no badge.
25. Given Windows, when Juan left-clicks the tray icon, then the window shows and is focused; when he right-clicks it, the menu shows.
26. Given a Claude process that will not stop, when Juan confirms Stop and quit, then the dialog stays with "Couldn't stop everything. Try again." and the app does not quit (negative).

## Accessibility
The Machine row's state is text. The confirm is an `alertdialog`. Full-window states have one `h1` (the title), the reason as text, Try again focused on load, and the log path selectable. The reconnecting banner is announced politely once, not on every retry. The tray, its menu, tooltip and Dock badge are drawn by the system; attention is said in words (tooltip, menu row) as well as by the dot (WCAG 1.4.1), and the same counts are on Home. The Quit and stop Claude confirm is an `alertdialog` with focus on Cancel; the busy and error states are announced once.

## Priority
Must: sections 1 to 5 (the tray and Quit and stop Claude are Juan's choices of 2026-11-19). Could: the macOS tooltip C-HLP-28.

## Open questions
Q-066 (sidebar line, C assumed). DQ-014 (status row, B assumed), DQ-015 (no confirm when nothing runs, A assumed), DQ-017 (tray picture, A assumed). Answered: Q-062 = A, Q-063 = B, TQ-019 = C, TQ-022 = B (Juan, 2026-11-19).
