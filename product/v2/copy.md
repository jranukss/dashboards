# v2 copy: Claude sessions and the background helper

Every Juan-facing string that TR-035 asked for, plus the ones the rules in this folder need. One string, one ID, so engineers, the designer and testers quote the same text. `‹…›` is a value; *(n=1)* gives the singular. Times are 24-hour ("09:14"); a date is added when it is not today ("Nov 17 · 21:40"), as in v1. Voice: plain sentences, sentence case, buttons say what happens (design system README, CR-016).

Status: written 2026-11-18 for TR-035. Strings marked *assumed, pending Q-###* change if Juan answers otherwise.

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

## Chat view (TR-036 item 2 rows that carry words)
| ID | Where | Text |
| --- | --- | --- |
| C-CHAT-1 | Working indicator | Claude is working |
| C-CHAT-2 | Queued message tag · remove | Queued · Remove |
| C-CHAT-3 | Result line *(assumed, pending Q-064)* | Worked for ‹2 min 14 s› |
| C-CHAT-4 | Divider before earlier history | Earlier in this conversation |
| C-CHAT-5 | Error row, start or connection failure | Couldn't send: ‹reason›. [Try again] |
| C-CHAT-6 | Error row, Claude stopped mid-turn | Claude stopped with an error: ‹reason›. Send a message to continue. |
| C-CHAT-7 | Error row, usage limit | Claude stopped: ‹limit text from Claude›. It doesn't retry on its own. |
| C-CHAT-8 | Stopped by Stop | Stopped by you. Send a message to continue. |
| C-CHAT-9 | Stopped, helper stopped | Stopped when the background helper was stopped. Send a message to continue. |
| C-CHAT-10 | Stopped, helper restarted | Stopped because the background helper restarted. Send a message to continue. |
| C-CHAT-11 | Stopped, project archived (Q-038) | Stopped when the project was archived. Send a message to continue. |
| C-CHAT-12 | Composer placeholder | Message Claude |
| C-CHAT-13 | Composer hint (Q-029) | Enter sends · Shift+Enter for a new line |
| C-CHAT-14 | Composer buttons | Send · Stop |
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
| C-Q-1 | Question card submit · disabled reason | Send answers · Answer every question to send. |
| C-Q-2 | Free-text option | Other · Type your answer |
| C-Q-3 | Answered state | Answered |
| C-PLAN-1 | Plan card heading | Claude has a plan |
| C-PLAN-2 | Plan card buttons | Start with Accept edits · Start and ask before edits · Keep planning |
| C-PLAN-3 | Keep planning note | Tell Claude what to change (optional) |
| C-PLAN-4 | Answered states | Plan approved · Kept planning |
| C-ASK-1 | Card, board and Home question line, Bash | Run `‹command, first line›`? |
| C-ASK-2 | Same, Edit / Write | Edit ‹folder-relative path›? / Create ‹folder-relative path›? |
| C-ASK-3 | Same, WebFetch / WebSearch | Open ‹domain›? / Search the web for “‹query›”? |
| C-ASK-4 | Same, other tool | Use ‹tool label›? |
| C-ASK-5 | Same, plan | Approve Claude's plan? |
| C-ASK-6 | Same, question card | ‹first question› (+‹N› more when more than one) |
| C-ASK-7 | Same, more than one request pending | ‹oldest request's line› (+‹N› more) |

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
| C-NOTE-4 | While the app is closed (TQ-019) | none (planned A). If Juan answers B: C-NOTE-1 and C-NOTE-2 unchanged, shown by the helper. |

## Switching chat and terminal (TR-035 item 4)
| ID | Where | Text |
| --- | --- | --- |
| C-SW-1 | Confirm title | Stop Claude and switch to the terminal? / Stop Claude and switch to the chat? |
| C-SW-2 | Body, a turn is running | Claude is in the middle of a step. Switching stops it now. The conversation is kept, and you can ask Claude to continue. |
| C-SW-3 | Body, a request is waiting | Claude is waiting for your answer. Switching cancels the request; Claude asks again when it continues. |
| C-SW-4 | Buttons (focus on Cancel) | Cancel · Stop and switch |
| C-SW-5 | Switch failed | Couldn't switch: ‹reason›. The ‹chat / terminal› is still open. |

## Terminal pane (TR-036 item 7 rows that carry words)
| ID | Where | Text |
| --- | --- | --- |
| C-TERM-1 | Leaving the terminal hint | ‹key› moves focus out of the terminal (key chosen by the designer, TR-036 item 7) |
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
| C-SET-7 | Notifications row label · caption | Notifications · Shown while Command Center is open. After you quit it, nothing is shown; you see what happened when you open it again. |
| C-HIST-1 | Task history, cancelled desktop launch (T18.03) | Claude desktop launch cancelled: Claude now runs inside Command Center |
| C-HIST-2 | Task history, desktop session moved in (T18.03) | Conversation moved from Claude desktop. It continues here. |

## Background helper (TR-035 item 5)
| ID | Where | Text |
| --- | --- | --- |
| C-HLP-1 | Machine row label | Background helper |
| C-HLP-2 | Machine row state | Running since ‹09:14› · ‹n› Claude sessions working *(n=1: "1 Claude session working"; 0: "no Claude sessions working")* |
| C-HLP-3 | Machine row details | Process ‹pid› · Log: ‹log path› [Copy path] |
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
| C-HLP-17 | One-time notice, first session started *(assumed, pending Q-062)* | Claude keeps working after you close Command Center. You can stop it in Settings → Machine. [Open Settings] [Close] |
| C-HLP-18 | Quit and stop *(assumed, pending Q-063)* | Quit and stop Claude · confirm as C-HLP-6 to C-HLP-8 with the button "Stop and quit" |
