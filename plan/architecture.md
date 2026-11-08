# Command Center v1: architecture

Owner: tech lead. The Settings "Windows notifications" row was drawn later the same day on canvas `1792466428-2036` (TR-003). Written 2026-10-19 from `product/` (all of Q-001 to Q-051 settled), `handoff/` (design system `1792460871-f248`, canvas `1792460890-ff28`; both checked against the published artifacts on 2026-10-19, and the working copies in `design/` are byte-identical), `REQUIREMENTS.md`, and the POC on branch `poc` at `9ae85f8`.

Each section names the expertise that drove the choice. Significant choices are ADRs in `adr/`.

## 1. Shape of the system

```
Browser tab(s)  ──HTTP + SSE──►  one Node process on 127.0.0.1:5280
  React 19 app                     ├─ http/      guard (R-RUN-2), router, JSON bodies (4 MB cap), SSE
  (src/)                           ├─ store/     the one JSON store, commands, migrations, backups
                                   ├─ claude/    transcripts, live registry, desktop records, status,
                                   │             linker, follower, runs, lean CLI calls, deep links, hooks
                                   ├─ projects/  import, CLAUDE.md
                                   ├─ calendar/  agenda via claude -p
                                   ├─ notebook/  weekly sync Assistant
                                   ├─ command/   command-bar parser
                                   └─ host/      everything OS-specific (R-OS-*): paths, exe lookup,
                                                 resolveFolder, opener, terminal, processes, files,
                                                 folder picker, machine report
                 reads (never writes) ~/.claude/** and the desktop app's data folder
                 writes data/**, project CLAUDE.md files, and only its own hook entries (R-DATA-2 exception)
```

- **One process** (ADR-001). `npm run dev` mounts the API in Vite as a plugin, as the POC does. `npm start` runs `dist-server/main.js`, which serves `dist/` and the same API. Both use one framework-free handler, `createApp(config)`, so dev and daily use behave the same. (Backend, local runtime.)
- **The server owns the data** (ADR-003). The client sends typed commands and receives changes over Server-Sent Events. Server-side jobs also change data: status following, project import, archive stopping runs, hook events, the Assistant filing notes. If two writers each replaced the whole document, as the POC does, they would turn every 3 s status change into a 409. (Data.)
- **Shared pure code** in `command-center/shared/`: types, status keys, order math, dates (week cycle, due groups, durations), counts and selectors. It is imported by both the client and the server, and unit-tested once.

## 2. Folder layout (target)

```
command-center/
  shared/            model.ts, status.ts, order.ts, dates.ts, counts.ts, commands.ts (command types), report.ts (the week report, T10.05)
  server/
    main.ts          npm start entry (static dist/ + API), Node version check (R-RUN-4)
    vite-plugin.ts   dev entry: mounts createApp in Vite
    app.ts           createApp(config): route table
    config.ts        env overrides (R-OS-4), resolved once at startup (R-OS-5)
    http/            guard.ts, router.ts, body.ts, sse.ts
    host/            paths.ts, locate.ts, folders.ts, opener.ts, terminal.ts, processes.ts,
                     files.ts, folderPicker.ts, windowFocus.ts, machine.ts
    store/           store.ts, persist.ts, migrate.ts, commands/*.ts, backups.ts, watch.ts
    claude/          transcript.ts, registry.ts, desktop.ts, status.ts, linker.ts, follower.ts,
                     runs.ts, cli.ts, deeplinks.ts, conversation.ts, hooks/{install.ts,endpoint.ts,script.ts}
    projects/        import.ts, claudeMd.ts
    calendar/        agenda.ts
    notebook/        assistant.ts (the week report is shared/report.ts, used by the page and the server)
    command/         parse.ts, schema.ts
  src/
    ds/              the CC design system ported to TSX (atoms/, molecules/, organisms/, templates/,
                     styles/tokens.css, styles/cc.css, icons.ts), gallery at /__ds (dev only)
    app/             main.tsx, routes.tsx, providers (data, toasts, theme), AppShell wiring
    data/            client cache, api client, SSE, hooks (useTask, useBoard, …), live-change tracker
    features/        board (drag layer, Move menu), drawer, dialogs, command-bar, toasts, notifications
    pages/           Home, ProjectBoard, ProjectContext, GeneralTasks, DueDates, WeeklySync, Settings
  tests/
    e2e/             Playwright specs
    fixtures/        claude-home/, desktop/, settings-json/, poc-store.json, stub-claude.mjs, sandbox.ts
  data/              (git-ignored) cc-store.json, backups/, conversations/, notebooks/weekly-sync/, hooks/
```

