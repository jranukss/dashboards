# Command Center v2: architecture

Owner: tech lead. Written 2026-11-18 while v1's tail (T13.09 → T13.10 → T13.05) finishes. No v2 ticket starts before T13.05 is done. Revised the same day after Juan's answers to TQ-009 to TQ-016: sessions keep running after the app quits, in a background helper (TQ-012 = B, ADR-020).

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

**Not in v2** (kept lean, ADR-019): Orca's PTY-subprocess-per-terminal design, endpoint-ownership protocol and checkpointing, multi-agent support, worktrees, remote servers, mobile, accounts, telemetry, auto-update, localization.

## 2. Process shape (ADR-013 amended, ADR-020)

```
Command Center helper  (one per user; detached; survives the app quitting)
  = the app's own executable run as Node (ELECTRON_RUN_AS_NODE=1) on out/host/main.js
  ├─ control pipe        \\.\pipe\command-center-host-<user> (Windows) or <userData>/host.sock (macOS)
  │                      singleton lock + hello {version, protocol, pid, startedAt, port} + stop
  ├─ the v1 server       createApp(config) on 127.0.0.1:<random port>
  │                      /api/* (commands, state, SSE events, sessions, folders …), POST /api/hooks,
  │                      WebSocket /api/terminal/:sessionId (guarded on upgrade)
  ├─ store/              the one JSON store (only the helper writes it)
  ├─ claude/sdk/         chat sessions: query() + our spawnClaudeCodeProcess + prompt registry
  ├─ claude/pty/         terminal sessions: node-pty running the real `claude`
  ├─ claude/sessions/    one owner per Claude session id; chat ⇄ terminal hand-over
  └─ host/               v1 host module (paths, locate, processes, opener), owned-process registry
        ▲ control pipe (start, adopt, version, stop)
Electron main process (one per user: single-instance lock)
  ├─ starts or adopts the helper, restarts it if it crashes while the app is open (throttled)
  ├─ BrowserWindow → http://127.0.0.1:<helper port>/
  └─ Electron-only work: folder dialog, notifications focus, menu, shell PATH on macOS
        ▲ preload (contextBridge): window.cc = { version, pickFolder() } and nothing else
Renderer (sandboxed, contextIsolation): the v1 React app + chat and terminal views
  talks to the helper only: HTTP + SSE (as v1) and one WebSocket per open terminal pane
```

- **The helper is the v1 server process, made long-lived.** v1 already put everything in one Node process behind `createApp(config)` (v1 ADR-001). v2 runs that process as a detached helper, so the store, the follower, the hooks endpoint, chat sessions, terminals and pending permission prompts all live on after the app quits. (Backend, local runtime.)
- **Why the server sits in the helper and not in main:** whoever owns the running sessions must also write their status into the store, or a session that asks a question while the app is closed has nowhere to record it. One process owning both keeps v1's single-writer rule (ADR-003). (Data.)
- **The window loads the helper's origin**, so `fetch('/api/...')`, SSE and the v1 guard (Host, Origin, no-Origin refusal, JSON content type) work unchanged. Main never touches the store.
- **The terminal uses a WebSocket on the helper**, not Electron IPC. The PTY lives in the helper, so the bytes would otherwise hop renderer → main → helper. The WebSocket upgrade passes the same Host and Origin guard. The `ws` package is the one new runtime dependency for it. (Frontend; security.)
- **Preload keeps only what needs Electron:** the native folder dialog (`pickFolder`) and the app version. Links leave through the window-open handler. The browser `Notification` API shows OS notifications while the window is open.
- **Dev and tests:** `npm run app:dev` runs electron-vite. Main starts the helper from the dev build; in dev only, the helper proxies non-`/api` GETs to `ELECTRON_RENDERER_URL`, and Vite's HMR socket connects to its own port. The guard is never loosened. `npm run dev` (browser harness, Vite plugin, server in the Vite process) stays for the e2e suite.
- **Electron security defaults:** `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`. `will-navigate` is refused off the helper's origin. `setWindowOpenHandler` denies and sends `http(s)` links to `shell.openExternal`. Permission requests are denied except notifications. The helper sends a CSP header (`default-src 'self'; connect-src 'self' ws://127.0.0.1:<port>`).

### 2.1 Helper lifecycle (ADR-020)
- **Start or adopt:** on launch, main connects to the control pipe.
  - **A helper answers** `hello`: main adopts it if `protocol` matches, and loads its port.
  - **No helper:** main spawns one: `spawn(process.execPath, [hostEntry, ...], { env: { ELECTRON_RUN_AS_NODE: '1', CC_DATA, PATH… }, detached: true, stdio: 'ignore', windowsHide: true })`, then `unref()`. Main waits up to 10 s for `hello` and shows the reason if it never comes.
  - **Singleton:** the helper listens on the pipe first. `EADDRINUSE` with a live answer means another helper runs, so it exits. On macOS a socket file that refuses connections is stale, and the helper replaces it. Only main, holding Electron's single-instance lock, ever starts a helper, so two start-ups never race. Following Orca's lesson, "can't tell" (timeout, `EPERM`) is never treated as dead: main shows the reason instead of starting a second helper.
