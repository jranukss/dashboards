# Start a task with Claude

Status: reviewed (Q-001, Q-002, Q-007 decided 2026-10-17). Requirements: R-CL-1 to R-CL-6, R-CL-10 to R-CL-12, R-CL-20 to R-CL-22, R-OS-24. R-CL-7 (branch choice) is LATER (decided, Q-002): Claude runs in the project folder as it is.

## Trigger
Juan presses **Start in Claude** on a project task card (Pending, no conversation) or in the task drawer, or **More options** in the drawer, or ticks "Start a Claude conversation for this task" in Add task, or uses the command bar ("start ‹task› in Claude", Q-020).

## Steps
1. Juan presses Start in Claude.
   → The app checks the project folder (R-OS-10). Missing: stop, show "Couldn't start Claude: ‹project›'s folder isn't on this machine any more" with Change folder; nothing else happens (R-CL-6).
2. → The app builds the prompt: title, a blank line, details (R-CL-2), capped below ~14,000 characters with a note when cut (R-OS-24).
3. → Default run (desktop app, R-CL-3a): opens `claude://code/new?q=…&folder=…`. The task moves to the top of In progress (R-CL-5 implies it left Pending) and the card shows "Opened in Claude desktop · confirm the folder and press send" (R-CL-4). Toast "Opening Claude desktop with this task. Press send there."
4. Juan confirms the folder and presses send in the desktop app.
   → Within one poll (3 s) the app links the first new desktop session record in that folder created after the launch and not linked elsewhere (R-CL-11), stores both ids on the task (R-CL-12), and the card's live line shows Claude's activity ("Editing calc.py · 1 min"). Claude tag and **Open conversation** appear.
5. → While Claude works the card stays In progress; when it asks, it moves to Waiting for you (flows/answer-claude.md); when it ends its turn without asking, it moves to In review with the final message (R-CL-22). A task that changes column on its own goes to the top (SPEC).

Alternative (decided, Q-001): **More options** in the task drawer → the dialog for that task (editable prompt, Runs in; screens/dialogs.md). "Claude desktop app" continues at step 3 with the edited prompt. "In the background": `claude -p --session-id <uuid>` in the folder with the project's permission mode (R-CL-40; Q-040, Q-041); linked at once by that id (R-CL-10); no desktop step. There is no header "Run task with Claude" button and no branch, worktree or pull request choice (decided, Q-001, Q-002).

## End state
The task is linked to one session, shows the Claude tag and one action (Open conversation, or Respond when waiting), and follows the session until Done (R-CL-26).

## Failures
| What fails | What Juan sees |
| --- | --- |
| Folder missing or not a folder | Inline/toast reason (R-OS-11 wording); task stays Pending; no deep link opened. |
| Desktop app not installed (no handler is registered for `claude:`, TR-001) | "Couldn't open Claude desktop. Run it in the background instead?" with the option. |
| The opener process fails to start (TR-001) | "Couldn't start Claude: ‹reason›" inline under the banner; the task stays Pending with Start in Claude. |
| The app opens but lands somewhere unexpected | Not detectable (the Windows opener reports nothing back, TR-001); no automatic fallback. The 2-minute "Not started yet?" line and Try again still apply (Q-024). |
| Juan never presses send | The launch never times out (decided, Q-024; replaces R-CL-5's 15-minute rule). After 2 minutes the card's live line reads "Not started yet? Press send in Claude desktop, or try again." and its action becomes **Try again**, which opens the deep link again. Giving up (decided, Q-043): moving the card out of In progress cancels the pending launch; no session is linked to it later, and the card shows Start in Claude again. |
| Two launches in the same folder at once | Each launch links the first unlinked record after its own launch time. There is no manual linking in v1 (Q-031: R-CL-13 is LATER), so ties are broken by launch order. |
| Claude CLI missing (background) | "Couldn't start Claude: the Claude CLI wasn't found. See Settings → Machine." with a link to Settings (sidebar, Q-007). |
| Server restarts mid-run | Links survive (R-CL-12); the card catches up on load (R-CL-20). |

## Acceptance criteria
1. Given a Pending project task with details, when Juan presses Start in Claude, then the desktop app opens with the title, a blank line and the details as the prompt, in the project's folder.
2. Given Juan pressed send in the desktop app, then within 5 s the card shows Claude's activity and the task stores both session ids.
3. Given the server restarts, then the card still follows the same session.
4. Given the folder no longer exists, when Juan presses Start in Claude, then no deep link opens and no process starts.
5. Given Juan never presses send, then the card stays In progress with the pending line, shows Try again after 2 minutes, and never goes back to Pending on its own (negative: no timeout).
6. Given a general task, then Start in Claude is not offered anywhere.
7. Given a task already linked, then Start in Claude is not shown; Open conversation is.
8. Given Juan picks In the background in More options, then the run starts in the project folder on its current state, with no branch or worktree created (negative; Q-002).

## Priority
Must.

## Questions (all decided 2026-10-17)
Decided: Q-001, Q-002, Q-007, Q-024, Q-040, Q-041, Q-043.