## 3. Data model and storage

**Storage: one JSON file, `data/cc-store.json`** (ADR-002). Juan settled "a local JSON store" on 2026-10-14. The numbers agree: 500 tasks, 50 projects and a year of notes come to about 2 MB, and a full rewrite takes a few milliseconds. SQLite would also need Node ≥ 22.13 for unflagged `node:sqlite`, and this machine runs 22.12.0. The new file name keeps the POC's `data/store.json` untouched, so the POC still runs from `poc` (TQ-001). The first start imports `store.json` through the migration chain (R-DATA-6).

```ts
// shared/model.ts (schemaVersion 4; the POC's localStorage was v3)
type Status = 'pending' | 'progress' | 'waiting' | 'review' | 'done'   // same keys as the DS
type Priority = 'none' | 'low' | 'medium' | 'high'
type ProjectColor = 'cobalt' | 'violet' | 'green' | 'amber' | 'rose' | 'teal'

interface Store {
  schemaVersion: 4
  projects: Project[]; tasks: Task[]; notebooks: Notebook[]
  deletedFolders: string[]          // canonical, compared per R-OS-12 (R-PROJ-3)
  pendingDeletes: PendingDelete[]   // project/task deletes whose Undo toast still shows
  settings: Settings
  calendar?: CalendarCache
  meta: { hooks?: HooksRecord; hooksNoticeClosed?: boolean; lastProjectId?: string; importedPocAt?: number }
}
interface Project { id; name; color: ProjectColor; folder: string; createdAt; closedAt?; allowCommands?: boolean; rev }
interface Task {
  id; projectId?: string; title; details; status: Status; priority: Priority; due?: string /*YYYY-MM-DD*/
  order: number; createdAt; updatedAt; doneAt?: number; history: { at; status: Status; text }[]
  session?: TaskSession; chat?: TaskChat; rev
}
interface TaskSession {
  kind: 'desktop' | 'background'; folder: string; prompt: string; startedAt: number
  launch?: { at: number }                     // desktop launch still pending (R-CL-4, R-CL-5)
  cliSessionId?: string; desktopSessionId?: string   // R-CL-12
  permissionMode?: 'acceptEdits' | 'auto'; model?: string; pid?: number
  stopped?: { by: 'you' | 'archive'; at: number }    // R-CL-34, Q-008, Q-038
  manualMoveAt?: number                        // Q-004: a manual move sticks until activity after this
  lastActivityAt?: number; question?: string; askedAt?: number; finalText?: string
}
interface TaskChat { sessionId: string; startedAt: number; messages: { from: 'you' | 'claude'; text; at; failed?: boolean }[] }
interface Notebook { id: 'weekly-sync'; name; dueWeekday: 2; clients: { id; name; removedAt? }[]; instructions: string
  entries: { id; clientId; text; raw; at; cycle /* due Tuesday YYYY-MM-DD */ }[]
  chat?: { cycle; sessionId; messages: { from: 'you' | 'assistant'; text; at; filed?: string[]; undone?: string[]; failed?: boolean }[] } }
interface Settings { openIn: 'desktop' | 'terminal'; terminal: 'wt' | 'cmd'; assistantModel: 'opus' | 'sonnet' | 'haiku'
  theme: 'system' | 'light' | 'dark'; notifications?: 'on' | 'off' }
```

