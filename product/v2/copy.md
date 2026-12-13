# v2 copy: Claude sessions and the background helper

Every Juan-facing string that TR-035 asked for, plus the ones the rules in this folder need. One string, one ID, so engineers, the designer and testers quote the same text. `‹…›` is a value; *(n=1)* gives the singular. Times are 24-hour ("09:14"); a date is added when it is not today ("Nov 17 · 21:40"), as in v1. Voice: plain sentences, sentence case, buttons say what happens (design system README, CR-016).

Status: written 2026-11-18 for TR-035; strings added 2026-11-19 for the ux-designer's CR-V2-01 to CR-V2-05 (marked "CR-V2-nn"); tray, quit and terminal-key strings added 2026-11-19 for CR-V2-06 to CR-V2-08 (TR-037; Juan's TQ-019 = C, TQ-022 = B, Q-062 = A, Q-063 = B, DQ-012); paused-message strings C-CHAT-24 to C-CHAT-30 written 2026-11-20 for TR-039 (Juan's Q-067 D, Q-069 C); C-CHAT-2, C-CHAT-26, C-CHAT-28 and C-CHAT-30 changed and C-CHAT-31 to C-CHAT-34 and C-SW-6 added the same day for Juan's Q-070 A, Q-071 B, Q-073 B and TR-040. An ID is never reused: a removed string keeps its row marked "Removed". Strings marked *assumed, pending Q-###* or *DQ-###* change if Juan answers otherwise.

## Start in Claude and More options (TR-035 item 1)
| ID | Where | Text |
| --- | --- | --- |
| C-START-1 | Card and drawer button | Start in Claude |
| C-START-2 | Drawer, next to Start | More options |
| C-START-3 | More options dialog title | Start ‹task title› in Claude |
| C-START-4 | Dialog description | Claude works in this folder and reads its CLAUDE.md first. |
| C-START-5 | Folder line (mono, read-only) | ‹folder path› |
| C-START-6 | Prompt label · caption | Prompt · Claude gets this as your first message. |
| C-START-7 | Permissions label | Permissions |
| C-START-8 | Option Ask · caption | Ask · Claude asks before it edits a file or runs a command. |
| C-START-9 | Option Accept edits · caption | Accept edits · Claude edits files in this folder without asking. It asks before anything else. |
| C-START-10 | Option Auto · caption | Auto · Claude edits and runs commands without asking, and checks each step for risk first. It asks when a step looks risky. |
| C-START-11 | Option Plan · caption | Plan · Claude only reads and plans. It shows you the plan before it changes anything. |
| C-START-12 | Model label · first option | Model · Claude Code's default (‹model name› when known) *(assumed, pending Q-058)* |
| C-START-13 | Opens in label | Opens in |
| C-START-14 | Option Chat · caption | Chat · Opens the conversation here, in Command Center. |
| C-START-15 | Option Terminal · caption | Terminal · Opens Claude Code's own screen here, in Command Center. |
| C-START-16 | Option Don't open · caption | Don't open · Claude starts without opening anything. The card follows it and moves to Waiting for you when Claude needs you. |
| C-START-17 | Dialog footer | Cancel · Start in Claude |
| C-START-18 | Toast after Don't open | Claude started on “‹task title›”. [Open] |
| C-START-19 | Error, folder missing (v1 R-CL-6, unchanged) | Couldn't start Claude: ‹project›'s folder isn't on this machine any more. [Change folder] |
| C-START-20 | Error, CLI missing | Couldn't start Claude: Claude Code wasn't found. See Settings → Machine. |
| C-START-21 | Error, any other reason | Couldn't start Claude: ‹reason› |
| C-START-22 | Add task checkbox (v1, unchanged) | Start a Claude conversation for this task |
| C-START-23 | More options, Start disabled reason | Write a prompt to start. |
| C-START-24 | Card live line while the process starts | Starting Claude… |
| C-START-25 | Terminal option disabled until E17 ships | Comes with the terminal view |

## Sessions: header, lists, states
| ID | Where | Text |
| --- | --- | --- |
| C-SES-1 | Session states (project and general lists) | Working · Waiting for you · Idle · Stopped |
| C-SES-2 | Idle meta | Last active ‹N› min ago / ‹N› h ago / ‹Nov 17› |
| C-SES-3 | Header menu items | Stop · Open folder · Close |
| C-SES-4 | Switch labels | Chat · Terminal |
| C-SES-5 | New project session button | New session |
| C-SES-6 | New general conversation button *(assumed, pending Q-056)* | New conversation |
| C-SES-7 | Untitled session until the first message | New session |
| C-SES-8 | Project session list, empty | No Claude sessions in this project yet. Start one to ask Claude about this folder without making a task. |
| C-SES-9 | Older sessions | Show older (‹N›) |
| C-SES-10 | Read-only mode pill (general conversations) | Read-only · Claude can read files and search the web. It can't change anything. |
| C-SES-11 | Archived project, composer | This project is archived. Unarchive it to continue. |
| C-SES-12 | Sidebar item, free-standing general conversations (CR-V2-01; Q-056 A, assumed) | General conversations |
| C-SES-13 | Project tab (CR-V2-04; Q-055 C, assumed) · its count, accessible name | Claude sessions · ‹n› (shown only when n > 0) · Claude sessions, ‹n› waiting for you |
| C-SES-14 | Line above a project's session list (CR-V2-04) | ‹n› waiting for you · ‹n› working (a part with 0 is left out; nothing when both are 0) |
| C-SES-15 | General conversations, empty (CR-V2-01) | No general conversations yet. Start one to ask Claude something without making a task. [New conversation] |
| C-SES-16 | General conversations page, line under the title (CR-V2-01) | Claude can read files and search the web here. It can't change anything. |
| C-SES-17 | General conversations list caption (CR-V2-01) | Conversations of general tasks are on their cards. |
| C-SES-18 | Drawer, general task conversation line (CR-V2-04) | Claude can read files and search the web. It can't change anything. |

## Chat view (TR-036 item 2 rows that carry words)
| ID | Where | Text |
| --- | --- | --- |
| C-CHAT-1 | Working indicator | Claude is working |
| C-CHAT-2 | Queued message tag · buttons (Edit added by Q-071 B, Juan) · accessible name of the row's group | Queued · Edit · Remove · Queued: ‹first 60 characters of the message›… |
| C-CHAT-3 | Result line *(assumed, pending Q-064)* | Worked for ‹2 min 14 s› |
| C-CHAT-4 | Divider before earlier history | Earlier in this conversation |
| C-CHAT-5 | Error row, start or connection failure | Couldn't send: ‹reason›. [Try again] |
| C-CHAT-6 | Error row, Claude stopped mid-turn | Claude stopped with an error: ‹reason›. Send a message to continue. |
| C-CHAT-7 | Usage limit, now on Orca's docked usage-limit card (`../chat-parity/usage-mcp-session.md` CP-74). Messages still queued turn Paused under C-CHAT-26. *Changed 2026-12-13: Q-082 B (auto-continue at the reset) makes "It doesn't retry on its own" untrue, so that sentence is removed; the card's reset line is Orca's ("Command Center will continue this chat at ‹time›" or "You can continue at ‹time›.").* | Claude stopped: ‹limit text from Claude›. |
| C-CHAT-8 | Stopped by Stop | Stopped by you. Send a message to continue. |
| C-CHAT-9 | Stopped, helper stopped | Stopped when the background helper was stopped. Send a message to continue. |
| C-CHAT-10 | Stopped, helper restarted | Stopped because the background helper restarted. Send a message to continue. |
| C-CHAT-11 | Stopped, project archived (Q-038) | Stopped when the project was archived. Send a message to continue. |
| C-CHAT-12 | Composer placeholder | Message Claude |
| C-CHAT-13 | Composer hint (Q-029) | Enter sends · Shift+Enter for a new line |
| C-CHAT-14 | Composer buttons | Send (idle) · Stop and Queue message (while Claude works, CR-V2-01) |
| C-CHAT-19 | Composer hint while Claude works (CR-V2-01) | Enter queues your message · Stop interrupts Claude |
| C-CHAT-20 | Composer hint while a request waits (CR-V2-01) | Answer the request above first, or your message waits in the queue. *(n>1: "Answer the requests above first, or your message waits in the queue.")* |
| C-CHAT-21 | Last log line while a request waits (CR-V2-01) | Waiting for you |
| C-CHAT-22 | Last log line while Claude works (CR-V2-01) | Claude is working · ‹activity› ‹elapsed› |
| C-CHAT-23 | Log control when Juan has scrolled up and new text arrives | New messages |
| C-CHAT-24 | Tag on a paused message, one Claude never took (TR-039; Q-067 D, Juan; replaces "Queued" on that row; was "Not sent" in the first draft) | Paused |
| C-CHAT-25 | Buttons on a paused row (Q-067 D, Juan) · accessible name of the row's group | Send · Edit · Remove · Paused: ‹first 60 characters of the message›… |
| C-CHAT-26 | Line above the paused rows, Resume and Remove all at its end; announced once when the queue pauses (Q-069 C; reworded for Q-070 A, Juan: Juan's next message also sends them) | Claude hasn't read this message yet. It goes after your next message, or press Resume. *(n>1: "Claude hasn't read these ‹n› messages yet. They go in order after your next message, or press Resume.")* |
| C-CHAT-27 | Resume button · its accessible name (Q-069 C, Juan) | Resume · Resume: send the paused message *(n>1: "Resume: send ‹n› paused messages in order")* |
| C-CHAT-28 | Paused or queued row while being edited (queued rows: Q-071 B, Juan): label · edit box accessible name · buttons · key hint (the box's accessible description) | Editing message · Edit paused message / Edit queued message · Save · Cancel · Enter saves · Shift+Enter for a new line · Esc cancels |
| C-CHAT-29 | Under a paused message whose own send failed; announced once | Couldn't send: ‹reason›. Press Send to try again. |
| C-CHAT-30 | Reason on Resume, Remove all and other rows' Edit while a row is being edited | Save or cancel your edit first. |
| C-CHAT-31 | Remove all button, after Resume on the paused line · its accessible name (Q-073 B, Juan; Orca's "Clear all", named Remove like the row button) | Remove all · Remove all: remove the paused message *(n>1: "Remove all: remove ‹n› paused messages")* |
| C-CHAT-32 | Announced once after Remove all (polite; not shown) | Removed the paused message. *(n>1: "Removed ‹n› paused messages.")* |
| C-CHAT-33 | Edit pressed on a queued message Claude has just taken; announced once and shown for 5 s beside the queue | Claude already has this message. |
| C-CHAT-34 | Announced once when a turn Juan starts lifts the pause (Q-070 A, Juan; not after Resume; not shown) | Your paused message goes to Claude after this turn. *(n>1: "Your paused messages go to Claude after this turn.")* |
| C-CHAT-15 | Composer disabled, helper unreachable | Can't send right now: Command Center is reconnecting to its background helper. |
| C-CHAT-16 | Composer disabled, folder missing | Can't send: ‹project›'s folder isn't on this machine any more. |
| C-CHAT-17 | Composer disabled, switching | Switching to the ‹terminal / chat›… |
| C-CHAT-18 | Transcript gone (v1 wording) | Can't show earlier messages: this conversation's transcript is gone. New messages start a fresh conversation. |

## Permission, question and plan cards (TR-035 item 4)
| ID | Where | Text |
| --- | --- | --- |
| C-PERM-1 | Card heading, Bash | Claude wants to run a command |
| C-PERM-2 | Card heading, Edit / Write | Claude wants to edit a file / Claude wants to create a file |
| C-PERM-3 | Card heading, WebFetch / WebSearch | Claude wants to open a web page / Claude wants to search the web |
| C-PERM-4 | Card heading, any other tool | Claude wants to use ‹tool label› |
| C-PERM-5 | Card buttons | Allow once · Always allow · Deny |
| C-PERM-6 | Always allow caption (only when Claude offers a rule) | ‹rule› · saved in ‹this folder's local Claude settings / this folder's shared Claude settings / your Claude settings for every project / this session only› |
| C-PERM-7 | Deny note field label · button | Tell Claude what to do instead (optional) · Deny |
| C-PERM-8 | Answered states | Allowed once · Always allowed: ‹rule› · Denied · Denied: “‹note›” |
| C-PERM-9 | Cancelled state | Claude no longer needs this. |
| C-PERM-10 | Request Command Center can't read | Command Center couldn't read this request, so it told Claude no. |
| C-PERM-11 | Deny note toggle, a button that shows the note field (CR-V2-01) | Tell Claude what to do instead |
| C-PERM-12 | Cancelled receipt, helper stopped (CR-V2-01) | Cancelled when the background helper stopped. Claude asks again when it continues. |
| C-PERM-13 | Cancelled receipt, helper restarted | Cancelled because the background helper restarted. Claude asks again when it continues. |
| C-PERM-14 | Cancelled receipt, switched view | Cancelled when you switched to the ‹terminal / chat›. Claude asks again when it continues. |
| C-PERM-15 | Cancelled receipt, project archived (Q-059 A, assumed) | Cancelled when the project was archived. Claude asks again when it continues. |
| C-Q-0 | Question card heading (CR-V2-01) | Claude has a question *(n>1: "Claude has ‹n› questions")* |
| C-Q-1 | Question card submit · disabled reason | Send answers · Answer every question to send. |
| C-Q-2 | Free-text option | Other · Type your answer |
| C-Q-3 | Answered state | Answered |
| C-PLAN-1 | Plan card heading | Claude has a plan |
| C-PLAN-2 | Plan card buttons | Start with Accept edits · Start and ask before edits · Keep planning |
| C-PLAN-3 | Keep planning note | Tell Claude what to change (optional) |
| C-PLAN-4 | Answered states | Plan approved · Kept planning |
| C-PLAN-5 | Keep planning note toggle, a button that shows the note field (CR-V2-01) | Tell Claude what to change |
| C-ASK-1 | Card, board and Home question line, Bash | Run `‹command, first line›`? |
| C-ASK-2 | Same, Edit / Write | Edit ‹folder-relative path›? / Create ‹folder-relative path›? |
| C-ASK-3 | Same, WebFetch / WebSearch | Open ‹domain›? / Search the web for “‹query›”? |
| C-ASK-4 | Same, other tool | Use ‹tool label›? |
| C-ASK-5 | Same, plan | Approve Claude's plan? |
| C-ASK-6 | Same, question card | ‹first question› (+‹N› more when more than one) |
| C-ASK-7 | Same, more than one request pending | ‹oldest request's line› (+‹N› more) |

## Home (CR-V2-03; Q-057 A, assumed)
| ID | Where | Text |
| --- | --- | --- |
| C-HOME-1 | Header meta line, replaces v1 "Claude has N question(s) for you" | Claude is waiting for you in ‹n› sessions *(n=1: "1 session")*; 0: "Nothing needs you right now" (v1, unchanged) |
| C-HOME-2 | Waiting for you panel count, replaces "N question(s)" | ‹n› waiting; 0: "Nothing needs you" (v1, unchanged) |
| C-HOME-3 | Row tag | Permission (permission request or plan approval) · Question (question card, or a turn that ended with a question) · Stopped (stopped or error reason) |
| C-HOME-4 | Row owner line for a session without a task | ‹project› · Claude session / General conversation |

## Toasts and notifications (TR-035 item 4)
v1 already has one toast for "Claude needs you" (Q-046, Q-050) and permission requests used it in v1 ("Approve the step in Claude"). v2 keeps that one toast for permission requests, questions and plan approval, so merging still works.

| ID | Where | Text |
| --- | --- | --- |
| C-TOAST-1 | Warning toast, task (v1 unchanged) | Claude needs an answer in ‹project› [Respond] |
| C-TOAST-2 | Warning toast, project session *(assumed, pending Q-057)* | Claude needs an answer in ‹project› · ‹session title› [Respond] |
| C-TOAST-3 | Warning toast, general task or conversation | Claude needs an answer in “‹title›” [Respond] |
| C-TOAST-4 | Merged (v1 Q-046, unchanged) | Claude needs answers in ‹N› tasks [Respond] → in v2 "in ‹N› places" when any of them is not a task |
| C-TOAST-5 | Finished (v1 unchanged) | Claude finished “‹task›”. It is ready for review. [Open] |
| C-TOAST-6 | Stop sent | Stopped Claude on “‹title›”. |
| C-NOTE-1 | OS notification title (v1 CR-012) | Claude needs an answer |
| C-NOTE-2 | OS notification body | ‹task or session title› · ‹project or "General"› — ‹question line from C-ASK-*› |
| C-NOTE-3 | OS notification, finished (v1) | Claude finished · ‹task title› · ‹project› |
| C-NOTE-4 | When the window is closed (TQ-019 = C, TQ-022 = B) | **macOS** (the app keeps running with no window): C-NOTE-1 to C-NOTE-3 unchanged, by the same rules as with a window (Notifications setting, once per request); clicking one opens the window on that session, on its oldest card when one waits. **Windows** (closing the window quits the app): none until the app is opened again. |

## Switching chat and terminal (TR-035 item 4)
| ID | Where | Text |
| --- | --- | --- |
| C-SW-1 | Confirm title | Stop Claude and switch to the terminal? / Stop Claude and switch to the chat? |
| C-SW-2 | Body, a turn is running | Claude is in the middle of a step. Switching stops it now. The conversation is kept, and you can ask Claude to continue. |
| C-SW-3 | Body, a request is waiting | Claude is waiting for your answer. Switching cancels the request; Claude asks again when it continues. |
| C-SW-6 | Extra body line, only when messages are queued (TR-040 item 2) | Your queued message will be paused; it waits for you in the chat. *(n>1: "Your ‹n› queued messages will be paused; they wait for you in the chat.")* |
| C-SW-4 | Buttons (focus on Cancel) | Cancel · Stop and switch |
| C-SW-5 | Switch failed | Couldn't switch: ‹reason›. The ‹chat / terminal› is still open. |

## Terminal pane (TR-036 item 7 rows that carry words)
| ID | Where | Text |
| --- | --- | --- |
| C-TERM-1 | Leaving the terminal hint, shown in the pane's bar (DQ-012, Juan; CR-V2-08) | Windows: Ctrl+] or Ctrl+[ moves focus out of the terminal · macOS: Cmd+] or Cmd+[ moves focus out of the terminal. The bracket labels follow the keyboard layout (the keys are matched by position, architecture §5.6). |
| C-TERM-4 | Terminal accessible name (CR-V2-08) | Terminal input and output |
| C-TERM-5 | Terminal accessible description (CR-V2-08) | Windows: Press Control plus right bracket or Control plus left bracket to leave. · macOS: Press Command plus right bracket or Command plus left bracket to leave. |
| C-TERM-2 | Claude exited | Claude Code exited. Start again continues this conversation. [Start again] |
| C-TERM-3 | Reconnecting | Reconnecting to Claude… |

## Settings and data (TR-035 item 4)
| ID | Where | Text |
| --- | --- | --- |
| C-SET-1 | Machine, Claude Code row, OK | Claude Code ‹version› |
| C-SET-2 | Machine, Claude Code row, too old | Claude Code ‹version› is older than this app needs (‹min› or newer). Update Claude Code, then press Check again. |
| C-SET-3 | Machine, data folder row, after the copy | Copied from ‹v1 path› on ‹Nov 18, 2026›. That folder was not changed. |
| C-SET-4 | Machine, data folder row, copy failed (T14.04 AC 6) | Couldn't copy the v1 data from ‹path›: ‹reason›. Command Center started empty; the v1 folder was not changed. |
| C-SET-5 | Claude section, permissions row | New sessions start in Accept edits. Projects set to Auto: ‹list›. / No project starts in Auto. |
| C-SET-6 | Context tab toggle (replaces "Allow commands") | Start Claude in Auto mode · Claude edits and runs commands without asking, checking each step for risk. Use it only for folders you trust. |
| C-SET-7 | Notifications row label · caption | Notifications · Shown while Command Center is running (on a Mac, also with its window closed). After you quit it, nothing is shown; you see what happened when you open it again. |
| C-HIST-1 | Task history, cancelled desktop launch (T18.03) | Claude desktop launch cancelled: Claude now runs inside Command Center |
| C-HIST-2 | Task history, desktop session moved in (T18.03) | Conversation moved from Claude desktop. It continues here. |

## Background helper (TR-035 item 5)
| ID | Where | Text |
| --- | --- | --- |
| C-HLP-1 | Machine row label | Background helper |
| C-HLP-2 | Machine row state | Running since ‹09:14› · ‹n› Claude sessions working *(n=1: "1 Claude session working"; 0: "no Claude sessions working")* |
| C-HLP-3 | Machine row details · button · toast (CR-V2-01) | Process ‹pid› · Log: ‹log path› · button **Copy path** · toast "Copied path" (v1) |
| C-HLP-4 | Machine row caption | Keeps Claude working after you close Command Center. It stops by itself 10 minutes after the last Claude session finishes. |
| C-HLP-5 | Button | Stop background helper |
| C-HLP-6 | Confirm title | Stop the background helper? |
| C-HLP-7 | Confirm body | ‹n› Claude sessions stop now. Their conversations are kept, and each one continues when you send it a message. *(n=1: "1 Claude session stops now.")* Extra line when requests wait: ‹k› requests waiting for your answer are cancelled; Claude asks again when it continues. |
| C-HLP-8 | Confirm buttons (focus on Cancel) | Cancel · Stop helper |
| C-HLP-9 | Toast after stop | Background helper restarted. ‹n› Claude sessions were stopped. *(0: "Background helper restarted.")* |
| C-HLP-10 | Card and drawer reason, helper stopped | Stopped when the background helper was stopped. Respond to continue. |
| C-HLP-11 | Card and drawer reason, helper restarted | Stopped because the background helper restarted. Respond to continue. |
| C-HLP-12 | Full window, couldn't start · body · buttons | Command Center couldn't start its background helper · ‹reason›. Details are in ‹log path›. · Try again · Copy log path |
| C-HLP-13 | Full window, keeps stopping · body · buttons | The background helper keeps stopping · It stopped 3 times in a minute, so Command Center stopped restarting it. Details are in ‹log path›. · Try again · Copy log path |
| C-HLP-14 | Full window, can't tell · body · buttons | Command Center can't reach its background helper · ‹reason›. Command Center didn't start a second one, so nothing runs twice. Details are in ‹log path›. · Try again · Copy log path |
| C-HLP-15 | Banner while reconnecting (replaces v1 "Can't reach Command Center's server…") | Reconnecting to the background helper… Showing the last data loaded at ‹14:02›. |
| C-HLP-16 | Update banner (no Close) · button | Command Center was updated. Restart the background helper to finish; Claude is still working in ‹n› sessions on the old version. · Restart now |
| C-HLP-17 | **Removed** (Q-062 = A, Juan 2026-11-19): no one-time notice. ID not reused. | none |
| C-HLP-18 | Quit and stop Claude confirm (Q-063 = B, Juan; CR-V2-07) · title · body · buttons (focus on Cancel) | Quit and stop Claude? · ‹n› Claude sessions stop now, then Command Center quits. Their conversations are kept, and each one continues when you send it a message. *(n=1: "1 Claude session stops now, then Command Center quits. Its conversation is kept, and it continues when you send it a message.")* Extra line when requests wait: C-HLP-7's line. · Cancel · Stop and quit |
| C-HLP-19 | Restart now confirm title · buttons (CR-V2-05; body C-HLP-7) | Restart the background helper? · Cancel · Restart helper |
| C-HLP-20 | Sidebar status line *(assumed, pending Q-066)* | Background helper: ‹n› working (shown only while n > 0; n = sessions working or waiting, as C-HLP-2) |
| C-HLP-21 | Tray tooltip, rest (CR-V2-06) | Command Center |
| C-HLP-22 | Tray tooltip, something waits | Command Center · ‹n› waiting for you *(n = Home's header count, C-HOME-1)* |
| C-HLP-23 | Tray tooltip, a turn finished while the window was not seen | Command Center · Claude finished |
| C-HLP-24 | Tray menu status row, disabled, first row, only when it has text; the first that applies wins *(DQ-014 B, assumed)* | ‹n› waiting for you · Claude finished · ‹n› Claude sessions working *(n=1: "1 Claude session working"; n as C-HLP-2)* |
| C-HLP-25 | Tray menu item | Open Command Center |
| C-HLP-26 | Quit and stop Claude: tray menu and app menu item · Settings → Machine button | Quit and stop Claude… · Quit and stop Claude |
| C-HLP-27 | Tray menu and app menu item | Quit (the macOS app menu shows the system's "Quit Command Center") |
| C-HLP-28 | macOS tooltip on the tray menu's Quit and stop Claude… | Also stops every Claude session. Quit alone leaves them working. |
| C-HLP-29 | Quit and stop Claude confirm, a Claude process would not stop (inline error; button back) | Couldn't stop everything. Try again. |
