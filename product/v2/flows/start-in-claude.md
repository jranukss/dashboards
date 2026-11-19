# Start a task in Claude (v2)

Status: written 2026-11-18 for TR-035 item 1. Replaces `../../flows/start-task-with-claude.md` when v2 starts (that file stays as the v1 record). Requirements: R-CL-1, R-CL-2, R-CL-3 (v2), R-CL-6, R-CL-40, R-CL-54; tickets T16.04, T18.01. Copy: `../copy.md` (C-START-*).

## Trigger
Juan presses **Start in Claude** on a project task (card or drawer; Pending or any status, with no session yet), or **More options** in the drawer, or ticks "Start a Claude conversation for this task" in Add task, or uses the command bar "start ‹task› in Claude" (Q-020).

## Steps (one click)
1. Juan presses Start in Claude.
   → The app checks the folder (R-OS-10). Missing: C-START-19 with Change folder; the task stays Pending; no process starts (R-CL-6).
2. → A session starts in the background helper, in the project folder, with the task as Claude's first message (title, blank line, details; nothing cut), the project's permission mode and the default model (sessions.md rules 26 to 28). The button shows a busy state and ignores more presses until the session exists (no double start).
3. → The session's **chat opens** (where it opens: TR-036 item 1) with Juan's prompt as the first message, "Claude is working", and focus in the composer. The task moves to the top of In progress and its card shows "Starting Claude…", then the live activity (sessions.md rule 5).
4. → From here the task follows the session (sessions.md rules 5 to 9): Waiting for you when Claude needs Juan (flows/answer-claude.md), In review when it finishes.

## More options (the dialog)
Opens only from the drawer, for that one task (Q-001). Title C-START-3, description C-START-4, folder C-START-5 (read-only). Fields in this order:
1. **Prompt** (TextArea, C-START-6): prefilled with the title, a blank line and the details; editable. Start is disabled with "Write a prompt to start." while it is empty or only spaces.
2. **Permissions** (Segmented or radio group, C-START-7 to C-START-11): Ask, Accept edits, Auto, Plan, in that order. Preselected: the project's default (Accept edits, or Auto when the project turned it on). The caption under the group is the caption of the selected option. No "skip all permissions" (TQ-016 = A).
3. **Model** (Select, C-START-12): first option "Claude Code's default" *(assumed, pending Q-058)*, then the models Claude Code reports, falling back to Opus, Sonnet and Haiku (T16.06).
4. **Opens in** (Segmented, C-START-13 to C-START-16): Chat (preselected), Terminal, Don't open. Until the terminal view ships, Terminal is disabled with "Comes with the terminal view" (T16.04 scope).

Footer C-START-17. Every field starts from its default each time the dialog opens; nothing is remembered from the last start (as v1's More options). Cancel or Escape closes it and nothing starts.

Result per Opens in:
- **Chat**: as step 3.
- **Terminal**: Claude Code's own screen opens in the app on the same session, focus in the terminal.
- **Don't open** (the old "In the background", TQ-013 = A): nothing opens; the dialog closes back to the drawer; toast C-START-18 with Open. The card follows the session exactly as for Chat. Permission requests and questions come back as cards (no `[NEEDS INPUT]` marker, T18.01).

## Other triggers
- **Add task** with the checkbox ticked: the task is created, then exactly the one-click start runs (Chat). If the start fails, the task still exists, stays Pending and shows the reason in its drawer.
- **Command bar** "start ‹task› in Claude": Enter runs the one-click start (Claude only proposes, Q-020). Archived projects' tasks are not offered (SPEC).
- **General tasks** have no Start in Claude (v1); they use Talk to Claude about this (flows/project-and-general-sessions.md).

## End state
The task has one session (sessions.md rule 1), shows the Claude tag and one action (Open conversation, or Respond when waiting), and follows the session until Done.

## Failures
| What fails | What Juan sees |
| --- | --- |
| Folder missing or not a folder | C-START-19 with Change folder (inline in the drawer, toast elsewhere); task stays Pending; no process. |
| Claude Code not found | C-START-20 with a link to Settings → Machine; task stays Pending. |
| Claude Code older than the app needs | The start is tried; Settings → Machine already warns (C-SET-2). If it fails, C-START-21 with Claude's reason. |
| The process fails to start or exits at once | C-START-21 with the reason; the task stays Pending with Start in Claude (no half-made session left on it). |
| Background helper unreachable | Start in Claude is disabled with C-CHAT-15 as its reason (TR-024 pattern); the reconnecting banner shows (C-HLP-15). |
| Usage limit reached | The chat shows C-CHAT-7; the task goes to Waiting for you with that reason; nothing retries on its own (v1 §7). |
| Juan presses Start twice quickly | One session only. |

## Acceptance criteria
1. Given a Pending project task with details, when Juan presses Start in Claude, then a session starts in the project's folder, the chat opens with the title, a blank line and the details as Juan's first message, focus is in the composer, and the card is at the top of In progress.
2. Given More options, then the Permissions group offers exactly Ask, Accept edits, Auto and Plan with the project's default selected, and no "skip all permissions" (negative).
3. Given a project set to Auto, when More options opens, then Auto is preselected; given a project without it, then Accept edits is.
4. Given More options with an edited prompt, Plan and another model, when Juan presses Start in Claude, then the session runs with that prompt, Plan mode and that model, and the session header shows them.
5. Given Don't open, when Juan starts, then no chat or terminal opens, the toast "Claude started on “‹task›”." with Open shows, and the card moves to In progress and follows Claude.
6. Given a Don't open session asks for permission, then the card goes to Waiting for you with the request line, and Respond opens the session on that card.
7. Given More options is opened a second time after choosing Terminal and Plan, then it shows Chat and the project's default again (negative: nothing remembered).
8. Given the folder is missing, then the reason with Change folder shows, the task stays Pending and no `claude` process exists (negative).
9. Given a double click on Start in Claude, then exactly one session exists for the task (negative).
10. Given Add task with the checkbox ticked, then the task is created and its chat opens with the prompt.
11. Given a general task, then Start in Claude and More options are not offered (negative).
12. Given an empty prompt in More options, then Start in Claude is disabled and says "Write a prompt to start."

## Accessibility
More options is a Dialog (`role="dialog"`, labelled by its title, focus on the Prompt field, Escape closes, focus returns to More options). The Permissions and Opens in groups are radio groups with visible labels; each option's caption is linked with `aria-describedby`. Disabled controls keep their reason visible as text (TR-024). Opening the chat moves focus to the composer and announces nothing extra; the live line on the card is not live-announced.

## Priority
Must (one click, Chat, Don't open). Should: More options' model choice. Terminal option: Must once the terminal view ships (E17).

## Open questions
Q-058 (model default). Placement of the chat: TR-036 item 1 (designer).