- **Live state is not persisted.** Activity text, "Writing a reply", working minutes and "Claude is replying…" live in an in-memory `LiveMap` keyed by task id and are pushed over SSE. Only facts that must survive a restart go into the task: status transitions, links, question, final text, pid. This keeps the file quiet and the history meaningful.
- **Ordering:** `order` is a float. A drop sets it halfway between its neighbours. When the gap is too small (< 1e-6), the column is renumbered in steps of 1024. Changing column on its own puts a task on top (`min - 1024`); a new task goes to the bottom of Pending (`max + 1024`). The POC's `lib/order.ts` moves into `shared/order.ts` with tests.
- **Done window (Q-005):** `doneAt` is set when a task enters Done and cleared when it leaves. Every count and lane uses `shared/counts.ts`, so the consistency rules in `product/README.md` hold by construction.
- **Writes:** debounced 50 ms, whole file, temp file `cc-store.json.<pid>.<n>.tmp`, then rename (R-OS-60, R-DATA-5). A rolling backup goes to `data/backups/` (last 10 saves and anything from the last 7 days, R-DATA-7).
- **External edits:** `fs.watch` plus a content hash. A change the server didn't write is reloaded through `migrate()`; every record's `rev` is bumped and clients get `reload` (R-DATA-3, R-DATA-4).
- **Migration (R-DATA-6):** each step is a pure `vN → vN+1` function, tested on a fixture. The POC import drops `owner`, `git`, `pr`, PR and branch fields and simulator fields, and maps `in_progress → progress`. It turns the POC's `session.real` sessions into `TaskSession` and keeps `chat`, notebooks and `ignoredFolders → deletedFolders`. Seed data never ships (R-DATA-8).
- **Hosting later (infrastructure and AWS expertise, not v1):** `store/` sits behind a `StoreBackend` interface with `load()`, `save(snapshot)` and `watch()`, and commands are already per-record with revisions. A hosted version could map records to DynamoDB items (`pk = user`, `sk = task#id`, conditional writes on `rev`) without touching command logic. `host/` and `claude/` would stay a local agent, because they read local files. Nothing in v1 depends on this.

## 4. API surface

All under `/api`. Every request passes the guard (§8).

| Method and path | Purpose | Notes |
| --- | --- | --- |
| `GET /api/state` | Full snapshot `{ store, live, machine, rev }` | First load and after reconnect |
| `GET /api/events` | SSE stream: `changes {records, deleted, rev}`, `live {taskId, …}`, `reload`, `toast-worthy events` (question, finished, replied, filed) | Heartbeat every 15 s; client reconnects and refetches state |
| `POST /api/commands` | `{ type, payload, expect }` → `200 {rev, changed}` or `409 {current}` | Typed commands in `shared/commands.ts` (§4.1) |
| `GET /api/machine`, `POST /api/machine/check` | Machine report (R-OS-5, R-OS-6), Check again | |
| `POST /api/folders/check` | resolveFolder result and reason (R-OS-10, R-OS-11, R-PROJ-2); the plain ok answer also says `claudeMd: boolean` | Used on blur in New project and Change folder |
| `GET /api/folders/suggestions` | Folders Claude worked in that are not projects | |
| `POST /api/folders/pick` | Native folder dialog (ADR-008) | Returns `{path}` or `{cancelled}`; `CC_FOLDER_PICK_RESULT` stands in for the dialog in tests (T05.03) |
| `GET/PUT /api/projects/:id/claude-md` | Read `{text, eol, mtime, exists}`; PUT without `expectMtime` creates only (`wx`, 409 when the file exists; T05.03), with `expectMtime` overwrites (409 when changed; T05.05) | R-PROJ-6, R-OS-61 |
| `POST /api/open` | `{target: 'folder' \| 'conversation' \| 'copy' \| 'terminal', taskId?, projectId?}` | Deep links and opener (ADR-007) |
| `POST /api/claude/start` | Start in Claude, desktop or background (R-CL-1 to R-CL-6, R-CL-40) | |
| `POST /api/claude/reply`, `/stop`, `/retry` | Background reply (R-CL-30), Stop (R-CL-34), Try again (R-CL-5) | |
| `GET /api/tasks/:id/transcript` | Conversation rebuilt from the transcript (R-CL-33) | Read from the end; paged |
| `POST /api/conversations/:taskId/send` | General-task message (R-CL-41) | Async; the reply arrives over SSE |
| `POST /api/notebook/send` | Assistant message (R-NB-1) | Async; filing arrives over SSE |
| `POST /api/command/parse` | Command bar text → proposed action (R-CMD-1) | 20 s timeout |
| `POST /api/calendar/refresh` | Manual refresh, deduped (AgendaPanel AC4) | |
| `POST /api/hooks/install`, `/remove` | Settings → Claude | |
| `POST /api/hooks` | Hook events from the hook script | The R-RUN-2 exception: token, no Origin (ADR-009) |

### 4.1 Commands and concurrency (ADR-003)

- A command names the records it touches and what it expects:
  - Field patches: `{ type: 'task.patch', id, set: { details }, expect: { details: <old> } }`. The server refuses only when an expected field changed, so a status change from Claude never breaks an edit to the details.
  - Moves: `{ type: 'task.place', id, status, beforeId?, afterId?, expect: { status, order } }`.
  - Lifecycle commands (`project.archive`, `project.delete`, …): `expect: { rev }`.
