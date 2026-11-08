# Install and remove the Claude Code hooks

Status: reviewed (Q-042 decided 2026-10-17: B, install automatically on first run; revised 2026-11-08 for TR-027). Requirements: R-CL-27, R-CL-20 (polling), R-DATA-2 (exception below), R-RUN-2 (exception below), R-OS-1, R-OS-60.

## Why
Hooks let Claude Code tell Command Center the moment a session starts, stops, asks something or gets a prompt (`SessionStart`, `Stop`, `Notification`, `UserPromptSubmit`), so cards move instantly and session linking is exact. Polling every 3 seconds stays as the fallback in every case.

What the hooks reach (spike T12.02, R-CL-27): every Claude Code session on the computer, in a terminal and in the Claude desktop app's Code tab (which fires `SessionStart`, `UserPromptSubmit` and `Stop`). Only sessions linked to a task change anything; events from other sessions are ignored. "Asks" covers two cases: a question at the end of a turn arrives with `Stop` and is detected as today (R-CL-23); a request for approval arrives as a `Notification` whose type is `permission_prompt`, the only Notification type confirmed so far and the only one that means "Approve the step in Claude". Any other Notification type only makes the next check happen at once.

## Written exceptions this decision needs
- **R-DATA-2** ("never write to Claude's files") gets one exception: Command Center may add and remove **its own hook entries** in Claude Code's user settings file, `<Claude CLI home>/settings.json` (`CLAUDE_CONFIG_DIR` or `~/.claude`, R-OS-1). Nothing else in that file, and no other file under Claude's folders, is ever written.
- **R-RUN-2** refuses state-changing requests with no `Origin`; hook calls come from a local command, not a page. The hook endpoint is the one exception: it accepts only requests to 127.0.0.1 that carry the per-install secret (below), and it can only report session events, never change tasks directly.

## How Command Center's entries are identified
- Each entry Command Center adds runs one command: Command Center's own hook script, at a fixed path inside the app's `data/` folder, followed by the marker argument `--command-center-hook`. An entry is Command Center's **only if its command contains that marker**. Entries without it are never read for changes, edited, reordered or removed.
- The script sends the event to `http://127.0.0.1:<port>/api/hooks` with a secret token generated at install time and stored in `data/`. The script reads it from there, so the secret never appears in Claude's settings file.
- The script must never slow down or break a Claude session: it exits successfully within 1 second whether or not Command Center is running, writes nothing to stdout that Claude would treat as hook output, and ignores every error.

## First run
1. Trigger: Command Center starts with no hooks record in its data (a fresh install, or data from before this feature). Juan does nothing. A record saying Juan removed the hooks counts as a record: nothing is installed (Q-044).
2. → Command Center reads `settings.json`.
   - **File exists and is valid JSON**: it keeps every existing key and every existing hook untouched, appends its own entries to each of the four events' lists, and writes the file back atomically (temp file plus rename, R-OS-60), keeping the original formatting style (indentation) where possible. Before writing, it copies the original file to `data/backups/claude-settings-<date>.json`.
   - **File missing**: it creates the file containing only `{ "hooks": { … its entries … } }`.
   - **Entries with the marker already exist** (reinstall, port changed): they are replaced in place, never duplicated.
3. → Home shows a one-time neutral Banner: "**Command Center added its hooks to Claude Code.** Tasks now update the moment Claude starts, stops or asks. Your own hooks were not changed." with **Open Settings** (opens Settings → Claude) and a Close button. It is shown once and never again after Close.
4. → Hooks take effect at once, also in sessions that are already running: no Claude session needs a restart (observed in spike T12.02; TR-027). Polling keeps following every session either way. A session that was already running when the hooks arrived never sends `SessionStart`, so it is linked by polling (R-CL-11) and its later events (`UserPromptSubmit`, `Stop`, `Notification`) then speed up its updates.

## When it can't install
| Situation | What happens | What Juan sees |
| --- | --- | --- |
| `settings.json` is not valid JSON | Nothing is written. | The first-run Banner instead reads "Couldn't add hooks to Claude Code: its settings file isn't valid JSON. Tasks update every 3 seconds instead." with **Open Settings** and Close. Machine row: "Can't install: settings file isn't valid JSON". |
| File or folder not writable (permissions, locked) | Nothing is written; temp files are removed. | Same Banner with the reason ("…isn't writable"). Machine row shows it. |
| Claude CLI home not found (R-OS-1) | Nothing is written. | Machine row: "Not installed: Claude CLI home not found". No Banner (the CLI row already explains it). |
| Another program changes the file between read and write | The write is abandoned (compare modification time before renaming), retried once on the next start. | Nothing unless the retry also fails. |
In every case polling continues, and **Install hooks** in Settings tries again.

## Removal (Settings → Claude → Remove hooks)
1. Juan presses Remove hooks. → Dialog "Remove Command Center's hooks? Your own hooks stay. Tasks then update every 3 seconds." Cancel / **Remove hooks**.
2. Confirm → Command Center removes only entries with the marker; removes an event list it leaves empty and the `hooks` key if it becomes empty, but only if Command Center created them (otherwise empty containers are left as they were); writes atomically; deletes the stored secret.
3. → Toast "Removed Command Center's hooks". The Settings row shows **Install hooks**. The removal is remembered: Command Center never reinstalls the hooks on its own, on any later start; only **Install hooks** adds them back (decided, Q-044). Running sessions stop sending events at once, with no restart (T12.02; TR-027); polling keeps them updated.
Failure: same table as above; toast "Couldn't remove the hooks: ‹reason›"; nothing changed.

## Fallback
Polling (R-CL-20) never stops, with or without hooks. A hook event only makes the next check happen at once. If hook events stop arriving (Command Center restarted on another port, script removed), nothing breaks; Settings shows "Installed, but no events received since ‹time›" after polling saw a Claude session run (linked to a task or not) with no hook event from it.

## Acceptance criteria
1. Given a settings file with two hooks of Juan's own, when Command Center starts for the first time, then the file still has those two hooks unchanged, plus Command Center's entries, and a backup of the original is in `data/backups/`.
2. Given no settings file, then Command Center creates one containing only its hooks.
3. Given a settings file that is not valid JSON, then the file is not modified (byte for byte) and Home explains that hooks couldn't be added (negative).
4. Given Command Center is not running, when a Claude session starts, then the hook exits within 1 second and the session is unaffected.
5. Given Juan removes the hooks, then only entries containing `--command-center-hook` are gone, and his own hooks and every other setting are unchanged.
6. Given Command Center starts twice, then its entries appear once, not twice.
7. Given a request to the hook endpoint without the secret, then it is refused (negative).
8. Given hooks are removed or failing, then cards still update within 3 seconds by polling.
9. Given the first-run Banner was closed, then it never shows again.
10. Given a Claude session (terminal or desktop Code tab) linked to a task is already running when the hooks are installed, when Claude ends its next turn, then the card updates from the `Stop` event without the session being restarted (TR-027).
11. Given the hooks are removed while a linked session is running, then that session sends no more hook events and its card still updates within 3 seconds by polling; nothing asks Juan to restart Claude (negative; TR-027).
12. Given a `Notification` event whose type is not `permission_prompt`, then the card does not show "Approve the step in Claude" (negative; R-CL-27).

## Priority
Must (decided by Juan, Q-042). Should be built after polling works, since polling is the fallback.

## Questions
Decided: Q-042, Q-044. Open: Q-054 (non-blocking; written with its recommendation, no new copy).
