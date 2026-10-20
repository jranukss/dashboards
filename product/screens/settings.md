# Settings

Mockup: none (not on the canvas; design gap). Status: reviewed (Q-007, Q-017, Q-040, Q-041, Q-042 decided 2026-10-17).

## Job
The few machine-level choices and facts Command Center needs: where it found Claude and the other programs it uses, how it opens things, how background runs and the Weekly sync Assistant behave, and the theme. Juan visits it rarely, usually because a status line told him something is wrong.

## Entry points
- Sidebar → **Settings**, at the bottom next to the connection status lines (decided, Q-007).
- Sidebar connection status lines ("Claude CLI not found", "Google Calendar unavailable…") → Settings, scrolled to **Machine** (decided, Q-007).
- Error messages that name Settings ("See Settings → Machine.") link here.
- Command bar "open settings" (Q-020).

## Layout and order of importance
PageHeader: title "Settings", meta "Saved on this computer in data/." No actions. Content column max 840px, one card per section, in this order:

1. **Machine** (R-OS-5, R-OS-6). One row per location, each with its label, the resolved path in mono (wraps), and a state: Found (green dot + "Found"), Not found (off dot + why, e.g. "Not on PATH or in ~/.local/bin"), or Can't read (warning + the reason, R-OS-6). Rows:
   - Claude CLI (`claude` executable) (R-OS-3)
   - Claude CLI home (transcripts and live sessions; `CLAUDE_CONFIG_DIR` or `~/.claude`) (R-OS-1)
   - Claude desktop app data (R-OS-2; "Not installed" is a normal state, not an error)
   - Terminal (`wt.exe`, else `cmd.exe`) (R-OS-30)
   - Command Center data folder (`data/`)
   - Google Calendar (through Claude's connector): "Connected through your claude.ai account" with "last updated HH:MM", or the reason it failed (R-MEET-1).
   - Claude Code hooks: Installed (path of the settings file), Not installed (removed by Juan, or not yet), or Can't install (the reason: settings file unreadable, not valid JSON, or not writable). Polling covers every case.
   A row set by an environment variable says so: "Set by CC_CLAUDE_HOME" (R-OS-4). Under the card: "Locations are found when Command Center starts. Installed something since? Restart Command Center." (R-OS-5). Rows for `git` and `gh` are not shown in v1 (pull requests are LATER, Q-002).
2. **Opening things** (R-OS-31).
   - **Open in Claude uses**: Segmented "Claude desktop app" (default) / "A terminal". Caption: "Conversations started in the Claude desktop app always open there." The choice applies only to sessions Command Center started (background runs and general-task conversations); a desktop session always opens in the desktop app, because a terminal would start a second process on it (R-CL-32, Q-003; CR-001).
   - **Terminal**: Select "Windows Terminal" (default when found) / "Command Prompt". Disabled with "Set by CC_TERMINAL" when the variable is set.
3. **Claude** (Q-040, Q-041, Q-042).
   - **Background runs**: the default permission mode, "Accept edits" (caption "Claude can edit files; anything else that needs approval is refused."). "Allow commands" (`auto`) is turned on per project, on its Context tab, with a warning (decided, Q-040 and Q-041). The default is always Accept edits and cannot be changed to Allow commands (decided, Q-045); this row lists the projects that allow commands, each linking to its Context tab ("No project allows commands." when none).
   - **Claude Code hooks** (decided, Q-042: installed automatically on first run; full rules in flows/install-claude-hooks.md). A status row: "Installed in ‹path to settings.json› · tasks update the moment Claude starts, stops or asks." or the reason they are not installed, with **Remove hooks** (secondary) when installed and **Install hooks** when not. Removing asks for confirmation in a Dialog ("Remove Command Center's hooks? Your own hooks stay. Tasks then update every 3 seconds.") and reports the result in a toast. A row in Machine also shows the hooks state.
   - **Windows notifications** (R-CL-25 SHOULD, CR-012, TR-002): browser notifications, so they show only while Command Center is open in a browser tab (it can be in the background). Caption: "Shown while Command Center is open in a browser tab." States: **On**; **Off** with **Turn on notifications** (secondary; CR-016), which shows the browser's permission prompt; **Blocked** with "Blocked in the browser's site settings. Allow notifications for this site there, then come back." and no button. Nothing asks for the permission on its own: the prompt appears only after Juan presses Turn on notifications. Clicking a notification brings the Command Center tab forward and does what Respond does.
4. **Claude model** (R-NB-1; decided, Q-052, TR-004). Caption: "Used by the Weekly sync Assistant, the command bar and the calendar refresh."
   - **Model**: Select "Opus (most accurate, about 3¢ a message)" (default), "Sonnet (about 1.5¢ a message)", "Haiku (cheapest; may file notes under the wrong client)". Costs from SPEC's 2026-10-16 test; shown as approximate, and they are rough per-message costs for the Assistant only. The same model is used for the command bar and the calendar refresh.
   - **Cost line** (read-only; decided, Q-053, TR-004) under the field, from Command Center's own log of its `claude -p` calls. It covers only calls Command Center makes, never Juan's own Claude sessions. Format: "Last 7 days: $‹total, 2 decimals› across ‹N› calls · Assistant ‹n› · command bar ‹n› · calendar ‹n›." (for example "Last 7 days: $1.84 across 212 calls · Assistant 31 · command bar 40 · calendar 141."). The 7 days are rolling. With no calls: "No Claude calls in the last 7 days." It is computed when Settings opens; no toast.
5. **Appearance** (decided, Q-017).
   - **Theme**: Segmented "System" (default) / "Light" / "Dark".

## Behavior
- Every control saves as soon as it changes (no Save button), consistent with the editing pattern decided in Q-013; a quiet "Saved" caption appears next to the section heading for 2 seconds. No toast, except for installing or removing hooks.
- Changes apply to the next action that uses them (the next background run, the next Assistant message, command-bar request or calendar refresh, the next Open in Claude); nothing running is restarted.
- Machine rows are read-only. A **Check again** button on the Machine card re-runs the checks that can change without a restart (CLI on PATH, folders readable, calendar) and says what still needs a restart.

## Whole-screen states
- **Loading**: section cards render with skeleton rows until the machine report arrives.
- **Something missing**: the affected Machine row shows Not found with its reason; the top of the page shows a warning Banner "Claude CLI not found. Starting tasks in Claude and the Weekly sync Assistant won't work until it is installed. Install Claude Code, then press Check again." when the CLI is missing (CR-010).
- **Save refused (409)**: info toast "Loaded newer data saved in another tab"; the controls show the newer values.
- **Narrow window** (Q-018): one column; Segmented controls wrap into a column at 360px.

## Exits
Sidebar anywhere. Nothing on this page navigates elsewhere.

## Accessibility
One `h1` ("Settings"); each section is a `section` with an `h2`; every control has a visible label and its caption linked by `aria-describedby`; the found and not-found states are words, not only dot colours; the "Saved" caption is announced politely; 44px targets.

## Acceptance criteria
1. Given the sidebar, when Juan activates Settings, then this page opens and the Settings item is active.
2. Given the Claude CLI is not on this machine, when Juan activates the "Claude CLI not found" status line, then Settings opens at Machine and the Claude CLI row says Not found with the places it looked.
3. Given `CC_TERMINAL` is set, then the Terminal control is disabled and says "Set by CC_TERMINAL" (negative: it cannot be changed here).
4. Given Juan picks Sonnet, then the next Assistant message, command-bar request and calendar refresh use Sonnet; a call already running is not affected (Q-052).
5. Given Juan switches Open in Claude to "A terminal" and a task has a background run that is not running (Waiting for you or In review), when he presses Open in Claude on it, then `claude --resume <id>` opens in a terminal in that folder. Given a task whose session lives in the Claude desktop app, then Open in Claude still opens the desktop app and no terminal or `claude` process starts (negative; R-CL-32, CR-001).
6. Given the desktop app is not installed, then its row says "Not installed" without an error style.
7. Given the page, then no git, gh, branch or pull request setting appears (negative; Q-002).
8. Given Juan presses Remove hooks and confirms, then only Command Center's own hook entries are gone from Claude Code's settings, his own hooks are unchanged, and tasks keep updating by polling.
9. Given notifications were never turned on, when Command Center opens on any page, then no browser permission prompt appears (negative); when Juan presses Turn on notifications and allows, then the row reads On and the next question raises a Windows notification (TR-002).
10. Given Command Center made no Claude calls in the last 7 days, then the cost line reads "No Claude calls in the last 7 days."; given Juan ran his own sessions in the Claude desktop app, then they are not counted in the cost line (negative; Q-053).

## Priority
Must (Machine, Opening things, Claude, Claude model and its cost line). Should: Theme override.

## Questions (all decided 2026-10-17)
Decided: Q-002, Q-007, Q-013, Q-017, Q-018, Q-020, Q-040, Q-041, Q-042. Q-044, Q-045. Design gap: no Settings mockup, and the icon set has no settings (gear) icon for the sidebar item.