- **409** returns the current versions of the records involved. The client adopts them, re-renders and shows the info toast "Loaded newer data saved in another tab". Where the flow says so ("Press Add task again", the drawer's "Your change is still here"), the dialog or field keeps what Juan typed.
- **Command list (v1):**
  - Tasks: `task.create`, `task.patch`, `task.place` (drag and the Move menu), `task.move` (status only, to the top), `task.delete` and `task.undoDelete`.
  - Projects: `project.create`, `project.patch`, `project.changeFolder`, `project.archive` / `project.unarchive` / `project.undoArchive`, `project.delete` / `project.undoDelete`, `pendingDelete.finalize`.
  - Notebook: `notebook.patchEntry`, `notebook.deleteEntry` / `undo`, `notebook.clients.*`, `notebook.instructions`.
  - Settings and notices: `settings.patch`, `meta.closeHooksNotice`.
- **Undo** (Q-047): a delete marks the record and adds a `pendingDelete` row. Undo removes it. Closing or replacing the toast sends `finalize`. The server also finalizes pending deletes on start and when the SSE connection that created them closes, which covers "reloaded or closed". A deleted project's folder joins `deletedFolders` only at finalize (R-PROJ-3). Imports skip folders with a pending delete.

## 5. Claude integration (AI engineering)

### 5.1 Reading Claude's files (R-CL-21, R-OS-1, R-OS-2, R-OS-40, R-OS-50 to R-OS-52)
- `claude/transcript.ts` reads `<home>/projects/*/<id>.jsonl` from the end (`readTail`, 192 KB, partial line dropped). It returns `{ activity, lastText, endedTurn, desktop, lastActivityAt, turns }`, which is the POC's `readTranscript` and `describeTool` ported as-is with fixtures. Transcript paths are cached by id.
- `claude/registry.ts` reads `<home>/sessions/<pid>.json`, and an entry is live only if `process.kill(pid, 0)` succeeds.
- `claude/desktop.ts` lists `claude-code-sessions/**/local_*.json` under the resolved desktop folder (classic or MSIX, R-OS-2). It caches by directory mtime, so a 3 s poll doesn't re-read hundreds of files.
- `claude/status.ts` is pure: `(transcriptInfo, registry, run, hookEvents, now) → { status, activity, question?, finalText? }`. It implements R-CL-22 and R-CL-23 exactly:
  - The `[NEEDS INPUT]` marker for background runs, else a `?` in the last 300 characters.
  - The marker is stripped.
  - Desktop sessions stalled for 45 s become "Approve the step in Claude". With hooks installed, the `Notification` hook's permission event replaces the 45 s guess, so a long `npm test` no longer looks like a question.

### 5.2 The follower (R-CL-20, R-CL-22, R-CL-26, Q-004, Q-039, Q-043)
- `claude/follower.ts` runs in the server every 3 s for every task whose session is In progress, Waiting, In review or Done-but-linked, archived projects included. It also runs at once on start and on any hook event.
- **Transitions** are written to the task: the new status, the top of the lane, history "Moved to ‹status› by Claude", question and askedAt, finalText. Live details go to the `LiveMap`.
- **Manual move (Q-004):** a manual move records `session.manualMoveAt = now`. The follower changes the status only when `lastActivityAt > manualMoveAt`; then it clears `manualMoveAt`.
- **Pending desktop launch:** `session.launch` means not linked yet. The linker (R-CL-11) matches the first unlinked desktop record in the same folder with `createdAt ≥ launch.at - 2 s`, oldest launch first. The POC's transcript-scan fallback stays. Any hook event (usually `SessionStart`) runs the follower at once, and the launch links as soon as the desktop record with that `cliSessionId` is read (ADR-009, amended 2026-11-08); a hook never links by folder alone. Moving the card out of In progress deletes `session` entirely, which cancels the launch (Q-043).
- **Events** raised to the client: `question` (once per `askedAt`), `finished`, `replied`. Archived projects raise none (Q-039).

### 5.3 Starting and running (R-CL-1 to R-CL-6, R-CL-10, R-CL-34, R-CL-40, R-CL-42, R-OS-24)
- **Desktop:** `resolveFolder` (R-CL-6), then the prompt (title, a blank line, details), capped at 14,000 characters with a cut note. Then `claude://code/new?q=…&folder=…` through the opener. The task goes to the top of In progress with `session = {kind: 'desktop', launch: {at}}`.
- **Background:** spawn `claude -p --output-format json --session-id <uuid> --permission-mode <acceptEdits|auto> --append-system-prompt <NEEDS INPUT rule>` with the prompt on stdin.
  - The process is a child of the server; its pid is stored on the task.
  - A reply uses `--resume <id>`.
  - Stop uses `taskkill /PID <pid> /T /F` on Windows (`claude` may have child tool processes; `process.kill` alone would orphan them), then sets status Waiting with "Stopped by you" (R-CL-34).
  - After a server restart, a stored pid that is still alive is adopted, and the status keeps coming from the transcript.
  - The `auto` permission mode exists in CLI 2.1.304 (`claude --help`, 2026-10-19).
- **Executable:** `host/locate.ts` (R-OS-3). Spawned with argument arrays and `windowsHide`, never a shell. `childEnv()` strips `CLAUDECODE`, `CLAUDE_CODE_ENTRYPOINT` and `CLAUDE_CODE_SSE_PORT` (R-CL-42). `CC_CLAUDE_BIN` points at a `.mjs` stub, run with `process.execPath` (Node refuses to spawn `.cmd` files without a shell since CVE-2024-27980).

### 5.4 Opening things (R-CL-30, R-CL-31, R-CL-32, R-CL-43, R-OS-20 to R-OS-34; ADR-007)
- **Desktop session:** `claude://claude.ai/epitaxy/<local_id>`. Command Center never starts a process on it.
- **Background or general session:**
  - With Settings → Open in = desktop: `claude://resume?session=<cliId>` ("Open a copy in Claude").
  - With Settings → Open in = terminal: `claude --resume <id>` in `wt.exe -d <folder>`, else `cmd.exe /c start "" cmd.exe /k …`. The launch counts only if the process is alive after 120 ms (R-OS-32).
- **Fallback (TR-001, accepted):** used when no `claude:` handler is registered (`reg query HKCU\Software\Classes\claude` and HKLM) or the opener fails to start. Resume then falls back to a terminal with the toast "Opened in a terminal because Claude desktop didn't respond". A new launch shows "Couldn't start Claude: ‹reason›" and stays Pending.
- **R-OS-34:** a session with no folder on record is refused with its message.

### 5.5 Lean `claude -p` helper calls (R-NB-1, R-CMD-1, R-MEET-1)
- `claude/cli.ts` exposes `printJson({ args, cwd, prompt, schema?, model?, timeoutMs })`. It handles the timeout (kills the process tree), non-JSON output, `is_error`, and stderr in the error.
  - The lean preset is `--tools "" --strict-mcp-config --disable-slash-commands --system-prompt <…>`: about 1.9K tokens of context instead of about 53K (SPEC, tested 2026-10-16). It is not `--bare`, which skips the keychain login.
  - Every call logs `{kind, model, ms, cost_usd}` from the CLI's JSON result to `data/logs/claude-calls.jsonl` (rotated at 1 MB). This is the observability for token cost.
- **Weekly sync Assistant:** lean preset, plus `--json-schema {reply, add[{client,text}], newClients[]}`, plus `--session-id` on the week's first message and `--resume` after. The model is from Settings (default Opus), the cwd is `data/notebooks/weekly-sync`, and each message carries today's date and the client list. `newClients` are created first, then `add`. Unknown clients are never filed. A reply that doesn't match the schema means "The Assistant's answer couldn't be read. Try again."
- **Command bar:** lean preset plus `--json-schema` of the six actions (Q-020), with active projects and open tasks in the prompt (titles and ids only). 20 s timeout. The model is the one chosen in Settings (TQ-002 B). Claude only proposes; the client shows "Claude understood" and the app runs the command on Enter.
- **Calendar:** cannot use `--strict-mcp-config`, because the Google Calendar connector comes from the claude.ai account. Instead it uses `--tools ""`, `--allowedTools mcp__claude_ai_Google_Calendar__list_events,mcp__claude_ai_Google_Calendar__list_calendars`, `--disable-slash-commands`, a short `--system-prompt`, and a JSON schema `{events[{title,start,end,joinUrl,meta}]}`.
  - Refreshes every 10 min while at least one tab is connected over SSE, and at once when a tab connects to a cache older than 10 min. A manual refresh joins one running call. At local midnight the list empties and a refresh runs.
  - The model is the one chosen in Settings (TQ-002 B). Spike T09.03 measures flags, speed and the cost of each model first, and Settings shows the 7-day spend (T12.06).
- **General-task conversations (R-CL-41):** `claude -p --session-id/--resume` in `data/conversations` with `--allowedTools Read Glob Grep WebSearch WebFetch` (POC, tested). Messages are rebuilt from the transcript, so "Continue in terminal" turns show up too.

### 5.6 Hooks (R-CL-27, Q-042, Q-044; ADR-009)
- **Installer** (`claude/hooks/install.ts`):
  - Reads `<CLI home>/settings.json` and backs it up to `data/backups/claude-settings-<date>.json`.
  - Appends one entry per event (`SessionStart`, `Stop`, `Notification`, `UserPromptSubmit`) whose command is `"<process.execPath>" "<data>/hooks/cc-hook.mjs" --command-center-hook`.
  - Marker entries are replaced in place, never duplicated.
  - Writes atomically and abandons the write if the mtime changed.
  - Invalid JSON or a file that isn't writable: nothing is written, and the reason is recorded.
  - Removal deletes marker entries only and cleans up empty containers only if Command Center created them.
  - `meta.hooks = {state, installedAt | removedAt, reason}`. "Removed" is sticky (Q-044).
- **Script:** reads `data/hooks/config.json {port, token}` and the event JSON on stdin, picks `{hook_event_name, session_id, cwd, transcript_path, notification_type, source}` and drops the rest (`prompt` and `last_assistant_message` hold conversation text), POSTs to `127.0.0.1:<port>/api/hooks` with a 700 ms timeout, ignores every error, prints nothing and exits 0 within 1 s (node start-up timed in T12.04).
- **Endpoint:** token checked in constant time (`crypto.timingSafeEqual`); 403 without it. It picks the same fields and ignores unknown keys (never 400 for extra keys), accepts events for sessions with no task, and treats the first event of any type from an unseen session as its start. It nudges the follower; a pending launch links only to the desktop record whose `cliSessionId` equals the event's `session_id` (`sameFolder` for paths). Only `notification_type === "permission_prompt"` means Waiting at once. It never edits tasks itself and never logs payload text.
- **Settled by spike T12.02 (2026-11-08, ADR-009 amended):**
  - the command line is parsed by Git Bash; double-quoted backslash paths with spaces work; `$`, backticks and a backslash before them are escaped by the installer;
  - desktop Code sessions fire `SessionStart`, `UserPromptSubmit` and `Stop`, with `session_id` = the record's `cliSessionId` and the record's `cwd`;
  - the permission `Notification` is `notification_type: "permission_prompt"` (CLI); from a desktop session it is still unobserved (needs a non-`auto` desktop session with Juan, in T12.04 QA or T13.04);
  - hooks take effect in already-running sessions, and fire for every session on the machine.

## 6. Frontend (React 19, Vite 8, Tailwind v4, dnd-kit)

- **Design system port (ADR-004):** the 44 `CC` components in `design/system/project/components/bundle.js` (plain JS on `window.React` 18) are ported one to one to typed TSX in `src/ds/`. Props come from `index.d.ts`, class names and DOM structure stay the same, and `bundle.css` and `tokens.css` are reused.
  - Raw px values (F-078) are mapped to tokens during the port, with new tokens added where none fits. That covers radii 8/9/5/12, font sizes 13/14/15/22, heights 22/36/40 and gaps 2/6/10, and each new token is listed in the ticket evidence.
  - Fonts are self-hosted from `@fontsource-variable/*` packages, so nothing loads from the network at runtime.
  - Tailwind v4 stays only for page-level layout glue, with its theme mapped to the CC tokens by `@theme inline`, which points at the design system's own unprefixed names (`--color-ink: var(--ink)`, `--spacing-N: var(--space-N)`); tokens are never renamed. Components never use Tailwind classes.
  - The layering rules hold: components take props and never fetch.
  - A dev-only gallery route `/__ds` renders every component's states for screenshots.
- **Routing:** `react-router` 7 in declarative mode.
  - Routes: `/`, `/projects/:id`, `/projects/:id/context`, `/general`, `/due`, `/notebooks/weekly-sync`, `/settings` (`#machine`).
  - The drawer is the `?task=<id>` search param, so Back closes it and a link reopens it (task-drawer.md).
- **Client data:** `src/data/cache.ts` holds the snapshot and applies SSE changes.
  - Components read through `useSyncExternalStore` selectors over memoized indexes (tasks by project and status, counts), so nothing is O(cards × tasks) per render (R-Q-4).
  - It refetches on focus (R-DATA-4) and on SSE reconnect.
  - A server-unreachable state drives the warning banner and disables saving controls.
- **Pulse on change only (Q-048, Q-051):** `useLiveChange(key, state)` returns `pulse = true` only when the state changes while mounted, never on first render. LiveDot's CSS runs three 1.6 s pulses; reduced motion never pulses.
- **Toasts (ADR-010):** one region and a queue of `{persistent, hasAction}` messages.
  - Without an action: 5 s, paused on hover or focus. With an action: no timer.
  - The question toast steps aside, waits behind action toasts, and merges into "Claude needs answers in N tasks" (Q-046, Q-047, Q-050).
  - Ctrl+Z runs Undo outside text fields.
  - The region moves left of the drawer while the drawer is open.
- **Board owns its cards' handlers and status (T03.08, 2026-10-26):** the ported DS `Board` differs from bundle.js, where a task's own props won.
  - Every card gets its lane's `status`. A task's own `status` is ignored.
  - When the board has `onOpenTask` or `onTaskAction`, it wins over the task's `onOpen` or `onAction`. The task's own handler is only a fallback when the board has none.
  - When the board has `onMove` and is not `readOnly`, the board builds the Move menu, and the task's `moveMenu` is ignored.
  - `readOnly` is the board's OR the task's.
  - Everything else is passed through per task: `action`, `actionLoading`, `live*`, `question`, `due*`, `dragging`, `onGripKeyDown`.
  - So pages and `DragBoard` pass handlers once, at board level: `onOpenTask(task)` opens the drawer, `onTaskAction(task)` dispatches on `task.action` (start, open, respond, retry), and `onMove` handles moves. The card props they build from store tasks never set `onOpen`, `onAction`, `status` or `moveMenu`. The lane a task sits in comes from the store's status.
- **Drag layer (hard requirement):**
  - `features/board/DragBoard.tsx` wraps the DS `Board` / `BoardColumn` / `TaskCard` with `@dnd-kit/core` and `@dnd-kit/sortable`:
    - mouse 5 px, touch 200 ms hold;
    - KeyboardSensor on the grip only (Space);
    - announcements in Juan's words;
    - DragOverlay.
  - It reuses the POC's sensor setup and collision strategy from `views/ProjectBoard.tsx` and fixes R-TASK-5 a to e: a stable "below" slot, live task data, no side effects inside state updaters, the target reset between drags, and placement among hidden Done tasks.
  - The grip's click and Enter open the Move menu through Board `onMove` (Q-049).
  - Every move goes through `task.place`.
  - Live status updates never move a card that is being dragged: they are deferred until the drop.
- **Focus behaviour** follows `handoff/design-spec.md` "Focus and keyboard":
  - The skip link, then Ctrl+K anywhere.
  - Escape closes the top layer.
  - Dialogs trap focus and return it on close.
  - The drawer focuses its title, or the reply box when opened through Respond on a background run.
- **The card's focus ring** uses CSS `:has()`. The target browsers are current Edge and Chrome (and Firefox) on Windows 11, which all support it (handoff open item 10), so no fallback is needed.
- **Windows notifications (TR-002 accepted):** the browser `Notification` API, asked only from the Settings → Claude row "Turn on notifications" (TR-003 copy). Shown once per question, and a click focuses the tab and runs Respond.

## 7. Error handling

- **Every server error has a reason string written for Juan** (the R-OS-11 wording, "Couldn't start Claude: …"). The client shows it in the place the product file names: inline under a field, a toast or a banner. Never a raw stack.
- **Child processes:** an `error` event (missing binary) never crashes the server (R-OS-21). Timeouts kill the tree. A non-zero exit with stderr becomes the reason.
- **Partial or invalid JSON lines** in Claude's files are skipped and retried on the next poll (R-OS-52).
- **Server-side jobs** (import, follower, calendar) catch per item and log to `data/logs/server.log` (rotated at 1 MB), then keep going.
- **Rate limits and usage limits** from `claude -p` (an `is_error` result) show the CLI's message as the reason. The command bar and Assistant offer Try again, and there is no automatic retry loop.

## 8. Security (localhost)

- Bind `127.0.0.1` only (R-RUN-2; `CC_HOST` is LATER, R-OS-70).
- **The guard runs on every request.**
  - `Host` must be `localhost`, `127.0.0.1` or `[::1]` with our port (stops DNS rebinding).
  - `Origin`, when present, must be our own origin (stops CSRF).
  - A state-changing method with no `Origin` gets 403, except `POST /api/hooks` with a valid token (Q-042).
  - `Content-Type: application/json` is required on POST and PUT, which forces a CORS preflight that cross-origin pages can't pass.
  - Bodies are capped at 4 MB.
- **Paths:**
  - Every folder from the page or the data goes through `resolveFolder` (R-OS-10).
  - CLAUDE.md writes are limited to `<validated folder>/CLAUDE.md` (R-OS-61).
  - Data writes stay under `data/`.
  - There is no endpoint that reads or writes an arbitrary path. `folders/check` returns only a reason, the canonical path and whether a CLAUDE.md exists there.
- **Processes:** argument arrays only. The deep-link prompt is URL-encoded. No shell strings anywhere except the documented `cmd.exe /c start "" cmd.exe /k <argv…>` fallback, where every argument is quoted by `host/terminal.ts` and tested.
- **Secrets:** the hook token lives in `data/hooks/config.json`, never in Claude's settings file. No API keys exist (the CLI's own login is used).

