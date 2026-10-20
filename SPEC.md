# Command Center — Spec

> **Historical, not current (note added 2026-10-19 by the tech lead).** This file records the
> early product idea and the POC. Where it differs from the sources below, they win, and some lines
> here are stale (owner field, branches and pull requests, "paused" sessions, the Run task with
> Claude button, 15 s polling). The current sources are:
> - `product/`: what the product does (start with `product/README.md` and `product/decisions.md`).
> - `handoff/`: how it looks and behaves (start with `handoff/README.md`).
> - `REQUIREMENTS.md`: the technical requirements.
> - `plan/`: the build plan and its status (start with `plan/STATUS.md`).

A local dashboard for projects and tasks, Claude Code activity and today's meetings.
Inspired by [bot-crossing](https://github.com/jarrenrocks/bot-crossing): it reads Claude's local
session files the same way, but shows them as a dashboard instead of a 3D world.

## Runtime
- Local web app: React + Vite + Tailwind. The Node API runs inside the Vite dev server as
  middleware, so `npm run dev` starts everything.
- Binds to `127.0.0.1` only. The data stays on this PC.

### POC status (branch `poc`, 2026-10-16)
Real Claude end-to-end works through `server/api.ts` (a Vite plugin):
- Data is saved to `command-center/data/store.json` (git-ignored); the single-file build still uses
  localStorage and the simulator.
- **Run with Claude** starts a real `claude -p` in the project folder (background:
  `--permission-mode acceptEdits`, so edits are allowed and anything else needing approval is denied)
  or an interactive `claude` in a new Windows Terminal tab.
- Status is polled every 3 s from `~/.claude` (live registry + transcript): activity on the card,
  then Waiting (Claude asked; background runs end with a `[NEEDS INPUT]` line) or In review with
  Claude's final message. Replying from the drawer resumes the same session.
- General-task conversations are real (`claude -p --session-id/--resume`, read-only tools).
- Still simulated: branches/worktrees/PRs (Claude runs on the folder's current branch), notebook
  assistant, calendar, folder picker.
- Saves are versioned: a tab with old data is refused (409) and loads the newer data instead of
  overwriting it; tabs also refresh when they regain focus.

## Data (own local store)
- One JSON (or SQLite) file under `data/`. The app writes nothing else anywhere.
- **Project**: `id, name, color, folder, closedAt?`. Claude's instructions are not stored here; they
  live in the folder's `CLAUDE.md`.
- **Task**: `id, projectId? (none = general task), title, description, status, owner ('human' | 'claude'),
  claudeSessionId?, chat? {sessionId, messages}, due?, priority?, createdAt, updatedAt`
- Notes live in **notebooks** (below). The old purpose-based notes (meeting, idea, decision, bug)
  and "Take note for…" were removed at the user's request on 2026-10-15.

## Projects are folders
- Every project points at a folder. Claude runs there, and the folder holds the project's files.
- New project: pick the folder (suggestions come from folders in `~/.claude/projects`). The name comes
  from the folder.
- If it is not a Git repo, Claude edits files in place.
- There is no Code tab and the project page shows no branch or Git info (removed 2026-10-17): a
  project is just its shared folder, with Board and Context tabs.

## CLAUDE.md (instructions per project)
- Each project folder can have a `CLAUDE.md`. Claude Code loads it automatically at the start of
  every conversation in that folder, both for tasks the dashboard runs and for sessions opened in a
  terminal, so it is the single place for "how to work in this project" instructions.
- The **Context** tab has an editor for `<folder>\CLAUDE.md`. It shows the file, saves with Save or
  Ctrl+S, and has Discard. Without a file, **Create CLAUDE.md** starts from a short template
  (about, how to work here, don't). The project header shows a `CLAUDE.md` chip that opens it.
- **New project** has an optional "Instructions for Claude" field that becomes the file.
- The server reads and writes the file directly (UTF-8, keeps existing line endings). It warns
  before overwriting if the file changed on disk since it was opened (compare mtime). In a repo,
  the new or changed file shows up as an uncommitted change. It is never committed automatically.
- Changes apply to the next conversation. Running sessions keep the version they started with.
- Read-only while the project is closed.
- Replaces the old "project brief". Saved briefs migrate into `CLAUDE.md` content.

## Claude and Git
- **Run with Claude** picks the branch: a new branch per task (default `claude/<task-slug>`) or the
  current branch. With a new branch it can use a separate **worktree** (`git worktree add`), which is
  the default when you have uncommitted changes or another Claude task is running in the repo.
- With "Open a pull request when done", Claude pushes and opens a PR (`gh pr create`) into the
  default branch when it finishes. The task moves to In review with the PR linked.
- Failing checks: "Ask Claude to fix" resumes the session with the failing check logs.
- **Merge** (only when checks pass, `gh pr merge`) moves the task to Done, deletes the branch, and
  removes the worktree.
- All Git and `gh` commands run inside the project's folder. Nothing outside it is touched.

## Archiving projects
- **Archive project** (project header, or the Context tab) archives a project: `closedAt` is set and
  nothing is deleted. It leaves the sidebar, Home, Due dates, Waiting for you, the PR card, the
  command bar and the project pickers.
- An archived project opens read-only from **Archived projects** in the sidebar, with an
  **Unarchive project** button. Archiving shows an Undo toast. (Called Close/Reopen until 2026-10-17;
  the data field is still `closedAt`.)
- Running Claude sessions in it are paused (the real app stops the process and keeps the session
  id, so `claude --resume` continues after unarchiving). Open PRs stay open on GitHub.
- Delete stays separate and removes the project from Command Center (never the folder on disk).

## Notebooks (weekly sync notes)
- A **notebook** is a permanent place for one kind of notes, with its own assistant. The first is
  **Weekly sync notes**: notes about each client, reported every Tuesday and covering Wednesday through Tuesday.
  Notebooks are listed in the sidebar with their next due day.
- **Page:** the current week is always open, with one card per client ("Nothing this week" when
  empty). **Previous weeks** is a collapsed section; each past week opens on its own.
  **Copy this week** copies the report as plain text: each client that has notes, then one `- ` bullet
  per note. There is no title or other formatting, and clients with no notes are left out (the user
  asked for this). Each note can be edited, moved to another client or
  deleted (with Undo), and keeps the words you originally typed.
- **Assistant** (side panel): you tell it what happened in your own words. It splits that into one
  fact per note, fixes grammar, and files each under the right client. When the client or a key
  detail is missing it asks first, and files the rest right away. Each reply shows what it filed,
  with Undo. From anywhere, the command bar's `sync: …` or `note: …` sends text to it.
- **⋯ menu** (kept out of the way): **Assistant instructions** (a markdown editor with Reset to
  default) and **Clients** (add, rename, remove). Removed clients keep their past notes. Clients are
  their own list, not linked to projects (the user's decision).
- **Data:** `Notebook {name, dueWeekday, clients[], instructions, entries[{clientId, text, raw, at, cycle}], chat}`.
  `cycle` is the due date (YYYY-MM-DD) of the week the note belongs to.
- **Real backend** (tested 2026-10-15: it asked "Which client is the Okta SSO requirement for…?",
  then filed both notes cleaned up; 2–4 s and about 8¢ per turn):
  - Folder `command-center\data\notebooks\<id>\`, whose `CLAUDE.md` *is* the instructions.
  - One session per week: `claude -p --session-id` for the first message, `--resume` after that.
  - Each message is sent with the client list and today's date, plus
    `--json-schema {reply, add: [{client, text}]}`. The dashboard files `add` and shows `reply`.
  - Tools are disabled, so the assistant can only answer.
- **Re-tested 2026-10-16 (CLI 2.1.302), feasible.** Four turns: fixed typos, filed clear notes, resolved "next Thursday" to a date, asked which client an SSO note was for, remembered the answer on the next turn (`--resume`), asked for a missing discount amount and whether to add an unknown client, then filed both. **Cost depends on context, not just the model:** the default setup loads ~53K tokens per call (the user's MCP connectors, skills, Claude Code's own prompt), about $0.45/message on Opus. The **lean** setup `--tools "" --strict-mcp-config --disable-slash-commands --system-prompt <instructions>` loads ~1.9K tokens: Opus ~$0.03, Sonnet ~$0.015, Haiku ~$0.001 per message, 5–7 s. Haiku misattributed a note once; Sonnet and Opus were correct. Use lean + Opus (or Sonnet to save cost). Not `--bare` (it skips the keychain login).
- A client the assistant adds ("yes add Hooli") must be created by the app: the schema gets `newClients: string[]`, and the app adds those before filing `add`.
- Later, maybe: a reminder on Monday. No polished report: the user wants plain bullets.

## General tasks and conversations
- A task can have **no project** ("General tasks" in the sidebar), for things like "Give Kevin
  feedback about undocumented Jira tickets". You own these; there is no Run with Claude, branch or PR.
  Statuses are Pending, In progress and Done. The page is a board like the project boards (user
  request, 2026-10-16): three columns with the same drag and drop. Tasks are added with the same Add
  task dialog as projects (title, due date, priority, details), with no inline quick-add.
  Cards show the due date (red when overdue).
- Create one from the page, Add task (Project: "No project"), or the command bar (an "add …" that
  names no project, when you are not on a project page).
- **Talk to Claude about this** (task drawer) starts a conversation saved with the task, for
  example "Help Steven understand how the Agent SDK works". The opening message is the title and details,
  and you can edit it before sending. The command bar's "talk to Claude about …" creates the task and
  starts the conversation in one go.
- Real backend (tested 2026-10-15, about 5 s per turn):
  - All conversations run in one folder, `command-center\data\conversations`, which can have its own
    `CLAUDE.md` with general context about you. Sessions are tied to the folder they started in.
  - First message: `claude -p --session-id <new uuid> --output-format json` with the prompt on stdin.
  - Later messages: `claude -p --resume <id> …`. Claude remembers the whole conversation.
  - No `--no-session-persistence`: the transcript stays in `~/.claude/projects/…/<id>.jsonl`, so the
    dashboard can rebuild the messages from it, and **Continue in terminal** runs
    `claude --resume <id>` in that folder. Anything said there shows up in the dashboard too.
  - Tools: read-only plus web (`Read`, `Glob`, `Grep`, `WebSearch`, `WebFetch`). It never edits files.
- If a reply arrives while the task is closed, a toast offers to open it. The row shows the message
  count and "Claude is replying…".
- A general task can be moved into a project later (drawer → Project). The conversation stays with it.
- General tasks appear in Due dates (filter "General tasks") and never in Run with Claude.

## Due dates
- Every task can have an optional due date (Add task, the task drawer, or the command bar: "due Friday").
- The **Due dates** page lists open tasks from all projects by due date, grouped Overdue, Today,
  Tomorrow, Next 7 days, Later, then a collapsed "No due date" list. It has a project filter, and a row
  opens the task. The sidebar badge counts tasks due today or overdue.

## Task statuses (kanban columns)
`Pending → In progress → Waiting for human → In review → Done`

For Claude-owned tasks the status is detected automatically, polling every ~15 s:

| Detected from Claude session | Status |
| --- | --- |
| Live process (`~/.claude/sessions/*.json`) and transcript recently changed | In progress |
| Live process, last assistant message called no tool (turn handed back) | Waiting for human |
| Session finished/idle without a pending question | In review |
| Marked done manually | Done |

Transcripts: `~/.claude/projects/<encoded-cwd>/<sessionId>.jsonl`. Read-only, never written.
Human-owned tasks are moved by hand (drag and drop).

### Drag and drop (hard requirement)
- Any card can be dragged to **reorder it within its column** or **move it to another column at a
  chosen position**. Cards make room where it will land, and the target column is highlighted.
- Mouse: press anywhere on the card and move 5 px (a plain click still opens the task). Touch: press
  and hold 200 ms. Keyboard: focus the card's grip, then Space to pick up, Up/Down within a column,
  Left/Right to the next column, Space to drop, Escape to cancel. Screen readers hear each step.
- Each task stores `order` (a number; lower is higher up). A drop sets it halfway between the two
  neighbours, so only the moved task changes. When the gap gets too small, the column is renumbered.
- A task that changes column on its own (Claude finished, Mark done, a status picked in the drawer)
  goes to the top of its new column. New tasks go to the bottom of Pending.
- Dropping a Claude task that hasn't started onto In progress opens Run with Claude instead of moving it.
- Order is kept with the owner filter on: the card lands between the visible neighbours.
- Closed projects can't be dragged. Built with dnd-kit (`@dnd-kit/core`, `@dnd-kit/sortable`).

## Quick commands
- **Command bar** (plain English, handled by the local `claude -p` CLI), e.g.
  "add a task to Dashboards: hook up calendar, due Friday".
- **Buttons:**
  - **Add task**: a quick form.
  - **Run task with Claude**: starts a Claude Code session in the project folder with the
    task as the prompt, and links the session to the task.

## Meetings (Google Calendar via Claude's Google Calendar connector)
- The server runs `claude -p` with only `mcp__claude_ai_Google_Calendar__list_events` and
  `list_calendars` allowed, and asks for today's remaining events as a JSON array of
  `{title, start, end, joinUrl}`. Tested working; each call takes about 10 s.
- The result is cached in `data/` and refreshed every 10 min, plus a manual refresh. When Claude
  is slow or unavailable, the panel shows the cached list with a "last updated" time.
- Only sees calendars connected to the claude.ai account (currently jramirez14.8@gmail.com).
- Shows the rest of today's meetings: time, title, a countdown to the next one, and a Join link.
- No meeting prep: removed by request on 2026-10-15.

## Open later
- Open/resume a linked Claude session (`claude://` deep link or `claude --resume` in a terminal).
- Other harnesses (Codex, etc.) via an adapter interface like bot-crossing's `server/harnesses/`.
