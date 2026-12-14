# Command Center v2: architecture

Owner: tech lead. Written 2026-11-18 while v1's tail (T13.09 → T13.10 → T13.05) finishes. Revised the same day after Juan's answers to TQ-009 to TQ-016: sessions keep running after the app quits, in a background helper (TQ-012 = B, ADR-020). Revised 2026-11-19 with the product owner's TR-035 answer (`product/v2/`) and the ux-designer's TR-036 answer (`handoff/v2/`, design-system working copy `design/system/project/`): §2.1, §2.3, §5.6, §8, §9.

Sources: Juan's v2 decisions and answers (2026-11-18, passed on by the main thread), v1's `plan/architecture.md` and ADR-001 to ADR-012, the code on `v1` at `0fb7aad`, the Orca reference source (stablyai/orca, MIT, commit 44cf9c33, v1.4.214; read only, nothing installed or run from it), and Anthropic's Agent SDK docs (checked 2026-11-18, cited in §9).

Each section names the expertise that drove it. Decisions are ADRs in `adr/` (ADR-013 onward, continuing v1's numbering).

## 1. What v2 is

A port of the v1 app into an Electron desktop app, plus Claude Code running inside it.

**Kept as is:**
- the UI and design system (`src/ds`, `design/`, `handoff/`);
- projects, tasks, boards and drag, Home, due dates, weekly sync, the command bar, the calendar and settings;
- the data model and the JSON store, the server-owned commands with SSE;
- the test suites.

**New:**
- a chat view (Agent SDK on Juan's installed `claude`) and a terminal view (the real `claude` CLI in node-pty with xterm.js), on the same Claude session, opened from a task, a project or a general conversation;
- a **background helper** that keeps sessions running after the window is closed and the app quits (TQ-012 = B).

**Builds:** a Windows installer and an unsigned Apple Silicon `.dmg` built on Juan's Mac (TQ-015 = A).

**Removed:** the Claude desktop hand-off (TQ-009 = A), the external terminal (TQ-014 = A), `npm start` as a way to use the app (the browser build stays only as the test harness, TQ-010 = A), and v1's one-shot background runs (they become unopened in-app sessions, TQ-013 = A).

**Not in v2** (kept lean, ADR-019): Orca's PTY-subprocess-per-terminal design, endpoint-ownership protocol and checkpointing, multi-agent support, worktrees, remote servers, mobile, accounts, telemetry, auto-update, localization. *2026-12-13: Claude accounts per project, with usage limits, are being added as E21 before the v2 release (ADR-022, accepted; TQ-038 = C).* *2026-12-13, later: full chat parity with Orca (Juan, Q-076 to Q-093) brings Orca's chat stack, Orca's look for the whole app, Git checkpoints for Rewind and Orca's dictation into v2 before the release (§12; ADR-023, ADR-024, ADR-025; ADR-019 amended).*

## 2. Process shape (ADR-013 amended, ADR-020)

```
Command Center helper  (one per user; detached; survives the app quitting)
  = the app's own executable run as Node (ELECTRON_RUN_AS_NODE=1) on out/host/main.js
  ├─ control pipe        \\.\pipe\command-center-host-<user> (Windows) or <userData>/host.sock (macOS)
  │                      singleton lock + hello {version, protocol, pid, startedAt, port} + stop
  │                      + subscribe → attention / notify / exiting pushes (protocol 2, T20.09)
  ├─ the v1 server       createApp(config) on 127.0.0.1:<random port>
  │                      /api/* (commands, state, SSE events, sessions, folders …), POST /api/hooks,
  │                      WebSocket /api/terminal/:sessionId (guarded on upgrade)
  ├─ store/              the one JSON store (only the helper writes it)
  ├─ claude/sdk/         chat sessions: query() + our spawnClaudeCodeProcess + prompt registry
  ├─ claude/pty/         terminal sessions: node-pty running the real `claude`
  ├─ claude/sessions/    one owner per Claude session id; chat ⇄ terminal hand-over
  └─ host/               v1 host module (paths, locate, processes, opener), owned-process registry
        ▲ control pipe (start, adopt, version, stop)
Electron main process (one per user: single-instance lock; Windows: quits when the window closes; macOS: keeps running windowless; ADR-021)
  ├─ starts or adopts the helper, restarts it if it crashes while the app process runs (throttled)
  ├─ subscribes on the control pipe: attention { waiting, working, notify }, notify {…}, exiting {…}; keeps unseenFinished itself
  ├─ tray (Windows notification area, macOS menu bar): status row, Open, Quit and stop Claude, Quit; attention image; Dock badge
  ├─ macOS only: OS notifications while it runs with no window (Electron Notification)
  ├─ BrowserWindow → http://127.0.0.1:<helper port>/ (Windows: closing quits; macOS: destroyed on close, recreated on Open)
  └─ Electron-only work: folder dialog, notifications focus, menu, shell PATH on macOS
        ▲ preload (contextBridge): window.cc = { version, platform, pickFolder(), focusWindow(), helper: { restart(), quitAndStop() }, onCommand(cb) };
          on the local startup page only: window.cc.startup = { info(), retry(), copyLogPath() } (§2.3)
Renderer (sandboxed, contextIsolation): the v1 React app + chat and terminal views
  talks to the helper only: HTTP + SSE (as v1) and one WebSocket per open terminal pane
```

- **The helper is the v1 server process, made long-lived.** v1 already put everything in one Node process behind `createApp(config)` (v1 ADR-001). v2 runs that process as a detached helper, so the store, the follower, the hooks endpoint, chat sessions, terminals and pending permission prompts all live on after the app quits. (Backend, local runtime.)
- **Why the server sits in the helper and not in main:** whoever owns the running sessions must also write their status into the store, or a session that asks a question while the app is closed has nowhere to record it. One process owning both keeps v1's single-writer rule (ADR-003). (Data.)
- **The window loads the helper's origin**, so `fetch('/api/...')`, SSE and the v1 guard (Host, Origin, no-Origin refusal, JSON content type) work unchanged. Main never touches the store.
- **The terminal uses a WebSocket on the helper**, not Electron IPC. The PTY lives in the helper, so the bytes would otherwise hop renderer → main → helper. The WebSocket upgrade passes the same Host and Origin guard. The `ws` package is the one new runtime dependency for it. (Frontend; security.)
- **Preload keeps only what needs Electron:** the native folder dialog (`pickFolder`), the app version, and the few calls only main can make about the helper (§2.3). Links leave through the window-open handler. The browser `Notification` API shows OS notifications while the window is open.
- **Dev and tests:** `npm run app:dev` runs electron-vite. Main starts the helper from the dev build; in dev only, the helper proxies non-`/api` GETs to `ELECTRON_RENDERER_URL`, and Vite's HMR socket connects to its own port. The guard is never loosened. `npm run dev` (browser harness, Vite plugin, server in the Vite process) stays for the e2e suite.
- **Electron security defaults:** `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`. `will-navigate` is refused off the helper's origin. `setWindowOpenHandler` denies and sends `http(s)` links to `shell.openExternal`. Permission requests are denied except notifications. The helper sends a CSP header (`default-src 'self'; connect-src 'self' ws://127.0.0.1:<port>`).

### 2.1 Helper lifecycle (ADR-020)
- **Start or adopt:** on launch, main connects to the control pipe.
  - **A helper answers** `hello`: main adopts it if `protocol` matches, and loads its port.
  - **No helper:** main spawns one: `spawn(process.execPath, [hostEntry, ...], { env: { ELECTRON_RUN_AS_NODE: '1', CC_DATA, PATH… }, detached: true, stdio: 'ignore', windowsHide: true })`, then `unref()`. Main waits up to 10 s for `hello` and shows the reason if it never comes.
  - **Singleton:** the helper listens on the pipe first. `EADDRINUSE` with a live answer means another helper runs, so it exits. On macOS a socket file that refuses connections is stale, and the helper replaces it. Only main, holding Electron's single-instance lock, ever starts a helper, so two start-ups never race. Following Orca's lesson, "can't tell" (timeout, `EPERM`) is never treated as dead: main shows the reason instead of starting a second helper.
- **Window closes** (TQ-022 = B, Juan 2026-11-19; Orca's default): on **Windows** the app quits; on **macOS** the window is destroyed and the app keeps running in the menu bar and the Dock (the platform norm); Open or a Dock click recreates it.
- **App quits** (Windows: closing the window; Quit in the tray or app menu; Cmd+Q): main just exits, and the tray goes with it. The helper keeps running sessions, prompts, hooks and the store.
- **Idle exit:** the helper exits by itself after 10 minutes with no window connected (no SSE client) and no live Claude process. Nothing runs forever for nothing.
- **Stop:** Settings → Machine → "Stop background helper" asks the helper to stop: every owned tree is stopped, then the helper exits, and main starts a fresh helper at once because the window needs one (no "stopped" state, CR-V2-05). **Only sessions that were working or waiting** get a stopped reason and move to Waiting for you; idle ones keep their status and resume on the next message (product rule, `product/v2/sessions.md` rule 17). The same set is the helper's session count everywhere (Machine row, confirm, toast, sidebar line). **Quit and stop Claude** (Q-063 B, assumed; T20.06) stops the helper and quits without starting a new one; it is the Mac's way to replace the app. The installers use `--stop-helper`.
- **Crash:** while the app process runs (Windows: window open; macOS: also windowless), main sees the pipe close without an `exiting` message, and starts a new helper (at most 3 restarts in 60 s; then "The background helper keeps stopping" with the log path).
- **Orphans:** at start, the helper sweeps owned pids recorded on session records. A live pid whose start time matches is stopped, because its stdio owner is gone and it cannot be re-attached. Its session becomes `stopped` and resumes on the next message.
- **Version change:** `hello.version` differs from the app's.
  - **Helper idle** (no turn, no pending prompt): main asks it to stop and starts the new one.
  - **Otherwise:** the app keeps using it and shows the update banner (C-HLP-16) with Restart now (confirm C-HLP-19 when sessions work or wait). Main re-checks every 30 s and replaces the old helper silently once it is idle, then removes the banner.
  - **Installers** stop the helper before replacing files: on Windows the NSIS script runs `"Command Center.exe" --stop-helper` before copying; on macOS Juan uses Quit and stop Claude before replacing the app (T19.02 checks it).
- **Tray and attention** (TQ-019 = C, Juan 2026-11-19; ADR-021): the app process owns a tray icon while it runs. Main subscribes on the control pipe; the helper pushes `attention` (`waiting` = Home's header count from `waitingForJuan` in `shared/counts.ts`, `working` = the Machine row's count, and the notifications switch), `notify` (one per new waiting prompt or finished turn) and `exiting` (idle or stop). Main keeps the finished-unseen flag, because only main knows the window's visibility and focus. The tray exists only while the app process runs. The icon swaps to its attention image while anything waits on Juan, or after a turn finished while the window was absent, minimised, hidden or unfocused; that finished dot clears only when the window is shown and focused, and finished turns are never counted (product owner, TR-037). Images: the designer's files in `handoff/v2/tray/`, shipped from `build/tray/` as `extraResources`. The renderer posts OS notifications while a window exists (v1); on macOS only, main posts them while the app runs windowless. On Windows nothing alerts Juan after he closes the window until he reopens (Juan's choice). macOS also shows the waiting count on the Dock icon. The subscription does not count as a window for the idle exit.
- **No launch at login:** after a reboot or logout the helper and its sessions are gone; sessions resume on the next message when the app is opened.
- **Logs:** the helper has no console, so it writes `data/logs/host.log` (rotated at 1 MB).
- **When the helper is not there:** "couldn't start", "keeps stopping" and "can't tell" are whole-window pages served by Electron from the app's own files (the helper serves the normal page, so these cannot be React routes on it). See §2.3.
- **Native modules:** the helper runs on the Electron binary, so node-pty built for Electron loads in it (Orca does the same; T14.01 confirmed it with no rebuild).

### 2.2 Pinned versions (T14.01, 2026-11-19)
Exact pins (no `^` or `~`), proven together on Juan's Windows 11 machine with system Node 22.12.0 and `claude` 2.1.328. Changing one is a ticket of its own.

| Package | Version | Ticket that adds it | Notes from the spike |
| --- | --- | --- | --- |
| electron | 45.2.3 | T14.02 | Node 24.22.2 inside. `npm install` does not download the binary: add `"postinstall": "node node_modules/electron/install.js"`. |
| electron-vite | 6.0.0 | T14.02 | Works with Vite 8. Injects a `require` shim into main: never declare a variable named `require` (use `nodeRequire = createRequire(...)`). Keep `node-pty` and `ws` external. |
| electron-builder | 26.18.1 | T14.07 | `npmRebuild: false`; `asarUnpack` node-pty; exclude `!node_modules/@anthropic-ai/claude-agent-sdk-*/**` (327 MB platform binary, not needed). |
| node-pty | 1.1.0 | T17.01 | N-API prebuild for win32-x64: no compile, no Build Tools, no electron-rebuild. Loads in Electron main, in Electron-as-Node (the helper) and in plain Node 22 (so terminal tests can also run in the browser harness). |
| @xterm/xterm | 6.0.0 | T17.02 | Stable (6.1 is beta). ConPTY clears the screen when a command starts: tests read the PTY output log or the scrollback, never only the visible screen. |
| @anthropic-ai/claude-agent-sdk | 0.3.318 | T15.04 (types used from T15.02) | Tracks CLI 2.1.318, at or below Juan's 2.1.328, so the CLI minimum constant is `2.1.318`. `query()` calls `spawnClaudeCodeProcess` synchronously in its constructor: a throwing spawner makes `query()` throw. A real spawn with the installed CLI is not yet proven (T15.02). |
| ws | 8.22.1 | T17.01 (guard from T20.01) | Upgrade on the helper's HTTP server in `noServer` mode. |
| react-markdown | 10.1.0 | T16.02 | Claude's text on the session page; no raw HTML (`rehype-raw` is never added). Chosen 2026-11-19; the engineer checks the exact version on npm and pins it. |
| remark-gfm | 4.0.1 | T16.02 | Tables, task lists, strikethrough (Claude writes GFM). |

Measured: a hook command run as `ELECTRON_RUN_AS_NODE=1 electron.exe hook.mjs` starts in 42-43 ms median, 48 ms max (T14.06 can use the app's executable). A detached helper and its PTY child survive the app quitting, also from the packaged `--dir` build (ADR-020 holds).

### 2.3 Preload paths to main (TR-036 answer, 2026-11-19; T14.05, T20.03, T20.05, T20.06)
The renderer has no Node and talks to the helper over HTTP. A few actions can only be done by main, because they concern the helper itself or the OS:

| Call | Page | What main does | Ticket |
| --- | --- | --- | --- |
| `version`, `platform` (values, no call) | app | none: `version` from the launch argument, `platform` is the preload's `process.platform` (area keys pick Ctrl or Cmd; the harness falls back to `navigator.platform`) | T14.02, T16.02 |
| `pickFolder()` | app (helper origin) | `dialog.showOpenDialog` | T14.05 |
| `focusWindow()` | app | `win.restore(); win.show(); win.focus()` (`cc:focus-window`, `focusWindow()` in `electron/window.ts`): the page's `window.focus()` does not restore a minimised window in Electron, found in T14.05; the notification click calls it | T14.05 |
| `helper.restart()` | app | send `stop`, then `ensureHelper()`; resolves with the new `startedAt` | T20.03 |
| `helper.quitAndStop()` | app | send `stop { quitting: true }` with the crash watcher held; the helper force-kills every Claude tree at once (no grace, like Orca's immediate kill), checks every 100 ms for up to 6.5 s that each is gone, and answers `stopped { ok, survivors }`; on ok, wait for the pipe to close and quit without a new helper. Limit 6.5 s (Orca's `POLL_WINDOW_MS`, `src/main/ipc/pty/ipc/pty-management.ts` at 44cf9c33; Juan 2026-11-20): on not ok or no answer, kill the helper's tree by pid and start time, then check the helper and every recorded `claude` pid every 100 ms for up to 6.5 s; if anything is alive, do **not** quit and tell the renderer (C-HLP-29), else quit | T20.06 |
| `onCommand(cb)` (main → renderer) | app | main asks the open window to show an in-app confirm it cannot draw itself: `'confirm-quit-and-stop'` from the tray or the app menu when sessions work or wait (T20.06, T20.08); `'quit-and-stop-failed'` when something would not stop (the dialog stays with C-HLP-29) | T20.06 |
| `startup.info()` | startup page | the state, reason and log path main already holds | T20.05 |
| `startup.retry()` | startup page | `ensureHelper()` again (throttle reset once); on success load the helper's origin | T20.05 |
| `startup.copyLogPath()` | startup page | `clipboard.writeText(logPath)` | T20.05 |

- Every handler checks `event.senderFrame.url`: app calls only from the helper's origin, startup calls only from the startup page's `file://` URL. Anything else is refused.
- **The startup page** is a second electron-vite renderer entry (`electron/startup/index.html`) that renders the design system's `StartupNotice` with `tokens.css`, `cc.css` and the self-hosted fonts bundled into the app's files. It loads no network resource (CSP `default-src 'self' file:`). Main opens it with `win.loadFile` and the state in the query; the reason and log path come through `startup.info()`, never the URL.
- The browser harness has no preload: its code paths check `window.cc?.…` and fall back to the v1 HTTP routes or hide the action (Quit and stop Claude is app-only).

## 3. How today's code maps into v2

| v1 | v2 |
| --- | --- |
| `server/main.ts` (npm start), `server/vite-plugin.ts` | `host/main.ts` (the helper entry) starts `createApp`; the Vite plugin stays for the browser test harness; `npm start` removed (TQ-010) |
| (none) | `electron/main.ts` (start or adopt the helper, window), `electron/preload.ts`, `electron/menu.ts`, `server/host/control.ts` (control pipe) |
| `server/config.ts` (`data/` beside the app) | the app's user-data folder passed to the helper, `CC_DATA` override kept, one-time copy of v1's data (TQ-011 = A) |
| `host/folderPicker.ts` (PowerShell dialog) | `window.cc.pickFolder()` → Electron `dialog.showOpenDialog` in main; `POST /api/folders/pick` stays only for the harness |
| `host/opener.ts` (`rundll32`, `open`) | unchanged, in the helper (plain Node works) |
| `host/terminal.ts`, `host/windowFocus.ts` (wt.exe, cmd, window focus) | removed; the in-app terminal replaces them (TQ-014 = A) |
| `claude/runs.ts` (background `claude -p`), `[NEEDS INPUT]` | unopened app sessions (TQ-013 = A); adopted v1 runs followed until they end |
| `claude/conversation.ts` (general tasks, `claude -p`) | chat sessions with read-only tools (R-CL-41 kept) |
| `claude/deeplinks.ts`, `desktop.ts`, `linker.ts` | removed (TQ-009 = A); desktop-linked tasks continue in the app by `--resume <cliSessionId>` |
| `claude/follower.ts`, `transcript.ts`, `status.ts` | kept for sessions the helper does not own (adopted v1 runs); app sessions get status from the SDK stream or hooks |
| `claude/hooks/*` | kept, in the helper; the hook command runs the app's own executable as Node (`ELECTRON_RUN_AS_NODE=1`) |
| `claude/cli.ts` lean `claude -p` calls (Assistant, command bar, calendar) | unchanged, in the helper |
| Browser `Notification` API | unchanged while the window is open; on macOS, while the app runs windowless, main posts Electron notifications from the helper's `notify` pushes (ADR-021, T20.10); on Windows closing the window quits, so nothing after that |
| `src/` (React app, DS) | unchanged, plus chat view, terminal pane, session entry points |

## 4. Data model (schema v5; ADR-016)

v1 keeps a session inside its task. v2 needs sessions that belong to a project or to nothing (general conversations), so sessions become records:

```ts
interface ClaudeSession {
  id: string                       // our id
  claudeSessionId: string          // Claude Code's session id; chosen by us at create (SDK `sessionId`, CLI `--session-id`)
  owner: { kind: 'task'; taskId: string } | { kind: 'project'; projectId: string } | { kind: 'general' }
  cwd: string                      // resolved by resolveFolder (R-OS-10); general → data/conversations
  title: string
  view: 'chat' | 'terminal'        // the view it last ran in
  permissionMode: 'default' | 'acceptEdits' | 'auto' | 'plan'    // TQ-016 = A: no bypass
  model?: string
  readOnly?: boolean               // general conversations: Read, Glob, Grep, WebSearch, WebFetch, AskUserQuestion (R-CL-41)
  state: 'idle' | 'working' | 'waiting' | 'stopped' | 'failed'   // coarse, survives restart
  stopped?: { by: 'archive' | 'delete' | 'helper-restart' | 'helper-stop'; at: number; request?: string }   // why it is stopped (C-CHAT-9 to -11); request = the pending request's line, for the receipt; removed on the next turn (2026-11-23, T20.02)
  question?: string; finalText?: string; error?: string
  pid?: number; pidStartedAt?: number   // the owned process, for helper stop and the orphan sweep
  createdAt: number; updatedAt: number; lastActivityAt?: number; rev: number
}
```

- **Renames compare the title, not `rev`** (T16.13, CR16.13-01, recorded 2026-11-25): `PATCH /api/sessions/:id` `{ title, expectTitle }` answers 409 only when the stored title is no longer `expectTitle` (R-DATA-3 field-level compare). A session's `rev` moves on every state change, so a rev check would refuse every rename of a working session. Mode and model changes take neither.
- `Store.sessions: ClaudeSession[]`. `TaskSession.kind` gains `'app'` with `appSessionId`, so every v1 task view (live line, card action, Respond, history) keeps reading the task.
- Migration v4 → v5 (pure, tested on fixtures, R-DATA-6): background `TaskSession`s become `ClaudeSession` records (`claudeSessionId = cliSessionId`), and the task points at them. Desktop links with a `cliSessionId` become app sessions too (TQ-009 = A, T18.03). General-task `chat` stays readable; new messages go through a session.
- Live state (streaming text, current tool, "Claude is working") stays in the helper's memory (v1's `LiveMap` rule), pushed over SSE.
- Pending permission and question prompts live in the helper's memory. They survive the app quitting and reopening. They are lost only if the helper stops or crashes; Claude then asks again when the session resumes.

## 5. Claude inside the app (AI engineering; ADR-014, ADR-015, ADR-016, ADR-020)

### 5.1 Chat view: Agent SDK on the installed CLI
- `query({ prompt: inbox, options })` per session, in streaming-input mode, so `interrupt()`, `setPermissionMode()` and `setModel()` work. It runs in the helper.
- **Options:**
  - `pathToClaudeCodeExecutable` = the `claude` found by `host/locate.ts` (R-OS-3);
  - `spawnClaudeCodeProcess` = our spawner (§5.3);
  - `cwd`; `sessionId` (new) or `resume` (existing); `permissionMode`; `model`;
  - `systemPrompt: { type: 'preset', preset: 'claude_code' }`;
  - `settingSources: ['user', 'project', 'local']`, so Juan's CLAUDE.md files and settings apply as in the terminal;
  - `includePartialMessages: true`; `canUseTool`;
  - `onUserDialog` answering `cancelled`, with `supportedDialogKinds: []` (as Orca does; see §9).
- Read-only sessions (general conversations) set `tools` and `allowedTools` to the R-CL-41 list plus `AskUserQuestion`.
- **Inbox:** an async-iterable queue with `push`, `fail` and `end` (adapted from Orca's `claude-agent-sdk-user-message-queue.ts`, MIT notice kept). A message sent while Claude works is queued and shown as queued.
- **Normalisation:** SDK messages become our `ChatItem`s:
  - `you`;
  - `claude` (text, deltas coalesced);
  - `activity` (tool use and result, labelled by v1's `describeTool`);
  - `result` (duration, cost, `is_error`);
  - `error` (a rate or usage limit text is shown as the reason and never retried automatically; v1 §7).
- **Permissions and questions:** `canUseTool(toolName, input, options)` registers a prompt in a per-session registry and resolves only when Juan answers.
  - `AskUserQuestion` arrives the same way (documented SDK behaviour) and is a question prompt. Answers go back as `updatedInput: { questions, answers }`, with "Other" text as the answer.
  - Juan can Allow, Allow always (echoing a `suggestions` entry), or Deny with a message.
  - The abort signal forgets the prompt and answers `null`. A request we cannot decode is denied.
  - Tool text is stripped of ANSI and control characters before display. Questions and plan approval are never auto-answered.
- **Status:**
  - working while a turn runs;
  - Waiting while a prompt is pending;
  - at the end of a turn, In review, or Waiting when the final text asks a question (v1 R-CL-23, confirmed for v2 by the product owner, `product/v2/sessions.md` rule 7);
  - failed → Waiting with the reason (TQ-006 A, as v1).
  - Task transitions reuse v1's write path: top of the lane, history line, the `question` and `finished` events, toasts, notifications, the manual-move rule (Q-004), and no events for archived projects (Q-039).
- **Idle processes:** each `claude` process costs memory. A chat process is closed after 10 minutes with no turn running and no prompt pending; the next send resumes it. A session waiting on a prompt keeps its process, so the prompt can be answered later.

### 5.2 Terminal view: node-pty + xterm.js
- The helper spawns `claude` (argument array, no shell) in node-pty (ConPTY on Windows), in the session's `cwd`, with the same environment as chat. Arguments: `--session-id <id>` for a new session or `--resume <id>`, plus `--permission-mode` and `--model`.
- The renderer's xterm.js pane connects to `ws://127.0.0.1:<port>/api/terminal/<sessionId>`. Text frames carry output and input; JSON control frames carry resize. The helper keeps a 1 MB scrollback ring per session, so a pane that reconnects (pane reopened, app reopened) gets the recent output first.
- **Wire protocol** (as built in T17.01, `server/routes/terminal.ts`; recorded 2026-11-24, CR17.01-03). The socket is guarded on upgrade (Origin, Host, token in exactly one header, never `?token=`), `maxPayload` 128 KB, text frames only.
  - Client → helper, JSON text frames: `{ t: 'open', cols?, rows? }` starts the session's terminal when none runs, at that size (defaults when omitted), and attaches; `{ t: 'in', d }` keystrokes, at most 64 KB per frame (T17.05 makes the cap count UTF-8 bytes); `{ t: 'resize', cols, rows }`. `cols` and `rows` are integers 1 to 1000.
  - Helper → client: raw output as text frames (the scrollback ring first on attach). The helper has no JSON frame of its own; anything the pane must be told arrives as a **close code**:
    - `4000` reason `exit:<code>`: the terminal process ended with that exit code.
    - `4001` reason = why `open` was refused (the session is open in the chat view under the lock, the folder is gone, Claude is not installed), at most 123 bytes.
    - `1009`: an input frame over the cap. `1008`: a frame it does not understand (not JSON, unknown `t`, bad sizes, or a handler error). `1003`: a binary frame.
  - Input and output are never logged (`CC_PTY_LOG` exists for tests only). T17.02 maps the codes to the pane's states; T17.04 uses 4001 for the switch's lock refusal.
- **Status from hooks** (v1 ADR-009, already installed; the endpoint is in the helper): events carry `session_id`.
  - `UserPromptSubmit` → working.
  - `Notification` with `permission_prompt` → Waiting.
  - `Stop` → end of turn; the transcript tail decides In review or Waiting (v1's R-CL-23 rule).
  - The process exiting → stopped.
  - OSC 7501 is a possible later fallback; it is not planned.

### 5.3 Owning the processes (lean version of Orca's `spawnClaudeCodeProcess` use)
- `spawnClaudeCodeProcess` returns our child: `child_process.spawn(command, args, { cwd, env, stdio: 'pipe', windowsHide: true, detached: posix })`. Windows `claude.exe` is spawned directly. A `.cmd` shim is resolved to its script and run with Node, never through a shell (CVE-2024-27980). POSIX children get their own process group.
- **Environment:**
  - v1's `childEnv()` (strips `CLAUDECODE`, `CLAUDE_CODE_ENTRYPOINT`, `CLAUDE_CODE_SSE_PORT`; R-CL-42), with case-insensitive stripping on Windows;
  - `ANTHROPIC_API_KEY` and `ANTHROPIC_AUTH_TOKEN` stripped, so the CLI uses Juan's own login (TQ-017 = A);
  - `ELECTRON_RUN_AS_NODE` stripped (2026-11-24, CR17.01-02, T17.05): the helper runs with it set, but a `claude` must not pass it on, or an Electron program Claude starts from a terminal (`code`, another Electron app) would run as Node. The hooks need it and set it on their own command line (`hooks/install.ts`, T14.06);
  - on macOS, the login shell's `PATH`, read by main and passed to the helper at spawn.
- **Stop:** end stdin, wait up to 3 s, then kill the tree (`taskkill /PID <pid> /T /F` on Windows, `kill(-pgid)` on POSIX), then confirm it exited.
- **When the app quits, nothing is stopped** (TQ-012 = B). When the helper is told to stop, it stops every owned tree (up to 5 s) first. When the helper starts, the orphan sweep (§2.1) stops trees left by a crashed helper.
- **One owner per Claude session id:** `claude/sessions` holds a lock per `claudeSessionId`. Chat, terminal, adopted v1 runs and the switch all go through it, so two processes never write one transcript.

### 5.4 Switching chat ⇄ terminal (same session)
1. Allowed when no turn is running and no prompt is pending. Otherwise the view asks first (C-SW-1 to C-SW-4): Stop and switch, or Cancel. Stop and switch records no "Stopped by you" and does not move the task to Waiting for you (`product/v2/flows/switch-view.md`); pending prompts are cancelled with C-PERM-14.
2. Close the current process (interrupt if needed, then §5.3 stop) and wait for its exit.
3. Start the other view with `resume = claudeSessionId` (no fork), same `cwd`, mode and model. Save `view` on the session.
4. The chat view shows the earlier turns from the transcript (v1's transcript reader, already used for the drawer; R-CL-33), then streams live.

Orca opens a copy in a new tab instead; we keep one session, as Juan asked.

### 5.5 What stays on `claude -p`
The Weekly sync Assistant, the command bar and the calendar keep v1's lean `claude -p` calls (`claude/cli.ts`) in the helper. They are one-shot, schema-bound and already measured. Moving them to the SDK buys nothing.

### 5.6 The session page (frontend; TR-036 answer, 2026-11-19)
Juan confirmed (2026-11-19): DQ-010 = A (a full page), DQ-011 = A (docked cards), DQ-013 = A (the terminal follows the theme). DQ-012 changed to Orca's keys: Ctrl+] and Ctrl+[ move focus to the next and previous area (Cmd on macOS). The designer renumbered its v2 questions DQ-010 to DQ-013 on 2026-11-19 (they first reused v1's DQ-006 to DQ-009). Assumed pending Juan: DQ-016 A (the areas below).
- **Route:** `/sessions/:id` in the v1 router (ADR-012), inside the AppShell. The URL names the session, as v1's drawer URL names the task. The drawer keeps task details and one button into the session (Open conversation or Respond). Project sessions are listed on the project's third tab `/projects/:id/sessions`; free-standing general conversations on `/conversations` (sidebar item).
- **Layout** (`handoff/v2/design-spec.md`): `SessionHeader`, then the body: `SessionLog` (the only scrolling part) and a centred `chat-width` column holding the **dock** (pending cards) and the `Composer`. The terminal view replaces the body with the `TerminalPane` at full width.
- **Session record** (2026-11-22, T16.02, T16.18): the page reads the `ClaudeSession` (title, owner, cwd, mode, model, readOnly) through one hook `useSessionRecord(id)`. T16.02 backs it with `GET /api/sessions/:id`; T16.18 moves it to the client cache, which then holds `Store.sessions` from `GET /api/state` and `changes` events (the server already sends them). Session lists and Home read the cache too (`sessionsByOwner`, `waitingForJuan`); there are no list routes. The live state comes from `GET /live` and `chat` events.
- **Docked cards:** pending prompts come from `GET /live` and SSE, oldest first, and dock above the composer (at most `min(60vh, 520px)`, scrolling inside), so they are never under a sticky element (WCAG 2.4.11) and no jump control is needed. When a prompt is answered or cancelled, the card leaves the dock and a receipt item is inserted in the log at the request's position (the helper keeps the receipt as a `ChatItem` with the prompt id and time). A prompt cancelled because the helper stopped or crashed has no helper left to hold that item: the stopped session record carries the request line in `stopped.request` and the page draws the C-PERM-12 / C-PERM-13 receipt from it (2026-11-23, T20.02, T16.03).
- **Receipt items** (`shared/chat.ts`, as built in T16.03; recorded 2026-11-24, CR16.03-06). Every pending request (`ChatPrompt`) carries `line: string`, its question line (C-ASK-1 to C-ASK-6), used by the board, notifications and receipts. When a request leaves the dock the helper appends one `ChatItem` with the request's prompt id as `id`:
  - `{ kind: 'answered', id, at, promptKind, line, result: 'allowed' | 'always' | 'denied' | 'answered', rule?, note?, answers?: AnsweredQuestion[] }`: answered here or in another window (C-PERM-8, C-Q-3, C-PLAN-4). `allowed` = Allow once or a plan started; `always` carries `rule`; `denied` carries Juan's `note` (or a plan kept); `answered` = a question, with `AnsweredQuestion { header?, question, values: string[] }` (his own text last).
  - `{ kind: 'withdrawn', id, at, promptKind, line }`: Claude took the request back (the SDK aborted it, for example after Stop) (C-PERM-9).
  - `{ kind: 'cancelled', id, at, promptKind, reason: CancelReason, line }`: cancelled by Command Center, not answered (`reason` `'archive'` today, C-PERM-15).
  - The page's `Receipt` type is `Extract<ChatItem, { kind: 'answered' | 'withdrawn' | 'cancelled' }>` (`src/features/session/Receipts.tsx`). These items live in the helper's in-memory log only, like every chat item: after a reload or a helper restart the transcript has no receipts (accepted in T16.03, ruling 2). Helper stop or crash receipts come from `stopped.request` instead (above).
- **Focus:** opening an existing session focuses the `h1`; a new one focuses the composer; Respond navigates with router state `{ focus: 'card' }` and focuses the **oldest card's heading** (never a button, so a stray Enter approves nothing). Cards never take focus on arrival; a polite status region announces them.
- **Queue:** a message sent while Claude works or a request waits is pushed to the session's inbox (§5.1) and shown as a queued row above the box until Claude takes it.
- **Paused queue** (Juan's Q-067 D, Q-068 A, Q-069 C, 2026-11-20; Orca's model): after a Stop, an error, a usage limit, a failed send, a process death or a close (archive, delete, Stop and switch), the messages still queued become **Paused**: the manager holds them in a manager-level map (memory only, it outlives the 10-minute process close but not the helper), never delivers them by itself, and offers send one, edit, remove and resume (`/api/sessions/:id/messages/:messageId`, `/resume`). Paused messages keep the helper's idle exit from firing (`watchIdle` `held`). A normal turn end and an answered request still deliver the next queued message. T15.10, T15.07, T16.15 to T16.17.
- **Noise:** the client suppresses toasts and OS notifications for the session whose page is on screen in the focused window; the board and Home still update.
- **Close never stops Claude:** Close navigates away; only Stop (interrupt), stopping the helper, archive, delete, and Quit and stop Claude end a turn (R-CL-34 as changed).
- **Drafts:** typed text is kept per session id in memory for the app run.
- **Markdown:** react-markdown with remark-gfm into `Prose`; fenced code becomes `CodeBlock`; no raw HTML; links leave through the window-open handler.
- **Terminal keys** (DQ-012, Juan 2026-11-19, like Orca's `terminal.focusNextPane` / `focusPreviousPane` = Mod+BracketRight / Mod+BracketLeft): xterm's custom key handler takes Ctrl+] (next area) and Ctrl+[ (previous area), Cmd+] and Cmd+[ on macOS, plus Ctrl+Shift+C and Ctrl+Shift+V; every other key goes to Claude Code. **Areas** (designer and product owner, TR-037; *DQ-016 A, assumed*): chat view Header (the View switch), Messages (the log), Requests (only while a card waits: the oldest card's heading), Message box; terminal view Header and Terminal (either key toggles). Both keys wrap, work anywhere on the session page (a capture-phase listener plus xterm's handler, both calling one `focusArea()` in `src/features/session/areas.ts`), skip areas with nothing focusable, insert no character, are ignored during IME composition, and do nothing while a modal dialog is open (T16.02 builds it, T16.03 adds Requests, T17.02 adds Terminal). The terminal's accessible name is C-TERM-4 with the keys in a separate description C-TERM-5 ("Control" or "Command" by platform). Matching is by physical key (`event.code` `BracketRight` / `BracketLeft`, no Shift or Alt), as Orca does, so it works on any keyboard layout; the label shown in copy comes from `navigator.keyboard.getLayoutMap()` with `]` / `[` as the fallback. Bytes: Ctrl+] is 0x1D, which Claude Code does not bind (keyboard reference checked 2026-11-19); Ctrl+[ is 0x1B, the Escape byte, which Claude Code's vim mode accepts as Escape. Taking Ctrl+[ costs nothing else: the Escape key itself still goes to Claude Code, and vim-mode users keep Escape and `vimInsertModeRemaps`. T17.02 re-checks the installed CLI. The application menu must not bind Cmd+[ or Cmd+] (T14.08). `screenReaderMode` stays off; the chat view of the same session is the accessible alternative (TQ-021 = A, Juan 2026-11-19). Fonts load before `term.open()`; colours come from the `term-*` tokens with `minimumContrastRatio: 4.5`. **Copy and paste, as built in T17.02** (recorded 2026-11-25): Ctrl+Shift+C copies the selection (handler returns false and calls `preventDefault`); a refused `clipboard.writeText` shows the warning toast "Couldn't copy the selection." (proposed as C-TERM-6, TR-045). **Ctrl+Shift+V is left to the browser's paste**: the handler returns false *without* `preventDefault`, so xterm encodes nothing and the browser's `paste` event feeds xterm; the page never reads the clipboard (main grants only `notifications` and `clipboard-sanitized-write`; `clipboard-read` stays denied). With `preventDefault` nothing would paste. **Renderer:** WebGL, with xterm's DOM renderer as the fallback (xterm 6 has no canvas addon; `try/catch` on load plus `onContextLoss` dispose).
- **Following `/clear` and `/resume` in the terminal** (product rule 2, Should): the PTY gets `CC_APP_SESSION=<our id>` in its environment; the hook command forwards it; a `SessionStart` hook with a new `session_id` for that session updates `claudeSessionId` under the lock (T17.03).

## 6. Packaging (Infrastructure; ADR-017)
- **electron-builder:**
  - **Windows:** NSIS, per-user (no admin), unsigned, desktop and Start menu shortcuts, `npm run dist:win`. The installer and uninstaller stop the helper first (`--stop-helper`).
  - **macOS:** `dmg`, arm64 only (TQ-015 = A), ad-hoc signed (`identity: '-'`), hardened runtime and notarization off. Built on Juan's Mac with `npm run dist:mac`.
- **Contents:**
  - the helper entry `out/host/main.js` ships inside the app;
  - `asarUnpack` for node-pty's native files;
  - the SDK's bundled platform `claude` binaries are excluded (we always pass `pathToClaudeCodeExecutable`), which saves a large download.
- No auto-update and no code signing (Juan's decision: unsigned local builds are fine). A locally built installer has no download mark, so SmartScreen and Gatekeeper quarantine do not apply on the machine that built it.
- **macOS specifics** (agent work, checked on the Mac with Juan):
  - An app opened from Finder does not get the login shell's `PATH`, so main reads it once at start (`$SHELL -ilc env`, 3 s timeout, fallback to the R-OS-3 locations) and passes it to the helper.
  - An application menu with Edit roles is needed, or Cmd+C and Cmd+V do nothing.
  - `~/Documents` access prompts appear the first time (TCC); the helper is the same ad-hoc-signed binary, so prompts name Command Center.

## 7. Testing (Quality; ADR-011 extended)
| Layer | Tool | What |
| --- | --- | --- |
| Unit | Vitest (node) | spawner (fake spawn), env scrub, inbox queue, normalisation, prompt registry, status mapping, session lock and hand-over, migration v5, hook mapping, control pipe (singleton, hello, stop), helper idle exit and sweep |
| Component | Vitest + jsdom + axe | new DS components (chat items, cards, composer, session header, terminal frame) |
| E2E, browser harness | Playwright (Chromium) on `npm run dev:fixtures` | every v1 spec unchanged; chat flows with the **fake SDK** (`CC_FAKE_SDK=1`: a scripted `query()` double with scenarios reply, tools, permission, question, error, long stream, interrupt); terminal over the WebSocket if node-pty loads in plain Node (T14.01) |
| E2E, app | Playwright `_electron` (`npm run e2e:app`) | the app starts and adopts the helper on fixture data; terminal pane with the stub `claude`; switch views; **quit the app, the helper and a slow session keep running, reopen and see it**; stop the helper leaves no child process |
| With Juan | ticket checklists | the real CLI (chat, cards, terminal, switch, quit and reopen), the installer, the Mac build |

- Isolation (R-Q-3) holds: `CC_DATA`, `CC_CLAUDE_HOME`, `CC_CLAUDE_BIN` and the fake SDK are passed to Electron and from there to the helper. The control pipe name includes a test suffix (`CC_HOST_PIPE`), so a test helper never meets Juan's real one. Tests never use Juan's data or login.
- The fake SDK sits behind the same `queryImpl` seam Orca uses (`openClaudeStreamJsonConnection(..., queryImpl)`), so tests exercise our manager, not the SDK's wire protocol. One real-CLI check per release is with Juan (T19.03).

## 8. Security
- v1 §8 stands for the helper's HTTP server: 127.0.0.1 only, the guard, the hook token, argument arrays, `resolveFolder` on every path. The WebSocket upgrade goes through the same Host and Origin check.
- WebSocket upgrades are stricter than the HTTP guard (CR14.01-01, T20.01): a browser always sends `Origin` on a WebSocket, so an upgrade with an `Origin` other than the helper's own is refused, and an upgrade with no `Origin` (a local client: main, tests) must carry the helper's per-start random token, read from `<data>/helper.token` in the user's profile (moved off the pipe 2026-11-24, ADR-020: the pipe is readable by other local accounts). The window's page is same-origin and needs no token.
- The control pipe is per user by name only on Windows: Node's default named-pipe DACL gives Everyone read (checked 2026-11-24, ADR-020), so it carries no secret; the macOS socket is in the user-data folder, mode 0600. It accepts only `hello` and `stop`; another local account sending `stop` is an accepted v2 risk (ADR-020).
- The renderer has no Node. The preload exposes only the calls in §2.3, each checked against its sender frame.
- Claude's own permission system decides what Claude may do; the app only shows the prompts. ~~Skipping all permissions is not offered (TQ-016 = A).~~ Since 2026-12-13 (Q-079 B, Q-093 A): **Full access** (`bypassPermissions`) is offered only in a chat session's permission picker, per session, never as a start mode or project default, never in general conversations; a process started without `allowDangerouslySkipPermissions` takes it at the next send by relaunch (Orca's launch intent), shown by the CP-25 row.
- The app never reads, stores or forwards Claude credentials, except the usage request's in-memory token read (ADR-022 item 10, TQ-035 = C). The CLI signs in through Anthropic's own flow. Since 2026-12-13 the helper also writes hidden refs into project repositories for Rewind (ADR-025), runs Git with argument arrays, and Orca's frames for HTML previews, inline visuals and MCP apps are sandboxed with an opaque origin and no network (CP-05, CP-07, CP-80). Dictation's cloud source keeps Juan's key with Electron `safeStorage`, as Orca does, and sends audio only when he chose it (Q-091 A).

## 9. Risks and assumptions
1. **Terms (checked 2026-11-18).** Anthropic's Claude Code legal page says:
   - developers building products with the Agent SDK should use API keys;
   - third parties may not offer Claude.ai login or route requests through subscription credentials on behalf of their users;
   - this does not prevent "an end user from signing in to the unmodified Claude Code binary with their own Claude subscription".

   Command Center is Juan's personal app: it runs his installed, unmodified `claude`, signed in through Anthropic's flow, for himself only, and it never handles credentials. **Assumption:** this is ordinary individual use. If Command Center is ever shared, each person uses their own login, or the app switches to API keys. Usage limits "assume ordinary, individual usage of Claude Code and the Agent SDK".

   **Billing:** Anthropic's support article (updates of 2026-06-15 and 2026-10-07) says Agent SDK and `claude -p` use on a plan sign-in still draws from the plan's usage limits; the separate SDK credit announced earlier is paused. This can change; T19.03 rechecks it.
2. **SDK ↔ CLI versions.** The SDK version tracks a Claude Code version (SDK 0.3.N ↔ CLI 2.1.N). Features need a CLI at least that new. We pin the SDK at or below Juan's installed CLI, and Settings → Machine warns when the CLI is older (T15.02).
3. **`onUserDialog` is not in the public SDK reference.** Questions reach the app through `canUseTool` (`AskUserQuestion`), which is documented. We wire `onUserDialog` the way Orca does (no dialog kinds declared, answer `cancelled`) and revisit if a needed kind appears.
4. **node-pty under the helper** (Electron run as Node, ConPTY) needs a prebuilt binary or a native build that matches Electron. Spike T14.01 decides before any terminal work.
5. **The helper itself:**
   - **Runs unseen.** Mitigated by the 10-minute idle exit, the Machine row with Stop, and `host.log`.
   - **Updates stop sessions.** Installing a new build stops the helper (sessions resume), because Windows cannot replace a running executable.
   - **Quiet while closed.** A crash while the app is closed is noticed only at the next app start, where the sweep marks sessions stopped.
   - **Unwatched sessions.** While the app runs, the tray's attention icon (and on macOS windowless notifications) tell Juan (ADR-021). After the app quits (on Windows that includes closing the window, TQ-022 = B) nothing does until he opens it, as in Orca.
   - **Hidden tray icon.** Windows puts new tray icons in the overflow; Juan pins it once (T19.01).
6. **Memory:** every live `claude` process costs memory, now also while the app is closed. Mitigated by the 10-minute idle close and one process per session.
7. **macOS:** `PATH` and TCC (§6), and whether a detached helper survives the app quitting under Gatekeeper and App Nap, are checked only on Juan's Mac (T19.02).
8. **Undocumented internals reused from v1** (transcript format, hook payloads) can change with CLI updates; v1's tolerant readers and tests stay.

## 10. Reusing Orca (MIT; ADR-019)
**Worth adapting**, with the MIT notice (`THIRD_PARTY_NOTICES.md` plus a header line "Adapted from stablyai/orca (MIT), commit 44cf9c33, <file>"):
- the user-message queue (`sdk-transport/claude-agent-sdk-user-message-queue.ts`);
- the permission callback shape: questions and plan approval are never auto-answered, abort answers `null`, bad requests are denied (`structured/permissions/claude-structured-inbound-control.ts`); and presentation sanitising (`claude-permission-presentation.ts`);
- base SDK options and the permission-mode map (`structured/launch/claude-structured-launch-resolution.ts`);
- environment scrubbing ideas (`child-process/claude-child-process-environment.ts`);
- electron-builder and electron-vite config shape (small subset only).

**From `src/main/daemon/`, ideas only, no code:**
- run the helper on the Electron binary as Node, so native modules match;
- identify a process by pid plus start time, never pid alone;
- a protocol version in the hello, with a respawn throttle;
- "never collapse can't-tell into dead";
- a file log because there is no console.

**Not taken:**
- the endpoint-ownership protocol (we rely on Electron's single-instance lock to serialise start-ups) and one PTY subprocess per terminal;
- checkpointing, history replay, admission gates, cgroup scopes;
- the provider-process ownership journals and exit-proof ladders, the journal translation layer;
- accounts, multi-agent, OSC 7501, worktrees, remote, mobile, localization, telemetry, update channels.

## 11. Build order
1. E14 Electron foundation (the window served by a helper child).
2. E20 the background helper (detached, adopt, survive quit, crash and orphan recovery, stop and updates, reconnect, then the tray, attention and notifications while the window is closed).
3. E15 Claude sessions.
4. E16 chat view and E17 terminal view.
5. E18 retire v1 hand-off paths.
6. E19 release.

TR-035 and TR-036 were answered on 2026-11-19. The design-system port (T16.01, T16.10, then T16.07, T16.08, T16.09, T16.11) touches only `src/ds` and can run beside E14 and E15; the session UI waits on E15's API (T15.07).

## 12. Chat parity with Orca (2026-12-13; ADR-023, ADR-024, ADR-025)
Juan asked for full parity with Orca's native chat (77 features), built by copying Orca's code, with Orca's look on every screen, and the v2 release held until it and E21 are done (Q-087 A). Requirements: `product/chat-parity/`. Plan: epics E22 to E26.

```
Renderer (sandboxed)                                   Electron main
  our pages (src/pages, src/features) on src/ds          preload groups electron/preload/orca/*  (clipboard images,
    src/ds = our APIs, Orca's shadcn + tokens inside       native paste, attachments picker, capture frame, speech)
  session page: our header + Orca's chat surface           main/speech (vendored): transcribe-cpp, model cache, cloud client
    vendor/orca/renderer/src/components/native-chat/**   ▲ window.cc.orca.*
    vendor/orca/renderer/src/store (zustand, chat slices) │
    window.api  ← src/orca-bridge (groups, globbed) ───────┘
       runtime.call ──────── POST /api/orca/rpc ───────────────┐
       runtime/nativeChat.subscribe ─ WS /api/orca/stream ─────┤
                                                               ▼
Helper (owns sessions)   server/orca-adapter/
  manager.ts ── raw SDK messages ──► journal translation (vendor/orca/main/claude/structured/journal)
     ▲ withQuery / onTurn / relaunch          │
     │                                        ▼
  methods/<group>.ts (agentSession.*)   chat-journal.sqlite (node:sqlite; rows + rewind checkpoints)
  normalize.ts → ChatItem (task status, final text, question line only)
  vendor/orca/main/native-chat/checkpoints → refs/command-center/checkpoints/* in the project's repo
```

- **Kept from §5:** one owner per Claude session id, the inbox, prompts held until answered, the paused queue (Q-067 to Q-075), task status rules, archived read-only, chat ⇄ terminal switch, the terminal view, noise and notifications.
- **Changed:** §5.1 normalisation (the adapter now carries every SDK message kind into Orca's journal; `ChatItem` keeps only helper-side uses), §5.6 session page body (Orca's surface, T22.17), §5.6 markdown rule (Orca's markdown, KaTeX, Shiki; HTML in an inert frame, Q-084 A), §10 (ADR-019 amended), §8 (Full access, checkpoints, frames).
- **Build order:** E22 foundation (spike, vendor tree and dependencies, words, UI kit, store, bridge, normalizer, journal, adapter, surface, core cards and composer, then the swap) → E24, E25, E26 features three at a time; E23 restyle beside them (the designer's mapping landed 2026-12-13, `handoff/orca-look/`; e2e selector tickets T23.01, T23.02 can start at once); E21 continues in its own lane. The release (E19) waits for E21, E22 to E26 and the parity acceptance (T26.27).