## 9. Testing strategy (Quality; ADR-011)

| Layer | Tool | What |
| --- | --- | --- |
| Unit | Vitest (node) | `shared/*`; status mapping, question detection, linker on fixture records and transcripts; order math; migrations; 409 paths; hooks installer on fixture settings files; guard; resolveFolder; week cycle and due groups (R-Q-1) |
| Component | Vitest + jsdom + Testing Library + `vitest-axe` | Every DS component's roles, names, keyboard behaviour and states; the toast queue |
| End to end | Playwright (Chromium) + `@axe-core/playwright` | Drag and drop with real mouse events and the Move menu; Add task; background loop against `stub-claude.mjs`; every page's keyboard path; light and dark; 1440 and 360 widths (R-Q-2, R-Q-5) |
| Manual, with Juan | checklists in the ticket | Real desktop app deep links, the native folder dialog, real hooks, Google Calendar |

- **Isolation (R-Q-3):** tests set `CC_DATA` to a temp folder and `CC_CLAUDE_HOME` / `CC_CLAUDE_DESKTOP` to copies of `tests/fixtures`. They also set `CC_CLAUDE_BIN` to the stub, `CC_OPENER_LOG` to a temp file, and `CC_PORT` to a free port. Sandbox project folders have a long path (`tests/fixtures/sandbox.ts`). Nothing touches the real `data/`, `~/.claude` or project folders.
- **Commands every ticket uses:** `npm run typecheck`, `npm run lint`, `npm test`, `npm run e2e`, and `npm run verify` (all four). `npm run shots -- <route> [--narrow] [--dark]` saves screenshots to `test-results/shots/`.
- **Performance (R-Q-4):** a fixture with 500 tasks and 50 projects. Budgets: board render under 100 ms, drag frame under 16 ms on the dev machine (measured with Playwright tracing), and a follower poll under 300 ms for 30 tracked sessions.

