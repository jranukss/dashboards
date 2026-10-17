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
| R-RUN-2 | **MUST** bind to `127.0.0.1` only and refuse requests whose `Origin` is not the app's own page. Any state-changing request with no `Origin` is refused. |
| R-RUN-3 | **MUST** run on Windows 11 first (the user's machine). Paths, process launch and deep links are written for Windows; macOS/Linux are LATER. |
| R-RUN-4 | **MUST** declare and check the Node version it needs at startup, with a clear message. (Lesson: bot-crossing needed Node 22.13 for `node:sqlite`; the machine has 22.12.) |
| R-RUN-5 | **MUST** start only processes it needs (`claude`, `git`, `gh`, the OS URL opener) with argument arrays, never a shell string. URLs are opened with `rundll32 url.dll,FileProtocolHandler` (not `cmd /c start` or `explorer`, which mangle `&` and `%`). |
| R-RUN-6 | **MUST** canonicalize every folder path to its long form before use (`realpath`). Windows 8.3 short paths (`C:\Users\JUANRA~1\…`) make Claude Code refuse to read files. |

**Check:** a request from another origin gets 403; `npm start` on a fresh clone serves the app; a project whose folder was given as an 8.3 path still runs Claude successfully.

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
| R-PROJ-5 | **MUST** show real Git state for repo folders: current branch, default branch, remote, uncommitted changes, ahead/behind, recent commits (from `git`). Non-repos show "Plain folder" and offer `git init`. |
| R-PROJ-6 | **MUST** edit the folder's `CLAUDE.md` from the Context tab: read and write the real file, keep line endings, warn before overwriting if it changed on disk since opened (mtime), never commit it. |
| R-PROJ-7 | **MUST** support close/reopen (read-only while closed, hidden from lists) and delete (removes from Command Center only; never touches the folder). |

**Check:** start a Claude session in a brand-new folder; within 2 minutes it is a project. Delete it; it does not come back. A temp-folder session never becomes a project.

---

## 4. Tasks and boards

| ID | Requirement |
|---|---|
| R-TASK-1 | **MUST** have tasks with: title, description, status, owner (me / Claude), optional due date, optional priority, project (or none = general task), order, history, linked Claude session. |
| R-TASK-2 | **MUST** use the five columns `Pending → In progress → Waiting for you → In review → Done` on project boards, and `Pending → In progress → Done` on the General tasks board. |
| R-TASK-3 | **MUST** add tasks only through the Add task dialog (title, project, due, priority, details, who handles it, "Start Claude now"). Same dialog everywhere. |
| R-TASK-4 | **MUST** meet the drag-and-drop hard requirement from `SPEC.md`: reorder within a column and move between columns at a chosen position, by mouse, touch and keyboard, with screen-reader announcements. Tested with real mouse drags. |
| R-TASK-5 | **MUST** fix the drag bugs found in review before release: (a) a drop must not undo the "below" slot chosen while dragging; (b) the drag must use live task data, not a snapshot from drag start; (c) the side effect inside the `setDrag` updater must move out (StrictMode safe); (d) the last-hovered target must reset between drags; (e) with the owner filter on, the new order must account for hidden tasks; (f) dropping a Review card with an open PR into Done must ask whether to merge or close the PR. |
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
| R-CL-1 | **MUST** start Claude from a task (card button, drawer, Add task "Start Claude now", or dropping a Claude task onto In progress). |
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
| R-CL-30 | **MUST** show a **Respond** button on every Waiting card and in the drawer. Desktop session → opens the desktop app at that conversation (`claude://claude.ai/epitaxy/<local_id>`). Background session → opens the drawer's reply box; the reply runs `claude -p --resume <id>` in the same folder. |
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
| R-NB-1 | **MUST** make the Weekly sync notes assistant real as specified in `SPEC.md` (folder `data/notebooks/<id>/` whose `CLAUDE.md` is the instructions; one session per week; `--json-schema {reply, add[{client, text}]}`; no tools). |
| R-NB-2 | **MUST** keep the report plain: client name, then one `- ` bullet per note; no title. |
| R-MEET-1 | **MUST** show today's remaining meetings from Google Calendar via `claude -p` with only the calendar tools allowed, cached in `data/`, refreshed every 10 min and on demand, with "last updated" when stale. |
| R-CMD-1 | **MUST** make the command bar real: plain English through `claude -p` with a JSON schema of allowed actions (add task, start Claude, note, open project); the app performs the action, never Claude directly. |

---

## 8. Quality bar

| ID | Requirement |
|---|---|
| R-Q-1 | **MUST** have unit tests for: status mapping (R-CL-22), question detection (R-CL-23), session linking (R-CL-11, using fixture records and transcripts), order math, data migration, the 409 save path. |
| R-Q-2 | **MUST** have Playwright tests for drag and drop (real mouse events), Add task, and the background Claude loop against a stubbed `claude` binary. |
| R-Q-3 | **MUST** never run tests against the user's real `data/` or real project folders: tests use a temp data dir and a sandbox folder with a long path. |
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
5. **Sample data.** Remove the prototype's sample projects/tasks from the user's current data when moving to the real build? Recommendation: yes, after a backup.
6. **Desktop launch timeout (R-CL-5).** 15 minutes is a guess; confirm.
