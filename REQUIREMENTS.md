# Command Center: requirements for the real build

What the production version must do, written so each line can be built and checked. `SPEC.md`
describes the product and the decisions behind it. This file turns those decisions, plus what the
POC (branch `poc`, 2026-10-16) proved or broke, into requirements.

**Owner: the tech lead** (Juan's decision, 2026-10-19). Product behaviour lives in `product/` and the
design in `handoff/`; where they differ from this file, `product/decisions.md` wins and this file is
fixed. Every change is logged in `plan/decisions.md`. Requirement IDs never change: a dropped one is
marked **LATER** or **Removed (date, reason)**. Last reconciled with `product/` and `handoff/` on 2026-10-19.

**v2 (2026-12-07, 2026-12-13):** this file still describes v1, except the external-terminal lines (R-RUN-5, R-OS-3, R-OS-4, R-OS-22, R-OS-30 to R-OS-34, R-OS-41, R-OS-42), updated for v2 after CR18.04-02, and [§10](#10-v2-claude-accounts-and-chat-parity-with-orca-2026-12-13) (Claude accounts, R-ACC-1 to R-ACC-12; chat parity, R-CP-1 to R-CP-9), added 2026-12-13. The rest of the v2 changes are listed in `plan/v2/traceability.md` and are still to be applied here.

- **MUST** = required for v1. **SHOULD** = v1 unless it blocks the release. **LATER** = not v1.
- Every requirement has an ID (`R-AREA-n`) and an **Check** line: how to prove it is done.
- Anything still undecided is listed in [Open decisions](#open-decisions), not hidden in the text.

---

## 1. Platform and runtime

| ID | Requirement |
|---|---|
| R-RUN-1 | **MUST** be a local web app (React + Vite + Tailwind) whose API runs inside the same Node process. One command starts everything (`npm run dev` for development, `npm start` for daily use). |
| R-RUN-2 | **MUST** bind to `127.0.0.1` only and answer only its own page: refuse any request whose `Host` is not `localhost`/`127.0.0.1`/`[::1]` (stops DNS rebinding), any request whose `Origin` is another site (stops CSRF), and any state-changing request with no `Origin` at all. Request bodies are capped (4 MB). Same guard as bot-crossing's `isLocalRequest`. **Written exception (Q-042, 2026-10-17):** the hook endpoint `POST /api/hooks` accepts requests with no `Origin`, but only with a valid `Host` (as above), on 127.0.0.1, carrying the per-install secret token (R-CL-27); without the token it answers 403. It can only report session events; it never changes tasks directly. |
| R-RUN-3 | **MUST** run on Windows 11 first (the user's machine). Paths, process launch and deep links are written for Windows; macOS/Linux are LATER. The OS-specific lines in section 1b that only apply to macOS or Linux are LATER with them; keeping the platform switch in `server/host/` is still MUST, so adding them later touches only that module. |
| R-RUN-4 | **MUST** declare and check the Node version it needs at startup, with a clear message. (Lesson: bot-crossing needed Node 22.13 for `node:sqlite`; the machine has 22.12.) |
| R-RUN-5 | **MUST** start only processes it needs (`claude`, the OS opener, a terminal (v1 only; removed for v2 by TQ-014 = A, R-OS-30), PowerShell for the folder picker and window focus) (`git` and `gh` are LATER with R-GIT, Q-002) with argument arrays, never a shell string. How each is found and launched is in [section 1b](#1b-the-host-machine-os-folders-opening-things-and-processes). |
| R-RUN-6 | **MUST** canonicalize every folder path to its long form before use (`realpath`). Windows 8.3 short paths (`C:\Users\JUANRA~1\…`) make Claude Code refuse to read files. |

**Check:** a request from another origin gets 403; a request with `Host: evil.example` gets 403; a POST with no `Origin` gets 403; a POST to `/api/hooks` with no `Origin` and no token gets 403, and with the token gets 204; `npm start` on a fresh clone serves the app; a project whose folder was given as an 8.3 path still runs Claude successfully.

---

## 1b. The host machine: OS folders, opening things, and processes

Copied from how bot-crossing handles the machine (`server/harnesses/claude-code.mjs`,
`server/lib/{fsutil,win-terminal,windows,xdg,terminal}.mjs`, `server/api.mjs`). One module,
`server/host/`, owns all of it. Nothing else in the app knows a platform path or spawns an OS
program, so the rest of the code stays platform-free.

### Where things live

| ID | Requirement |
|---|---|
| R-OS-1 | **MUST** resolve **Claude CLI's home** as `CLAUDE_CONFIG_DIR` if set, else `~/.claude`. Transcripts: `<home>/projects/<encoded-cwd>/<id>.jsonl`. Live sessions: `<home>/sessions/<pid>.json`. A shell that moves the CLI's home moves where the app looks too. |
| R-OS-2 | **MUST** resolve the **Claude desktop app's data folder** per OS, picking the candidate that actually contains `claude-code-sessions`: **Windows**, `%APPDATA%\Claude` (classic installer) *or* `%LOCALAPPDATA%\Packages\Claude_*\LocalCache\Roaming\Claude` (Microsoft Store/MSIX, which redirects `%APPDATA%`; the `Claude_*` suffix is globbed, never hard-coded). **macOS**, `~/Library/Application Support/Claude-3p` or `…/Claude`. **Linux**, `$XDG_CONFIG_HOME/Claude` or `~/.config/Claude`. When none has records, the desktop app counts as "not installed" (not an error). *Observed 2026-11-18 (T13.04, BUG-077): the current Windows Store desktop app writes no `claude-code-sessions` records, so a working app reads "not installed" on Settings → Machine. Known v1 gap, left for v2 (TQ-008 = A, Juan 2026-11-18).* |
| R-OS-3 | **MUST** find the **`claude` executable** on `PATH` first, then its installers' locations (`~/.local/bin`, `~/.claude/local`, `/opt/homebrew/bin`, `/usr/local/bin`, `/usr/bin`; on Windows, `claude.exe` in those plus `PATH`). A candidate counts only if it is a file and executable. Never run a binary from inside an app bundle. Same lookup for `wt.exe` (v1 only; removed for v2 with R-OS-30, T18.04) (`git` and `gh` are LATER, Q-002). |
| R-OS-4 | **MUST** let every one of these locations be overridden by an environment variable (`CC_CLAUDE_HOME`, `CC_DATA`, `CC_PORT`, plus the standard `CLAUDE_CONFIG_DIR`; v1 also had `CC_CLAUDE_DESKTOP` and `CC_TERMINAL`, removed for v2 with R-OS-2 (TQ-009 = A, T18.03) and R-OS-31 (TQ-014 = A, T18.04); the v2 code reads neither). Test-only overrides: `CC_CLAUDE_BIN` (a stub `claude`, run with the current Node) and `CC_OPENER_LOG` (record URLs and folders to a file instead of opening them). This is how tests point at fixture folders instead of the user's real ones (R-Q-3). |
| R-OS-5 | **MUST** resolve these locations once at startup and report them on a **Settings → Machine** page (each path, found / not found, and why). Installing the desktop app while running needs a restart; the page says so. |
| R-OS-6 | **MUST** report a location that exists but can't be read ("found the desktop app, but can't read its sessions: …") instead of quietly showing nothing. |

### Validating a folder before using it

| ID | Requirement |
|---|---|
| R-OS-10 | **MUST** pass every folder that came from the page or from data through one `resolveFolder` check before any use: it is a string, absolute (`path.isAbsolute`, not "starts with /"), exists, is a directory, can be entered, and is returned in canonical long form (`realpath`, R-RUN-6). No fallback to the server's own working directory, ever. |
| R-OS-11 | **MUST** give the specific reason when a folder fails: "not on this machine any more", "is not a folder", "can't be entered". |
| R-OS-12 | **MUST** compare folders case-insensitively on Windows and macOS, case-sensitively on Linux, after resolving. |

### Opening things for the user

| ID | Requirement |
|---|---|
| R-OS-20 | **MUST** open URLs and folders with the OS opener, given the target as one argument: **Windows** `rundll32 url.dll,FileProtocolHandler <target>` (not `explorer.exe <url>`, which drops URLs with a query string, nor `cmd /c start`, which expands the `%` escapes). **macOS** `open <target>`. **Linux** `xdg-open <target>`. |
| R-OS-21 | **MUST** spawn the opener detached with no stdio, handle its `error` event (a missing opener must never crash the server), and fail quietly to the caller with a reason. |
| R-OS-22 | **LATER** (Linux, R-RUN-3) on Linux check that something handles a URL scheme (`xdg-mime query default x-scheme-handler/<scheme>`) before opening it, and fall back to the terminal (R-OS-30; removed for v2: the fallback is decided again if Linux is planned) when nothing does, instead of reporting "Opened" when nothing happened. |
| R-OS-23 | **MUST** offer **Reveal folder** (opens the project folder in Explorer/Finder/the file manager via R-OS-20) and **Copy path** on every project. |
| R-OS-24 | **MUST** start a new desktop session in a folder with `claude://code/new?folder=<folder>` (plus `q=<prompt>` from a task). Every value URL-encoded; the prompt capped below the app's ~14,000-character limit with a note when cut. |

### Opening a terminal

| ID | Requirement |
|---|---|
| R-OS-30 | **Removed for v2 (2026-12-07; TQ-014 = A, Juan 2026-11-18: the in-app terminal replaces Windows Terminal and cmd; retired by T18.03 and T18.04).** v1 text: **MUST** open a terminal running a command in a folder, trying in order: **Windows**, `wt.exe -d <folder> <argv…>`, then `cmd.exe /c start "" cmd.exe /k <argv…>` (the empty title argument is required; `/k` keeps the window open so errors stay visible). **macOS**, a named terminal only (`$TERMINAL` / setting). **Linux**, `$TERMINAL`, then the desktop's own terminal, then installed ones. |
| R-OS-31 | **Removed for v2 (2026-12-07; TQ-014 = A, Juan 2026-11-18: the in-app terminal replaces Windows Terminal and cmd; retired by T18.03 and T18.04).** v1 text: **MUST** let the user choose the terminal in Settings (`CC_TERMINAL` env override), and choose whether **Open in Claude** prefers the desktop app or a terminal. |
| R-OS-32 | **Removed for v2 (2026-12-07; TQ-014 = A, Juan 2026-11-18: the in-app terminal replaces Windows Terminal and cmd; retired by T18.03 and T18.04).** v1 text: **MUST** treat a terminal launch as successful if the process is still alive ~120 ms after spawning, or has exited with code 0 inside that window (`wt.exe` and `cmd /c start` hand the window off and exit 0; counting that as a failure opened two terminals). A non-zero exit inside the window moves on to the next terminal, and `CC_TERMINAL=wt\|cmd` allows only that one terminal (no fallback), and the final error names what was tried ("No terminal found: install Windows Terminal, or check cmd.exe is on PATH"). |
| R-OS-33 | **Removed for v2 (2026-12-07; TQ-014 = A, Juan 2026-11-18: the in-app terminal replaces Windows Terminal and cmd; retired by T18.03 and T18.04).** v1 text: **MUST** validate the command before launching: non-empty argv, the executable an absolute path from R-OS-3, the folder from R-OS-10. |
| R-OS-34 | **Removed for v2 (2026-12-07; TQ-014 = A, Juan 2026-11-18: the in-app terminal replaces Windows Terminal and cmd; retired by T18.03 and T18.04).** v1 text: **MUST** refuse "resume in terminal" for a session with no folder on record, rather than opening a terminal that prints "No conversation found" and closes (`claude --resume` only finds a session from the folder it ran in). |

### Live processes and windows

| ID | Requirement |
|---|---|
| R-OS-40 | **MUST** treat a `~/.claude/sessions/<pid>.json` entry as live only if its pid exists (`process.kill(pid, 0)`, which only tests existence; never sends a real signal). Files outlive their processes. |
| R-OS-41 | **Removed for v2 (2026-12-07; TQ-014 = A, Juan 2026-11-18: the in-app terminal replaces Windows Terminal and cmd; retired by T18.03 and T18.04).** v1 text: **SHOULD** (Windows) when the user opens a session that is running in a terminal right now, bring that terminal's window to the front instead of importing a second copy into the desktop app: walk up the parent processes from the session's pid to the first one with a window, skip the Claude desktop app and Explorer, restore it if minimized, then focus it (with the transient Alt key press Windows requires before a background process may change focus). PowerShell via `-EncodedCommand` (no quoting issues), 8 s timeout, and on any failure fall back to the deep link. |
| R-OS-42 | **MUST** keep processes the app starts (background `claude -p`) as children it can stop (R-CL-34), and start terminals (v1 only, R-OS-30) and the opener detached and `unref`'d so they outlive the request and never keep the server running. |

### Reading other programs' files

| ID | Requirement |
|---|---|
| R-OS-50 | **MUST** read large files (transcripts) only from the start or the end (`readHead` / `readTail`, e.g. 192 KB), dropping a partial line at the cut so JSON parsing never sees half a record. This applies to project import too (R-PROJ-1). |
| R-OS-51 | **MUST** open any other program's SQLite database read-only (`{ readOnly: true }`), if one is ever read. |
| R-OS-52 | **MUST** tolerate files being written while read: skip a line or record that doesn't parse and try again on the next poll, never fail the whole scan. |

### Writing our own files

| ID | Requirement |
|---|---|
| R-OS-60 | **MUST** write `data/` files through a temp file with a unique name per write (`<file>.<pid>.<n>.tmp`) and then rename, removing the temp file on failure. A shared temp name lets two saves race on the rename. |
| R-OS-61 | **MUST** keep every write inside `data/` or, for `CLAUDE.md` edits, inside a validated project folder (R-OS-10). |

### Exposing it to the network (opt-in only)

| ID | Requirement |
|---|---|
| R-OS-70 | **LATER** allow binding to another address (`CC_HOST=0.0.0.0`) to watch from another device, **only** with a startup warning that anyone who can reach the port sees every project, task, prompt and folder and can start Claude sessions, since R-RUN-2 stops web pages, not other devices. Not on by default, ever. |

**Check:** with `CC_CLAUDE_HOME` and `CC_CLAUDE_DESKTOP` pointing at fixture folders, the app imports only the fixture projects and sessions; Settings → Machine lists every path and whether it was found; on a Store-installed Claude desktop app the sessions are found under `Packages\Claude_*`; Reveal folder opens Explorer on the project; with Windows Terminal uninstalled (or renamed), "resume in terminal" opens `cmd.exe` instead; killing the opener binary returns an error toast and the server stays up.

---

## 2. Data and persistence

| ID | Requirement |
|---|---|
| R-DATA-1 | **MUST** store all app data in one file under `data/` (git-ignored; `data/cc-store.json`, ADR-002). Besides `data/`, the app writes only: the project's `CLAUDE.md` when the user edits or creates it (R-PROJ-6, flows/add-project.md), and **Command Center's own hook entries** in Claude Code's user `settings.json` (written exception, Q-042; see R-DATA-2). |
| R-DATA-2 | **MUST** never write to Claude's files (`~/.claude/**`, the desktop app's data folder). Read-only. **Written exception (Q-042, 2026-10-17):** Command Center may add and remove only its own hook entries (those whose command contains `--command-center-hook`) in `<Claude CLI home>/settings.json`, after copying the original to `data/backups/claude-settings-<date>.json`, writing atomically and abandoning the write if the file changed since it was read. Nothing else in that file, and no other file under Claude's folders, is ever written (flows/install-claude-hooks.md). |
| R-DATA-3 | **MUST** version every save: each change the client sends carries the values it was based on (the record's revision, or the current values of the fields it changes, ADR-003); if they changed since, the server refuses (409) and returns the current records, and the client adopts them and says so ("Loaded newer data saved in another tab"). A change made on disk while the server runs is detected and loaded the same way. A stale tab can never overwrite newer data. (Lesson: an old tab silently restored a broken folder path.) Changes from Claude's status (R-CL-22) never make an unrelated edit fail. |
| R-DATA-4 | **MUST** re-check for newer data when a tab regains focus. |
| R-DATA-5 | **MUST** write atomically (temp file + rename) so a crash never leaves a half-written file. |
| R-DATA-6 | **MUST** migrate older data on load, so a saved file from any earlier version still opens. |
| R-DATA-7 | **SHOULD** keep a rolling backup (last 10 saves or last 7 days) under `data/backups/`. |
| R-DATA-8 | **MUST NOT** ship sample data in the real build. First run shows the user's real projects (R-PROJ-1) and empty boards. |

**Check:** edit the file on disk while a tab is open, then change something in the tab: the tab shows the disk version and a notice, and the disk edit survives. Kill the server mid-save: the file is still valid JSON.

---

## 3. Projects

| ID | Requirement |
|---|---|
| R-PROJ-1 | **MUST** import projects from the folders Claude has worked in: the `cwd` of each transcript in `~/.claude/projects/**` and of each desktop-app session record. Re-check at startup and every 2 minutes; new folders appear on their own. |
| R-PROJ-2 | **MUST** skip folders that are not projects: anything under temp/AppData/scratchpad, the home folder itself, the app's own `data/` folders, and folders that no longer exist. |
| R-PROJ-3 | **MUST** remember deleted projects (by folder) and never re-import them, once the delete is final (its Undo toast is gone, Q-006, Q-047). Adding the folder again through New project removes it from that list. Archiving is not deleting. |
| R-PROJ-4 | **MUST** let the user add a project by picking a folder: a real folder browser (on Windows, the native folder dialog, ADR-008) plus the list from R-PROJ-1, or a typed path. The name defaults to the folder name; the colour is the least-used one (Q-035). |
| R-PROJ-5 | ~~Show Git state on the project page.~~ **Removed 2026-10-17:** a project is just its shared folder. The project page has Board and Context tabs and shows no branch, remote or uncommitted-change info. |
| R-PROJ-6 | **MUST** edit the folder's `CLAUDE.md` from the Context tab: read and write the real file, keep line endings, warn before overwriting if it changed on disk since opened (mtime), never commit it. |
| R-PROJ-7 | **MUST** support archive/unarchive (`closedAt`), listed under "Archived projects" in the sidebar (read-only while archived, hidden from lists, followed quietly, Q-039) and delete (removes the project and its tasks from Command Center after a confirmation with the task count, with Undo while its toast shows; never touches the folder, Q-006, Q-047). Archiving stops background runs and leaves desktop conversations running (Q-008). |

**Check:** start a Claude session in a brand-new folder; within 2 minutes it is a project. Delete it; it does not come back. A temp-folder session never becomes a project.

---

## 4. Tasks and boards

| ID | Requirement |
|---|---|
| R-TASK-1 | **MUST** have tasks with: title, description, status, optional due date, optional priority (None, Low, Medium, High, Q-012), project (or none = general task), order, history, when it was done (for the 7-day Done window, Q-005), and an optional linked Claude conversation. There is no owner: any project task can have a Claude conversation (user decision, 2026-10-16). |
| R-TASK-2 | **MUST** use the five columns `Pending → In progress → Waiting for you → In review → Done` on project boards, and `Pending → In progress → Done` on the General tasks board. |
| R-TASK-3 | **MUST** add tasks only through the Add task dialog (title, project, due, priority, details, and a "Start a Claude conversation for this task" checkbox on project tasks), or by confirming an "add task" in the command bar (R-CMD-1). Same dialog everywhere. |
| R-TASK-4 | **MUST** meet the drag-and-drop hard requirement from `SPEC.md`: reorder within a column and move between columns at a chosen position, by mouse, touch and keyboard, with screen-reader announcements, plus the grip's Move menu as the single-pointer alternative (Q-049). Tested with real mouse drags. |
| R-TASK-5 | **MUST** fix the drag bugs found in review before release: (a) a drop must not undo the "below" slot chosen while dragging; (b) the drag must use live task data, not a snapshot from drag start; (c) the side effect inside the `setDrag` updater must move out (StrictMode safe); (d) the last-hovered target must reset between drags; (e) any future board filter must place a dropped card correctly among hidden tasks (this includes Done tasks older than 7 days hidden behind "Show older", Q-005); (f) **LATER** (Q-002, no pull requests in v1): dropping a Review card with an open PR into Done must ask whether to merge or close the PR. |
| R-TASK-6 | **MUST** show due dates on cards (red when overdue) and on the Due dates page (Overdue, Today, Tomorrow, Next 7 days, Later, No due date). |
| R-TASK-7 | **MUST** keep the General tasks board and its per-task Claude conversation (read-only tools, saved with the task). |

**Check:** an automated Playwright test drags cards with real mouse events for every case in R-TASK-4/5 and passes; a keyboard-only user can move a card between columns.

---

## 5. Claude sessions: start, link, follow, respond

This is the core of the product. The user's flow: *create a task → start Claude from it → work in
Claude → come back to the project and see the task tracking that session → Respond when it waits.*

### 5.1 Starting

| ID | Requirement |
|---|---|
| R-CL-1 | **MUST** start a Claude conversation from any project task in one click: **Start in Claude** on the card and in the drawer, the checkbox in Add task, or the command bar. No owner choice and no dialog: it opens the desktop app with the task. **More options** in the drawer opens a dialog for that one task with only the prompt and Runs in (Q-001, Q-002); there is no "Run task with Claude" header button and no branch, worktree or pull request choice. Dropping a card on In progress just moves it. General tasks never offer Start in Claude. |
| R-CL-2 | **MUST** use the task as the prompt: title, a blank line, then the description. Editable before starting. |
| R-CL-3 | **MUST** offer two ways to run, default **Claude desktop app** (Background only from More options): (a) **Desktop app**: open `claude://code/new?q=<prompt>&folder=<folder>`; the app shows the prompt and the user confirms the folder and presses send. (b) **Background**: `claude -p --session-id <uuid>` in the folder, no window. |
| R-CL-4 | **MUST** tell the user, on the card, what the desktop app is waiting for ("Opened in Claude desktop · confirm the folder and press send") until the session appears. |
| R-CL-5 | **MUST** never time out a desktop launch (Q-024, replaces the 15-minute rule): after 2 minutes without a session the card and drawer read "Not started yet? Press send in Claude desktop, or try again." with **Try again**, which opens the deep link again. Moving the card out of In progress (drag, Move menu or Move to) cancels the pending launch: no session is linked to it later and it shows Start in Claude again (Q-043). |
| R-CL-6 | **MUST** refuse to start when the project has no folder or the folder is gone, with that exact reason. |
| R-CL-7 | **LATER** (Q-002: Claude runs in the project folder as it is) run Claude on the branch the user chose: current branch, or a new `claude/<task-slug>` branch, optionally in a `git worktree` (default when there are uncommitted changes or another Claude task is running in the repo). |

### 5.2 Linking a session to a task

| ID | Requirement |
|---|---|
| R-CL-10 | **MUST** link a background run by the session id the app chose (`--session-id`). |
| R-CL-11 | **MUST** link a desktop run (whose launch is still pending, R-CL-5) to the first desktop session record (`claude-code-sessions/**/local_<uuid>.json`, found in `%APPDATA%\Claude` or, for Store installs, `%LOCALAPPDATA%\Packages\Claude_*\LocalCache\Roaming\Claude`) whose `cwd` is the task's folder and whose `createdAt` is after the launch, not already linked to another task. When several pending launches share the folder, the launch whose prompt matches the session's first user message wins, then launch order (a pending launch never expires, Q-024). A task linked before its record exists gets its desktop id filled in when the record appears. When hooks are installed (R-CL-27), a hook event (usually `SessionStart`) makes the same match happen at once: desktop Code sessions fire hooks, and the event's `session_id` equals the record's `cliSessionId` (T12.02). A hook never links by folder alone, so a terminal session in the same folder never takes a desktop launch. The record gives both ids: `sessionId` (desktop, `local_…`) and `cliSessionId` (transcript). *Observed 2026-11-18 (T13.04, BUG-077): with no records written, the launch links through the `SessionStart` hook (or the transcript scan, the polling fallback) with `cliSessionId` only, and the desktop id is never filled.* |
| R-CL-12 | **MUST** store the link in the task (both ids), so it survives a server restart and a reload. (Lesson: the POC kept launch info in memory and lost links on restart.) *2026-11-18 (BUG-077): when the desktop app writes no record, only `cliSessionId` exists; the link still survives restarts (T13.04 step 2).* |
| R-CL-13 | **LATER** (Q-031) let the user link an existing session to a task: "Link a session" lists the project's recent Claude sessions (title, last activity, desktop or CLI) and attaches the chosen one. Covers work started in Claude before the task existed. |
| R-CL-14 | **LATER** (Q-031) let the user unlink a session from a task. |
| R-CL-15 | **LATER** (Q-031) show "Sessions not linked to a task" per project, with "Make a task from this" (title from the session title). |

### 5.3 Following a session (status)

| ID | Requirement |
|---|---|
| R-CL-20 | **MUST** follow every linked session that is In progress, Waiting or In review, at least every 3 s while the app is open, and catch up immediately on load. Sessions of archived projects are followed too, but raise no toast, notification or Home count (Q-039). |
| R-CL-21 | **MUST** derive status from Claude's own files: live registry `~/.claude/sessions/*.json` (busy/idle, pid alive) when present, otherwise the transcript (`~/.claude/projects/**/<id>.jsonl`, read from the end). |
| R-CL-22 | **MUST** map: Claude calling tools or writing → **In progress** with the current activity ("Editing calc.py", "Running npm test"); Claude ended its turn asking something → **Waiting for you** with its whole question; Claude stopped mid-step for 45 s with no new entries (desktop permission prompt) → **Waiting for you** with "Approve the step in Claude"; Claude ended its turn without asking → **In review** with its final message; new activity after Waiting/In review → back to **In progress**. A task that changes column this way goes to the top of its new column. A manual move of a linked task (drag, Move menu, Move to) sticks until the session shows new activity after the move (Q-004). With hooks installed, a `Notification` permission event replaces the 45 s guess. |
| R-CL-23 | **MUST** detect "asked something" reliably: background runs append a system prompt telling Claude to end with a `[NEEDS INPUT]` line when it needs the user; otherwise a question in the last 300 characters counts. The marker is stripped before display. |
| R-CL-24 | **MUST** show the whole question in the drawer (scrollable) and a shortened one on the card. (Lesson: the POC first cut the start of the question.) |
| R-CL-25 | **MUST** notify when a task starts waiting and when it finishes. The in-app notification is the warning toast "Claude needs an answer in ‹project›" (merged as "Claude needs answers in ‹N› tasks", Q-046, Q-050), once per question; finishing shows "Claude finished “‹task›”. It is ready for review." with Open. **SHOULD** also a Windows notification (title "Claude needs an answer", body "‹task› · ‹project›", click = Respond, CR-012), through the browser's Notification API while a tab is open (ADR-010); the permission is asked only from the "Windows notifications" row in Settings → Claude (TR-002, accepted 2026-10-19). |
| R-CL-26 | **MUST** keep a task linked after Done; moving it out of Done resumes following. |
| R-CL-27 | **MUST** (Q-042) use Claude Code hooks (`SessionStart`, `Stop`, `Notification`, `UserPromptSubmit`) posting to the local API for instant updates and exact linking, with polling kept as the fallback in every case. They are installed automatically on first run (no hooks record in the data); removing them in Settings sticks and only **Install hooks** adds them back (Q-044). Rules, marker and failure handling: flows/install-claude-hooks.md; exceptions: R-DATA-2, R-RUN-2. Hooks fire for every Claude session on the machine, CLI and desktop (T12.02), so only sessions linked to a task change anything; only a `Notification` whose `notification_type` is `permission_prompt` means "Approve the step in Claude", and conversation text in hook payloads is never sent to or kept by Command Center (ADR-009). |

### 5.4 Responding and opening

| ID | Requirement |
|---|---|
| R-CL-30 | **MUST** show **Open conversation** on every card that has a Claude conversation, highlighted as **Respond** while Claude is waiting, and the same in the drawer. Desktop session → opens the desktop app at that conversation (`claude://claude.ai/epitaxy/<local_id>`; with no desktop id, BUG-077, `claude://resume?session=<cliSessionId>`, which opened the same conversation in T13.04). Background session → opens the drawer's reply box; the reply runs `claude -p --resume <id>` in the same folder. Home's Waiting for you items show one button, Respond (Q-003). |
| R-CL-31 | **MUST** have **Open in Claude** on any task with a session: desktop session → `epitaxy/<local_id>`; CLI/background session the app has never seen → `claude://resume?session=<id>` (imports a copy; the button reads "Open a copy in Claude", CR-003). When Settings → Opening things is "A terminal", background and general-task sessions open `claude --resume <id>` in a terminal instead ("Open in a terminal"); desktop sessions always open in the desktop app (CR-001). |
| R-CL-32 | **MUST NOT** run a second Claude process on a session the desktop app owns. Replies to desktop sessions happen in the desktop app. |
| R-CL-33 | **MUST** show the conversation so far in the drawer, read from the transcript: user prompts, Claude's messages, and tool steps collapsed to one line each ("Edited calc.py"). Updates while open. |
| R-CL-34 | **MUST** let the user stop a background run (kill the process; the task goes to Waiting with "Stopped by you"). |

### 5.5 Permissions and safety

| ID | Requirement |
|---|---|
| R-CL-40 | **MUST** run background sessions with an explicit permission mode: always `acceptEdits` by default ("Accept edits": edits allowed, anything else needing approval refused; Q-041, Q-045), or `auto` ("Allow commands") when that project's Context tab turns it on, with a warning. Settings → Claude lists the projects that allow commands. The More options dialog shows which mode will be used. |
| R-CL-41 | **MUST** run general-task conversations with read-only tools plus web (`Read`, `Glob`, `Grep`, `WebSearch`, `WebFetch`) in `data/conversations`. |
| R-CL-42 | **MUST** strip the parent Claude Code markers (`CLAUDECODE`, `CLAUDE_CODE_ENTRYPOINT`, `CLAUDE_CODE_SSE_PORT`) from the environment of processes it starts. |
| R-CL-43 | **MUST** treat undocumented deep links (`epitaxy/…`, `resume?session=…`, `code/new`) as fragile: if opening fails, fall back to `claude --resume <id>` in a terminal and say so ("Opened in a terminal because Claude desktop didn't respond"). "Fails" means what the app can detect: no handler registered for `claude:` or the opener erroring (ADR-007; TR-001, accepted by the product owner 2026-10-19). For a new launch whose opener fails, the start flow shows "Couldn't start Claude: ‹reason›" and the task stays Pending. |

**Check (end to end, scripted where possible):**
1. Create a task with a description → **Start in Claude** (desktop app) → press send → within 5 s the card shows Claude's activity and the task stores both session ids.
2. Restart the server → the card still follows the session.
3. Claude asks a question → card in Waiting with the full question → Respond opens that conversation in the desktop app → answer there → card returns to In progress, then In review with the final message.
4. Same flow in Background mode (More options → In the background) with the reply typed in the drawer.
5. ~~Start a session directly in the desktop app, then "Link a session" from a task.~~ LATER with R-CL-13 (Q-031).
6. Press Start in Claude and never press send → after 2 minutes the card offers Try again and stays In progress; drag it to Pending → it shows Start in Claude and no session is linked later (Q-024, Q-043).

---

## 6. Git and pull requests

**LATER, all of this section** (Q-002, 2026-10-17): in v1 Claude runs in the project folder as it is, and no surface shows branches, worktrees or pull requests.

| ID | Requirement |
|---|---|
| R-GIT-1 | **LATER** (Q-002) run all `git`/`gh` commands inside the project folder only, with arguments as arrays. |
| R-GIT-2 | **LATER** (Q-002) create the branch/worktree before Claude starts (R-CL-7) and record it on the task. |
| R-GIT-3 | **LATER** (Q-002) when "Open a pull request when done" is on, open the PR (`gh pr create`) after Claude finishes, link it to the task, and show checks and review state (`gh pr view`), refreshed every minute while open. |
| R-GIT-4 | **LATER** (Q-002) offer Merge only when checks pass (`gh pr merge`); merging moves the task to Done, deletes the branch and removes the worktree. |
| R-GIT-5 | **LATER** (Q-002) offer "Ask Claude to fix" on failing checks: resumes the session with the failing check logs. |
| R-GIT-6 | **LATER** (Q-002) detect and explain missing `gh` or no GitHub auth instead of failing silently. |

---

## 7. Notebooks, meetings and command bar

| ID | Requirement |
|---|---|
| R-NB-1 | **MUST** make the Weekly sync notes assistant real as specified in `SPEC.md`: folder `data/notebooks/<id>/` holding the instructions; one session per week (`--session-id`, then `--resume`); each message carries today's date and the client list; `--json-schema {reply, add[{client, text}], newClients[]}`. **Run lean** so a message costs cents, not dollars: `--tools "" --strict-mcp-config --disable-slash-commands --system-prompt <instructions>` (~1.9K tokens instead of ~53K; Opus ~$0.03, Sonnet ~$0.015 per message, tested 2026-10-16). Model is a setting, default Opus; the same setting is used by the command bar (R-CMD-1) and the calendar refresh (R-MEET-1) (TQ-002, Juan 2026-10-19). |
| R-NB-3 | **MUST** create clients the assistant was told to add (`newClients`) before filing its notes, and show each filed note in the reply with Undo. |
| R-NB-2 | **MUST** keep the report plain: client name, then one `- ` bullet per note; no title. |
| R-MEET-1 | **MUST** show today's remaining meetings from Google Calendar via `claude -p` with only the calendar tools allowed, cached in `data/`, refreshed every 10 min while Command Center is open in a tab (and at once when a tab opens on a cache older than 10 min) and on demand, with "last updated" when stale. A meeting that has started shows as "Now" with Join until it ends (Q-026). No meeting prep. Uses the model chosen in Settings (TQ-002). |
| R-CMD-1 | **MUST** make the command bar real: plain English through `claude -p` with a JSON schema of allowed actions (Q-020: add task, start in Claude, note / sync to the Weekly sync Assistant, talk to Claude about (general task plus conversation), open a page or project, move a task to a status); "Reading…" with Enter disabled, and after 20 s or a failure "Couldn't reach Claude." with Edit in form (Q-019); nothing happens until Juan confirms; the app performs the action, never Claude directly. Archived projects are never offered. Uses the model chosen in Settings (TQ-002). |

---

## 8. Quality bar

| ID | Requirement |
|---|---|
| R-Q-1 | **MUST** have unit tests for: status mapping (R-CL-22), question detection (R-CL-23), session linking (R-CL-11, using fixture records and transcripts), order math, data migration, the 409 save path. |
| R-Q-2 | **MUST** have Playwright tests for drag and drop (real mouse events) and the grip's Move menu, Add task, and the background Claude loop against a stubbed `claude` binary (`CC_CLAUDE_BIN`, R-OS-4). |
| R-Q-3 | **MUST** never run tests against the user's real `data/`, `~/.claude` or real project folders: tests use a temp data dir, fixture Claude folders through the R-OS-4 overrides, and a sandbox folder with a long path. |
| R-Q-4 | **MUST** keep the UI responsive with 500 tasks and 50 projects: no O(cards × tasks) lookups per render; status polling reads only the end of each transcript. |
| R-Q-5 | **MUST** meet WCAG 2.2 AA as the handoff specifies (`handoff/design-spec.md`): keyboard reachable, visible focus, 44 px targets (32 px only inside cards and rows), labelled controls, column labels use the human status names, no timed toast with an action (2.2.1, Q-047), pulses within 5 s (2.2.2, Q-048), a single-pointer alternative to dragging (2.5.7, Q-049), and no horizontal page scroll at 360 px except board lanes (1.4.10, Q-018). |
| R-Q-6 | **MUST** typecheck and lint clean (no new warnings) in `npm run verify`, which every ticket runs before it goes to review. There is no hosted CI: the repository has no remote (checked 2026-10-19). |

---

## 9. Not in v1

- Other harnesses (Codex, Cursor…) through a bot-crossing-style adapter interface.
- macOS and Linux.
- A desktop wrapper (Tauri).
- Meeting prep, purpose-based notes, a polished weekly report (removed by the user).
- Syncing data between machines, and hosting in the cloud (v1 stays local, Juan's decision 2026-10-19).
- Branches, worktrees and pull requests (R-CL-7, R-GIT-*, R-TASK-5(f); Q-002).
- Linking an existing session, unlinking, and the "Sessions not linked to a task" list (R-CL-13 to R-CL-15; Q-031).
- Binding to another address (R-OS-70).

---

## 10. v2: Claude accounts and chat parity with Orca (2026-12-13)

Added by the tech lead on 2026-12-13. **Check** for each line: the tickets named in `plan/v2/traceability.md` (E21, and "Chat parity with Orca"). These lines are v2 MUST (Juan: E21 before the release, TQ-038 = C; all of chat parity before the release, Q-087 A).

### 10.1 Claude accounts per project (ADR-022; E21)
R-OS-1 amended: "the Claude homes" = System default plus each account home, deduplicated by real path.
- **R-ACC-1** MUST keep System default = R-OS-1's home, always present, not removable, and never set `CLAUDE_CONFIG_DIR` for it.
- **R-ACC-2** MUST give each added account its own Claude home under the data folder and route every `claude` the app starts for it with `CLAUDE_CONFIG_DIR`.
- **R-ACC-3** MUST let each project choose an account, defaulting to the global default, which defaults to System default.
- **R-ACC-4** MUST record on each session the account it was created on and launch it on that account every time; a removed account falls back to the project's current account.
- **R-ACC-5** MUST install, repair and remove hooks in every account home, and map each hook event to its session, task and project through the session record.
- **R-ACC-6** MUST read transcripts and live session records from every home (R-OS-1 amended: "the Claude homes" = System default plus each account home, deduplicated by real path).
- **R-ACC-7** MUST refuse a duplicate account, and refuse to remove an account while a session on it is working or waiting.
- **R-ACC-8** MUST NOT start a session on a signed-out account, and MUST NOT silently move a project to another account.
- **R-ACC-9** MUST read a login credential only for the usage request (R-ACC-10): the account's OAuth access token, read per request from its home's `.credentials.json` or its macOS Keychain item, held in memory for that request only, and never stored, cached, logged, copied, backed up, put in an error, or sent anywhere but `api.anthropic.com`. MUST NOT refresh or write any credential. Identity comes only from `.claude.json` `oauthAccount`. (Amended 2026-12-13, Juan TQ-035 = C.)
- **R-ACC-10** MUST show each account's five-hour and weekly usage (percent used, time to reset) and the extra-usage spend, fetched from the OAuth usage endpoint with a 10 s timeout and Claude's proxy settings, at helper start, every 15 minutes per account only while an app window is connected, on Refresh (at most every 30 s) and after a turn (at most every 5 minutes); chat sessions' live rate-limit events update it between fetches.
- **R-ACC-11** MUST show "Usage unavailable" with the reason, or the last value with its time when older than 30 minutes, when usage cannot be read; never a made-up 0 %; a rejected token is not retried for 1 hour.
- **R-ACC-12** (amends R-ACC-4, Juan Q-083 B) MAY move one session to another signed-in account only by Juan's Switch account on the usage-limit card: the conversation is copied to the new account's home (the old copy stays), the session's account is rewritten, and nothing else changes; never automatic. **Check:** T26.15, T26.16.

### 10.2 Chat parity with Orca (`product/chat-parity/`; ADR-023, ADR-024, ADR-025)
Every Partial or Missing item CP-01 to CP-87 in `product/chat-parity/inventory.md` is a requirement with the ACs in its product file; CP-29, CP-56 and CP-88 to CP-100 are not built (Out, with the reason there). The global rules:
- **R-CP-1** MUST build each item by copying or adapting Orca's code at the named path (commit 521097c8), each copied file carrying `// Adapted from stablyai/orca (MIT), commit 521097c8, <path>`; `THIRD_PARTY_NOTICES.md` lists Orca and every library the copy brings in. **Check:** `node scripts/orca-vendor.mjs check`; T19.04.
- **R-CP-2** MUST show Orca's English with "Orca" replaced by "Command Center" (or dropped) and "the agent" by "Claude"; settled C-… strings keep their words; the word "Orca" never shows in the UI. **Check:** `node scripts/orca-vendor.mjs words`; T26.27.
- **R-CP-3** MUST give every screen Orca's look (tokens, kit, icons, type, Orca's own title bar, Settings in Orca's layout) while keeping our routes, layouts, keys and behaviour; drag and the Move menu never regress. **Check:** E23, `@drag`.
- **R-CP-4** MUST keep WCAG 2.2 AA, 44 px touch targets, reduced motion and 360 px (320 px reflow) on Orca's look (`handoff/orca-look/accessibility.md` F-137 to F-152). **Check:** T22.04, T23.19.
- **R-CP-5** MUST keep the background helper as the owner of Claude sessions; Orca's store, `window.api` bridge and transcript model are fed through one adapter in the helper; the chat journal (`chat-journal.sqlite`) is written only by the helper and never backed up or imported. **Check:** T22.05 to T22.11.
- **R-CP-6** MUST write into a project's Git repository only hidden refs under `refs/command-center/checkpoints/` and their objects, MUST NOT run `git init` or change branches, commits, the index or `git status`, and restores files only after Juan confirms "Rewind chat & files". **Check:** T24.28, T24.29, T24.31.
- **R-CP-7** MUST offer Full access only in a chat session's permission picker, per session, without a confirmation; never as a start mode, a project default or in general conversations (amends R-CL-40, which said "no bypass"). **Check:** T25.11.
- **R-CP-8** MUST auto-continue a chat stopped by a usage limit at the reset time when the setting is on (default on), cancellable per chat, sending Orca's continue prompt once, never paused messages, never for an archived project (amends the rule "Command Center never sends at a time of its own choosing"). **Check:** T26.14.
- **R-CP-9** MUST default dictation to the local model; the OpenAI-compatible source is used only with Juan's own key and choice; on the local source no audio leaves the computer. **Check:** T25.18 to T25.21.

---

## Open decisions

All closed. New technical questions live in `plan/open-questions.md` (TQ-###).

1. ~~**Hooks (R-CL-27).**~~ **Decided 2026-10-17 (Q-042 B, Q-044 A):** installed automatically on first run; removal sticks; polling stays as fallback.
2. ~~**Background permissions (R-CL-40).**~~ **Decided 2026-10-17 (Q-041 B, Q-045 A):** always `acceptEdits` by default; `auto` ("Allow commands") per project only.
3. ~~**Terminal mode.**~~ **Decided 2026-10-17 (Q-001, Q-002):** no third run option; More options holds only the prompt and Runs in (desktop app or background). Terminals are used only by "Open in a terminal" (R-OS-31) and the R-CL-43 fallback.
4. ~~**Storage.**~~ **Decided 2026-10-14 (project memory: "a local JSON store"):** one JSON file; see ADR-002.
5. ~~**Sample data.**~~ **Decided 2026-10-16:** removed from the live data (backup in `data/backups/`). The live app now holds only the user's real projects.
6. ~~**Desktop launch timeout (R-CL-5).**~~ **Decided 2026-10-17 (Q-024 C, Q-043 A):** never times out; Try again after 2 minutes; moving out of In progress cancels.
