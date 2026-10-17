# Command Center: requirements for the real build

What the production version must do, written so each line can be built and checked. `SPEC.md`
describes the product and the decisions behind it. This file turns those decisions, plus what the
POC (branch `poc`, 2026-10-16) proved or broke, into requirements.

- **MUST** = required for v1. **SHOULD** = v1 unless it blocks the release. **LATER** = not v1.
- Every requirement has an ID (`R-AREA-n`) and an **Check** line: how to prove it is done.
- Anything still undecided is listed in [Open decisions](#open-decisions), not hidden in the text.

---

## 1. Platform and runtime

| ID | Requirement |
|---|---|
| R-RUN-1 | **MUST** be a local web app (React + Vite + Tailwind) whose API runs inside the same Node process. One command starts everything (`npm run dev` for development, `npm start` for daily use). |
| R-RUN-2 | **MUST** bind to `127.0.0.1` only and answer only its own page: refuse any request whose `Host` is not `localhost`/`127.0.0.1`/`[::1]` (stops DNS rebinding), any request whose `Origin` is another site (stops CSRF), and any state-changing request with no `Origin` at all. Request bodies are capped (4 MB). Same guard as bot-crossing's `isLocalRequest`. |
| R-RUN-3 | **MUST** run on Windows 11 first (the user's machine). Paths, process launch and deep links are written for Windows; macOS/Linux are LATER. |
| R-RUN-4 | **MUST** declare and check the Node version it needs at startup, with a clear message. (Lesson: bot-crossing needed Node 22.13 for `node:sqlite`; the machine has 22.12.) |
| R-RUN-5 | **MUST** start only processes it needs (`claude`, `git`, `gh`, the OS opener, a terminal) with argument arrays, never a shell string. How each is found and launched is in [section 1b](#1b-the-host-machine-os-folders-opening-things-and-processes). |
| R-RUN-6 | **MUST** canonicalize every folder path to its long form before use (`realpath`). Windows 8.3 short paths (`C:\Users\JUANRA~1\…`) make Claude Code refuse to read files. |

**Check:** a request from another origin gets 403; a request with `Host: evil.example` gets 403; a POST with no `Origin` gets 403; `npm start` on a fresh clone serves the app; a project whose folder was given as an 8.3 path still runs Claude successfully.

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
| R-OS-2 | **MUST** resolve the **Claude desktop app's data folder** per OS, picking the candidate that actually contains `claude-code-sessions`: **Windows**, `%APPDATA%\Claude` (classic installer) *or* `%LOCALAPPDATA%\Packages\Claude_*\LocalCache\Roaming\Claude` (Microsoft Store/MSIX, which redirects `%APPDATA%`; the `Claude_*` suffix is globbed, never hard-coded). **macOS**, `~/Library/Application Support/Claude-3p` or `…/Claude`. **Linux**, `$XDG_CONFIG_HOME/Claude` or `~/.config/Claude`. When none has records, the desktop app counts as "not installed" (not an error). |
| R-OS-3 | **MUST** find the **`claude` executable** on `PATH` first, then its installers' locations (`~/.local/bin`, `~/.claude/local`, `/opt/homebrew/bin`, `/usr/local/bin`, `/usr/bin`; on Windows, `claude.exe` in those plus `PATH`). A candidate counts only if it is a file and executable. Never run a binary from inside an app bundle. Same lookup for `git`, `gh`, `wt.exe`. |
| R-OS-4 | **MUST** let every one of these locations be overridden by an environment variable (`CC_CLAUDE_HOME`, `CC_CLAUDE_DESKTOP`, `CC_DATA`, plus the standard `CLAUDE_CONFIG_DIR`). This is how tests point at fixture folders instead of the user's real ones (R-Q-3). |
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
| R-OS-22 | **MUST** on Linux check that something handles a URL scheme (`xdg-mime query default x-scheme-handler/<scheme>`) before opening it, and fall back to the terminal (R-OS-30) when nothing does, instead of reporting "Opened" when nothing happened. |
| R-OS-23 | **MUST** offer **Reveal folder** (opens the project folder in Explorer/Finder/the file manager via R-OS-20) and **Copy path** on every project. |
| R-OS-24 | **MUST** start a new desktop session in a folder with `claude://code/new?folder=<folder>` (plus `q=<prompt>` from a task). Every value URL-encoded; the prompt capped below the app's ~14,000-character limit with a note when cut. |

### Opening a terminal

| ID | Requirement |
|---|---|
| R-OS-30 | **MUST** open a terminal running a command in a folder, trying in order: **Windows**, `wt.exe -d <folder> <argv…>`, then `cmd.exe /c start "" cmd.exe /k <argv…>` (the empty title argument is required; `/k` keeps the window open so errors stay visible). **macOS**, a named terminal only (`$TERMINAL` / setting). **Linux**, `$TERMINAL`, then the desktop's own terminal, then installed ones. |
| R-OS-31 | **MUST** let the user choose the terminal in Settings (`CC_TERMINAL` env override), and choose whether **Open in Claude** prefers the desktop app or a terminal. |
| R-OS-32 | **MUST** treat a terminal launch as successful only if the process is still alive ~120 ms after spawning; an immediate failure moves on to the next terminal, and the final error names what was tried ("No terminal found: install Windows Terminal, or check cmd.exe is on PATH"). |
| R-OS-33 | **MUST** validate the command before launching: non-empty argv, the executable an absolute path from R-OS-3, the folder from R-OS-10. |
| R-OS-34 | **MUST** refuse "resume in terminal" for a session with no folder on record, rather than opening a terminal that prints "No conversation found" and closes (`claude --resume` only finds a session from the folder it ran in). |

### Live processes and windows

| ID | Requirement |
|---|---|
| R-OS-40 | **MUST** treat a `~/.claude/sessions/<pid>.json` entry as live only if its pid exists (`process.kill(pid, 0)`, which only tests existence; never sends a real signal). Files outlive their processes. |
| R-OS-41 | **SHOULD** (Windows) when the user opens a session that is running in a terminal right now, bring that terminal's window to the front instead of importing a second copy into the desktop app: walk up the parent processes from the session's pid to the first one with a window, skip the Claude desktop app and Explorer, restore it if minimized, then focus it (with the transient Alt key press Windows requires before a background process may change focus). PowerShell via `-EncodedCommand` (no quoting issues), 8 s timeout, and on any failure fall back to the deep link. |
| R-OS-42 | **MUST** keep processes the app starts (background `claude -p`) as children it can stop (R-CL-34), and start terminals and the opener detached and `unref`'d so they outlive the request and never keep the server running. |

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
| R-DATA-1 | **MUST** store all app data in one file under `data/` (git-ignored). The app writes nothing else anywhere, except the project's `CLAUDE.md` when the user edits it (R-PROJ-6). |
| R-DATA-2 | **MUST** never write to Claude's files (`~/.claude/**`, the desktop app's data folder). Read-only. |
| R-DATA-3 | **MUST** version every save: the client sends the version it loaded; if the file changed since, the server refuses (409) and returns the current data, and the client adopts it and says so. A stale tab can never overwrite newer data. (Lesson: an old tab silently restored a broken folder path.) |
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
| R-PROJ-3 | **MUST** remember deleted projects (by folder) and never re-import them. Closing is not deleting. |
| R-PROJ-4 | **MUST** let the user add a project by picking a folder: a real folder browser plus the list from R-PROJ-1. The name defaults to the folder name. |
| R-PROJ-5 | ~~Show Git state on the project page.~~ **Removed 2026-10-17:** a project is just its shared folder. The project page has Board and Context tabs and shows no branch, remote or uncommitted-change info. |
| R-PROJ-6 | **MUST** edit the folder's `CLAUDE.md` from the Context tab: read and write the real file, keep line endings, warn before overwriting if it changed on disk since opened (mtime), never commit it. |
| R-PROJ-7 | **MUST** support archive/unarchive, listed under "Archived projects" in the sidebar (read-only while archived, hidden from lists) and delete (removes from Command Center only; never touches the folder). |

**Check:** start a Claude session in a brand-new folder; within 2 minutes it is a project. Delete it; it does not come back. A temp-folder session never becomes a project.

---

## 4. Tasks and boards

| ID | Requirement |
|---|---|
| R-TASK-1 | **MUST** have tasks with: title, description, status, optional due date, optional priority, project (or none = general task), order, history, and an optional linked Claude conversation. There is no owner: any project task can have a Claude conversation (user decision, 2026-10-16). |
| R-TASK-2 | **MUST** use the five columns `Pending → In progress → Waiting for you → In review → Done` on project boards, and `Pending → In progress → Done` on the General tasks board. |
| R-TASK-3 | **MUST** add tasks only through the Add task dialog (title, project, due, priority, details, and a "Start a Claude conversation for this task" checkbox on project tasks). Same dialog everywhere. |
| R-TASK-4 | **MUST** meet the drag-and-drop hard requirement from `SPEC.md`: reorder within a column and move between columns at a chosen position, by mouse, touch and keyboard, with screen-reader announcements. Tested with real mouse drags. |
| R-TASK-5 | **MUST** fix the drag bugs found in review before release: (a) a drop must not undo the "below" slot chosen while dragging; (b) the drag must use live task data, not a snapshot from drag start; (c) the side effect inside the `setDrag` updater must move out (StrictMode safe); (d) the last-hovered target must reset between drags; (e) any future board filter must place a dropped card correctly among hidden tasks; (f) dropping a Review card with an open PR into Done must ask whether to merge or close the PR. |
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
| R-CL-1 | **MUST** start a Claude conversation from any project task in one click: **Start in Claude** on the card and in the drawer, or the checkbox in Add task. No owner choice and no dialog: it opens the desktop app with the task. Branch, worktree, pull request and background runs sit behind **More options**. Dropping a card on In progress just moves it. |
| R-CL-2 | **MUST** use the task as the prompt: title, a blank line, then the description. Editable before starting. |
| R-CL-3 | **MUST** offer two ways to run, default **Claude desktop app**: (a) **Desktop app**: open `claude://code/new?q=<prompt>&folder=<folder>`; the app shows the prompt and the user confirms the folder and presses send. (b) **Background**: `claude -p --session-id <uuid>` in the folder, no window. |
| R-CL-4 | **MUST** tell the user, on the card, what the desktop app is waiting for ("Opened in Claude desktop · confirm the folder and press send") until the session appears. |
| R-CL-5 | **MUST** give up on a desktop launch that never produced a session after 15 minutes: the card goes back to Pending with "Not started in Claude desktop" and a Try again button. |
| R-CL-6 | **MUST** refuse to start when the project has no folder or the folder is gone, with that exact reason. |
| R-CL-7 | **MUST** run Claude on the branch the user chose: current branch, or a new `claude/<task-slug>` branch, optionally in a `git worktree` (default when there are uncommitted changes or another Claude task is running in the repo). |

### 5.2 Linking a session to a task

| ID | Requirement |
|---|---|
| R-CL-10 | **MUST** link a background run by the session id the app chose (`--session-id`). |
| R-CL-11 | **MUST** link a desktop run to the first desktop session record (`claude-code-sessions/**/local_<uuid>.json`, found in `%APPDATA%\Claude` or, for Store installs, `%LOCALAPPDATA%\Packages\Claude_*\LocalCache\Roaming\Claude`) whose `cwd` is the task's folder and whose `createdAt` is after the launch, not already linked to another task. The record gives both ids: `sessionId` (desktop, `local_…`) and `cliSessionId` (transcript). |
| R-CL-12 | **MUST** store the link in the task (both ids), so it survives a server restart and a reload. (Lesson: the POC kept launch info in memory and lost links on restart.) |
| R-CL-13 | **MUST** let the user link an existing session to a task: "Link a session" lists the project's recent Claude sessions (title, last activity, desktop or CLI) and attaches the chosen one. Covers work started in Claude before the task existed. |
| R-CL-14 | **MUST** let the user unlink a session from a task. |
| R-CL-15 | **SHOULD** show "Sessions not linked to a task" per project, with "Make a task from this" (title from the session title). |

### 5.3 Following a session (status)

| ID | Requirement |
|---|---|
| R-CL-20 | **MUST** follow every linked session that is In progress, Waiting or In review, at least every 3 s while the app is open, and catch up immediately on load. |
| R-CL-21 | **MUST** derive status from Claude's own files: live registry `~/.claude/sessions/*.json` (busy/idle, pid alive) when present, otherwise the transcript (`~/.claude/projects/**/<id>.jsonl`, read from the end). |
| R-CL-22 | **MUST** map: Claude calling tools or writing → **In progress** with the current activity ("Editing calc.py", "Running npm test"); Claude ended its turn asking something → **Waiting for you** with its whole question; Claude stopped mid-step for 45 s with no new entries (desktop permission prompt) → **Waiting for you** with "Approve the step in Claude"; Claude ended its turn without asking → **In review** with its final message; new activity after Waiting/In review → back to **In progress**. |
| R-CL-23 | **MUST** detect "asked something" reliably: background runs append a system prompt telling Claude to end with a `[NEEDS INPUT]` line when it needs the user; otherwise a question in the last 300 characters counts. The marker is stripped before display. |
| R-CL-24 | **MUST** show the whole question in the drawer (scrollable) and a shortened one on the card. (Lesson: the POC first cut the start of the question.) |
| R-CL-25 | **MUST** notify when a task starts waiting (in-app notification; **SHOULD** also a Windows notification) and when it finishes. |
| R-CL-26 | **MUST** keep a task linked after Done; moving it out of Done resumes following. |
| R-CL-27 | **SHOULD** use Claude Code hooks (`SessionStart`, `Stop`, `Notification`, `UserPromptSubmit`) posting to the local API for instant updates and exact linking, with polling kept as the fallback. See Open decisions. |

### 5.4 Responding and opening

| ID | Requirement |
|---|---|
| R-CL-30 | **MUST** show **Open conversation** on every card that has a Claude conversation, highlighted as **Respond** while Claude is waiting, and the same in the drawer. Desktop session → opens the desktop app at that conversation (`claude://claude.ai/epitaxy/<local_id>`). Background session → opens the drawer's reply box; the reply runs `claude -p --resume <id>` in the same folder. |
| R-CL-31 | **MUST** have **Open in Claude** on any task with a session: desktop session → `epitaxy/<local_id>`; CLI/background session the app has never seen → `claude://resume?session=<id>` (imports a copy; the UI says "copy"). |
| R-CL-32 | **MUST NOT** run a second Claude process on a session the desktop app owns. Replies to desktop sessions happen in the desktop app. |
| R-CL-33 | **MUST** show the conversation so far in the drawer, read from the transcript: user prompts, Claude's messages, and tool steps collapsed to one line each ("Edited calc.py"). Updates while open. |
| R-CL-34 | **MUST** let the user stop a background run (kill the process; the task goes to Waiting with "Stopped by you"). |

### 5.5 Permissions and safety

| ID | Requirement |
|---|---|
| R-CL-40 | **MUST** run background sessions with an explicit permission mode chosen per project (default `acceptEdits`: edits allowed, anything else needing approval denied). The run dialog shows which mode will be used. |
| R-CL-41 | **MUST** run general-task conversations with read-only tools plus web (`Read`, `Glob`, `Grep`, `WebSearch`, `WebFetch`) in `data/conversations`. |
| R-CL-42 | **MUST** strip the parent Claude Code markers (`CLAUDECODE`, `CLAUDE_CODE_ENTRYPOINT`, `CLAUDE_CODE_SSE_PORT`) from the environment of processes it starts. |
| R-CL-43 | **MUST** treat undocumented deep links (`epitaxy/…`, `resume?session=…`) as fragile: if opening fails or the app version changes behaviour, fall back to `claude --resume <id>` in a terminal and say so. |

**Check (end to end, scripted where possible):**
1. Create a task with a description → Run with Claude (desktop) → press send → within 5 s the card shows Claude's activity and the task stores both session ids.
2. Restart the server → the card still follows the session.
3. Claude asks a question → card in Waiting with the full question → Respond opens that conversation in the desktop app → answer there → card returns to In progress, then In review with the final message.
4. Same flow in Background mode with the reply typed in the drawer.
5. Start a session directly in the desktop app, then "Link a session" from a task → the task follows it.

---

## 6. Git and pull requests

| ID | Requirement |
|---|---|
| R-GIT-1 | **MUST** run all `git`/`gh` commands inside the project folder only, with arguments as arrays. |
| R-GIT-2 | **MUST** create the branch/worktree before Claude starts (R-CL-7) and record it on the task. |
| R-GIT-3 | **MUST** when "Open a pull request when done" is on, open the PR (`gh pr create`) after Claude finishes, link it to the task, and show checks and review state (`gh pr view`), refreshed every minute while open. |
| R-GIT-4 | **MUST** offer Merge only when checks pass (`gh pr merge`); merging moves the task to Done, deletes the branch and removes the worktree. |
| R-GIT-5 | **MUST** offer "Ask Claude to fix" on failing checks: resumes the session with the failing check logs. |
| R-GIT-6 | **MUST** detect and explain missing `gh` or no GitHub auth instead of failing silently. |

---

## 7. Notebooks, meetings and command bar

| ID | Requirement |
|---|---|
| R-NB-1 | **MUST** make the Weekly sync notes assistant real as specified in `SPEC.md`: folder `data/notebooks/<id>/` holding the instructions; one session per week (`--session-id`, then `--resume`); each message carries today's date and the client list; `--json-schema {reply, add[{client, text}], newClients[]}`. **Run lean** so a message costs cents, not dollars: `--tools "" --strict-mcp-config --disable-slash-commands --system-prompt <instructions>` (~1.9K tokens instead of ~53K; Opus ~$0.03, Sonnet ~$0.015 per message, tested 2026-10-16). Model is a setting, default Opus. |
| R-NB-3 | **MUST** create clients the assistant was told to add (`newClients`) before filing its notes, and show each filed note in the reply with Undo. |
| R-NB-2 | **MUST** keep the report plain: client name, then one `- ` bullet per note; no title. |
| R-MEET-1 | **MUST** show today's remaining meetings from Google Calendar via `claude -p` with only the calendar tools allowed, cached in `data/`, refreshed every 10 min and on demand, with "last updated" when stale. |
| R-CMD-1 | **MUST** make the command bar real: plain English through `claude -p` with a JSON schema of allowed actions (add task, start Claude, note, open project); the app performs the action, never Claude directly. |

---

## 8. Quality bar

| ID | Requirement |
|---|---|
| R-Q-1 | **MUST** have unit tests for: status mapping (R-CL-22), question detection (R-CL-23), session linking (R-CL-11, using fixture records and transcripts), order math, data migration, the 409 save path. |
| R-Q-2 | **MUST** have Playwright tests for drag and drop (real mouse events), Add task, and the background Claude loop against a stubbed `claude` binary. |
| R-Q-3 | **MUST** never run tests against the user's real `data/`, `~/.claude` or real project folders: tests use a temp data dir, fixture Claude folders through the R-OS-4 overrides, and a sandbox folder with a long path. |
| R-Q-4 | **MUST** keep the UI responsive with 500 tasks and 50 projects: no O(cards × tasks) lookups per render; status polling reads only the end of each transcript. |
| R-Q-5 | **MUST** meet WCAG 2.2 AA basics: keyboard reachable, visible focus, 44 px targets, labelled controls, column labels use the human status names. |
| R-Q-6 | **MUST** typecheck and lint clean (no new warnings) in CI. |

---

## 9. Not in v1

- Other harnesses (Codex, Cursor…) through a bot-crossing-style adapter interface.
- macOS and Linux.
- A desktop wrapper (Tauri).
- Meeting prep, purpose-based notes, a polished weekly report (removed by the user).
- Syncing data between machines.

---

## Open decisions

These need the user's answer before or during the build.

1. **Hooks (R-CL-27).** Install Claude Code hooks in the global settings for instant updates and exact linking? They would run for every session on the machine. Recommendation: yes, opt-in from Settings, polling stays as fallback.
2. **Background permissions (R-CL-40).** Keep `acceptEdits` (Claude can't run tests or commands), or allow `auto` per project? Recommendation: `acceptEdits` default, `auto` opt-in per project.
3. **Terminal mode.** Dropped from the run dialog in the POC. Bring it back as a third option? Recommendation: no; Background + Desktop cover it, and Open in Claude falls back to a terminal (R-CL-43).
4. **Storage.** One JSON file (POC) or SQLite? Recommendation: JSON until it is slow; the versioned save (R-DATA-3) works for both.
5. ~~**Sample data.**~~ **Decided 2026-10-16:** removed from the live data (backup in `data/backups/`). The live app now holds only the user's real projects.
6. **Desktop launch timeout (R-CL-5).** 15 minutes is a guess; confirm.