## 10. What changes from the prototype, and what is kept

| Kept | Changed or removed |
| --- | --- |
| Vite plugin API idea, `childEnv`, `describeTool`, `readTranscript` logic, `[NEEDS INPUT]` prompt, desktop-record lookup (MSIX glob), `desktopUrlFor`, `rundll32` opener, `resolveDir` (becomes `resolveFolder`), project import heuristics (`isScratch`), dnd-kit sensors and announcements, `orderBetween`, week-cycle logic in `lib/cycle.ts`, versioned saves | Whole-document PUT becomes server-owned commands plus SSE. Client-side status polling moves to the server follower. `owner`, git, PR, branch, worktree and the simulator (`chatSim`, `notebookAgent`, `parseCommand`, seeds, `tick`) are removed. Terminal run mode is removed (Q-001, Q-002). `RunClaudeDialog` becomes More options. `CloseProject` becomes Archive. The Tailwind-only UI (`components/ui.tsx`) becomes the CC design system. The in-memory `runs` map becomes run records persisted on the task. `CLAUDE_HOME` hard-coded becomes `config.ts`. Prototype-only `vite build --mode single` pipeline and `__CLAUDE_PROJECTS__` are removed at the end (E13) |

## 11. Build order

E01 tooling and runtime → E02 data → E03 design system → E04 shell. Then the vertical slices: E05 projects, E06 tasks and boards, E07 Claude sessions, E08 general conversations, E09 Home, E10 Weekly sync, E11 command bar, E12 Settings and hooks. E13 is quality and release. Each epic's README says what Juan can verify. Ticket order and dependencies are in `STATUS.md`.