- **App quits:** main just exits. The helper keeps running sessions, prompts, hooks and the store.
- **Idle exit:** the helper exits by itself after 10 minutes with no window connected (no SSE client) and no live Claude process. Nothing runs forever for nothing.
- **Stop:** Settings → Machine → "Stop background helper" (and the installer) asks the helper to stop: every owned tree is stopped (sessions marked "Stopped: the background helper was stopped", resumable), then the helper exits.
- **Crash:** while the app is open, main sees the pipe close and SSE drop, and starts a new helper (at most 3 restarts in 60 s; then "The background helper keeps stopping" with the log path).
- **Orphans:** at start, the helper sweeps owned pids recorded on session records. A live pid whose start time matches is stopped, because its stdio owner is gone and it cannot be re-attached. Its session becomes `stopped` and resumes on the next message.
- **Version change:** `hello.version` differs from the app's.
  - **Helper idle** (no turn, no pending prompt): main asks it to stop and starts the new one.
  - **Otherwise:** the app keeps using it and shows a banner "Restart the background helper to finish updating" with a button (copy pending TR-035).
  - **Installers** stop the helper before replacing files: on Windows the NSIS script runs `"Command Center.exe" --stop-helper` before copying; on macOS T20.03 checks that replacing the app is safe.
- **No tray, no launch at login** (lean; TQ-019 asks about telling Juan when Claude needs him while the window is closed). After a reboot or logout, sessions resume when the app is opened again.
- **Logs:** the helper has no console, so it writes `data/logs/host.log` (rotated at 1 MB).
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

Measured: a hook command run as `ELECTRON_RUN_AS_NODE=1 electron.exe hook.mjs` starts in 42-43 ms median, 48 ms max (T14.06 can use the app's executable). A detached helper and its PTY child survive the app quitting, also from the packaged `--dir` build (ADR-020 holds).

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
| Browser `Notification` API | unchanged while the window is open; nothing while it is closed (TQ-019) |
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
  question?: string; finalText?: string; error?: string
  pid?: number; pidStartedAt?: number   // the owned process, for helper stop and the orphan sweep
  createdAt: number; updatedAt: number; lastActivityAt?: number; rev: number
}
```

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
  - at the end of a turn, In review, or Waiting when the final text asks a question (product rule pending TR-035);
  - failed → Waiting with the reason (TQ-006 A, as v1).
  - Task transitions reuse v1's write path: top of the lane, history line, the `question` and `finished` events, toasts, notifications, the manual-move rule (Q-004), and no events for archived projects (Q-039).
- **Idle processes:** each `claude` process costs memory. A chat process is closed after 10 minutes with no turn running and no prompt pending; the next send resumes it. A session waiting on a prompt keeps its process, so the prompt can be answered later.

### 5.2 Terminal view: node-pty + xterm.js
- The helper spawns `claude` (argument array, no shell) in node-pty (ConPTY on Windows), in the session's `cwd`, with the same environment as chat. Arguments: `--session-id <id>` for a new session or `--resume <id>`, plus `--permission-mode` and `--model`.
- The renderer's xterm.js pane connects to `ws://127.0.0.1:<port>/api/terminal/<sessionId>`. Text frames carry output and input; JSON control frames carry resize. The helper keeps a 1 MB scrollback ring per session, so a pane that reconnects (pane reopened, app reopened) gets the recent output first.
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
  - on macOS, the login shell's `PATH`, read by main and passed to the helper at spawn.
- **Stop:** end stdin, wait up to 3 s, then kill the tree (`taskkill /PID <pid> /T /F` on Windows, `kill(-pgid)` on POSIX), then confirm it exited.
- **When the app quits, nothing is stopped** (TQ-012 = B). When the helper is told to stop, it stops every owned tree (up to 5 s) first. When the helper starts, the orphan sweep (§2.1) stops trees left by a crashed helper.
- **One owner per Claude session id:** `claude/sessions` holds a lock per `claudeSessionId`. Chat, terminal, adopted v1 runs and the switch all go through it, so two processes never write one transcript.

### 5.4 Switching chat ⇄ terminal (same session)
1. Allowed when no turn is running and no prompt is pending. Otherwise the view asks first (copy from TR-035): Stop Claude and switch, or Cancel.
2. Close the current process (interrupt if needed, then §5.3 stop) and wait for its exit.
3. Start the other view with `resume = claudeSessionId` (no fork), same `cwd`, mode and model. Save `view` on the session.
4. The chat view shows the earlier turns from the transcript (v1's transcript reader, already used for the drawer; R-CL-33), then streams live.

Orca opens a copy in a new tab instead; we keep one session, as Juan asked.

### 5.5 What stays on `claude -p`
The Weekly sync Assistant, the command bar and the calendar keep v1's lean `claude -p` calls (`claude/cli.ts`) in the helper. They are one-shot, schema-bound and already measured. Moving them to the SDK buys nothing.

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
- WebSocket upgrades are stricter than the HTTP guard (CR14.01-01, T20.01): a browser always sends `Origin` on a WebSocket, so an upgrade with an `Origin` other than the helper's own is refused, and an upgrade with no `Origin` (a local client: main, tests) must carry the helper's per-start random token, which only `hello` on the per-user pipe hands out. The window's page is same-origin and needs no token.
- The control pipe is per user (Windows named pipe with the default per-user ACL; macOS socket in the user-data folder, mode 0600). It accepts only `hello` and `stop`.
- The renderer has no Node. The preload exposes only `version` and `pickFolder`.
- Claude's own permission system decides what Claude may do; the app only shows the prompts. Skipping all permissions is not offered (TQ-016 = A).
- The app never reads, stores or forwards Claude credentials. The CLI signs in through Anthropic's own flow.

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
   - **Unwatched sessions.** While the window is closed, Claude can wait on a prompt for hours, and nothing tells Juan unless TQ-019 adds it.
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
2. E20 the background helper (detached, adopt, survive quit, crash and orphan recovery, stop and updates, reconnect).
3. E15 Claude sessions.
4. E16 chat view and E17 terminal view.
5. E18 retire v1 hand-off paths.
6. E19 release.

E16, E17's UI and parts of E18 wait on the design and product answers (TR-035, TR-036); E14, E15, E20 and T17.01, T17.03 do not.
