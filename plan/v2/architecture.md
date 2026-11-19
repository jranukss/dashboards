# Command Center v2: architecture

Owner: tech lead. Written 2026-11-18 while v1's tail (T13.09 → T13.10 → T13.05) finishes. No v2 ticket starts before T13.05 is done.

Sources: Juan's v2 decisions (2026-11-18, passed on by the main thread), v1's `plan/architecture.md` and ADR-001 to ADR-012, the code on `v1` at `0fb7aad`, the Orca reference source (stablyai/orca, MIT, commit 44cf9c33, v1.4.214; read only, nothing installed or run from it), and Anthropic's Agent SDK docs (checked 2026-11-18, cited in §9).

Each section names the expertise that drove it. Decisions are ADRs in `adr/` (ADR-013 onward, continuing v1's numbering).

## 1. What v2 is

A port of the v1 app into an Electron desktop app, plus Claude Code running inside it. **Kept as is:** the UI and design system (`src/ds`, `design/`, `handoff/`), projects, tasks, boards and drag, Home, due dates, weekly sync, command bar, calendar, settings, the data model and the JSON store, the server-owned commands with SSE, and the test suites. **New:** a chat view (Agent SDK on Juan's installed `claude`) and a terminal view (the real `claude` CLI in node-pty with xterm.js), on the same Claude session, opened from a task, a project or a general conversation. **Builds:** a Windows installer and an unsigned macOS `.dmg` built on Juan's Mac.

Not in v2 (kept lean, see ADR-019): Orca's daemon, multi-agent support, worktrees, remote servers, mobile, accounts, telemetry, auto-update, localization.

## 2. Process shape (ADR-013)

```
Electron main process (Node, one per machine: single-instance lock)
  ├─ the v1 server, unchanged in shape: createApp(config) on 127.0.0.1:<random port>
  │    /api/* (commands, state, SSE events, folders, open, claude, sessions …), POST /api/hooks
  ├─ claude/sdk/      chat sessions: query() from @anthropic-ai/claude-agent-sdk,
  │                   our own spawnClaudeCodeProcess, prompt registry (permissions, questions)
  ├─ claude/pty/      terminal sessions: node-pty running the real `claude`
  ├─ claude/sessions  one owner per Claude session id; chat ⇄ terminal hand-over
  └─ host/            v1 host module + Electron adapters (dialog, shell, app paths)
        ▲ HTTP + SSE (same origin)          ▲ IPC (terminal bytes only)
BrowserWindow (renderer, sandboxed, contextIsolation)
  loads http://127.0.0.1:<port>/  → the v1 React app (src/) + new chat and terminal views
  preload exposes window.cc.terminal { open, write, resize, close, onData, onExit } and nothing else
```

- **The server moves into main as it is.** `createApp(config)` is framework-free (v1 ADR-001), so main imports it and listens on `127.0.0.1:0`. The window loads that origin, so `fetch('/api/...')`, SSE and the v1 guard (Host, Origin, no-Origin refusal, JSON content type) work unchanged. (Backend; local runtime.)
- **Why not IPC for everything:** 120 done tickets, the client data layer (`src/data/api.ts`, SSE) and the Playwright suite all speak HTTP. Keeping it makes the port a packaging change, not a rewrite. The hooks need an HTTP listener anyway. A later move to IPC stays mechanical, because only `src/data/api.ts` and the SSE client know the transport. (Quality; cost.)
- **IPC only for the terminal:** keystrokes and PTY output are a byte stream, latency-sensitive, and node-pty only exists inside Electron. A typed preload bridge (`contextBridge`) with sender-origin checks carries it. (Frontend; security.)
- **Chat goes over HTTP + SSE**, like v1's background replies: `POST /api/sessions/:id/send` in, `chat` events out (batched every 50 ms). That keeps the chat view testable in the plain-browser Playwright harness with a fake SDK (§7).
- **Dev mode:** `npm run app:dev` runs electron-vite. Main starts the server; the window loads main's origin; in dev only, main proxies non-`/api` GETs to `ELECTRON_RENDERER_URL` (the electron-vite renderer server) and Vite's HMR socket connects to its own port. The guard is not loosened. `npm run dev` (the v1 browser harness, Vite plugin) stays for tests and quick UI work.
- **Single instance:** `app.requestSingleInstanceLock()`. A second launch focuses the first window. Two processes must never own one store.
- **Electron security defaults:** `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`; `will-navigate` refused off our origin; `setWindowOpenHandler` denies and sends `http(s)` links to `shell.openExternal`; permission requests denied except notifications; a CSP header from the server (`default-src 'self'`; fonts self-hosted already). IPC handlers check `event.senderFrame.url` starts with our origin.

## 3. How today's code maps into v2

| v1 | v2 |
| --- | --- |
| `server/main.ts` (npm start), `server/vite-plugin.ts` | `electron/main.ts` starts `createApp`; the Vite plugin stays for the browser test harness |
| `server/config.ts` (`data/` beside the app) | data folder under the app's user-data folder, `CC_DATA` override kept (TQ-011) |
| `host/folderPicker.ts` (PowerShell dialog) | Electron `dialog.showOpenDialog` (both OSes); the PowerShell path is removed |
| `host/opener.ts` (`rundll32`, `open`) | `shell.openPath` / `shell.openExternal` |
| `host/terminal.ts`, `host/windowFocus.ts` (wt.exe, cmd, window focus) | replaced by the in-app terminal (TQ-014) |
| `claude/runs.ts` (background `claude -p`), `[NEEDS INPUT]` | app sessions through the SDK (TQ-013); adopted v1 runs followed until they end |
| `claude/conversation.ts` (general tasks, `claude -p`) | chat sessions with read-only tools (R-CL-41 kept) |
| `claude/deeplinks.ts`, `desktop.ts`, `linker.ts` | retired (TQ-009); desktop-linked tasks continue in the app by `--resume <cliSessionId>` |
| `claude/follower.ts`, `transcript.ts`, `status.ts` | kept for sessions the app does not own (adopted runs, legacy links); app sessions get status from the SDK stream or hooks |
| `claude/hooks/*` | kept; the hook command runs the app's own executable as Node (`ELECTRON_RUN_AS_NODE=1`) |
| `claude/cli.ts` lean `claude -p` calls (Assistant, command bar, calendar) | unchanged: cheap, structured, tested |
| Browser `Notification` API | unchanged; Electron shows it as an OS notification |
| `src/` (React app, DS) | unchanged, plus chat view, terminal pane, session entry points |

Target folders added: `electron/` (main entry, preload, window, menu, packaging hooks), `server/claude/sdk/`, `server/claude/pty/`, `server/claude/sessions/`, `src/features/session/` (chat and terminal views), `build/` (icons, electron-builder config).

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
  permissionMode: 'default' | 'acceptEdits' | 'auto' | 'plan'
  model?: string
  readOnly?: boolean               // general conversations: Read, Glob, Grep, WebSearch, WebFetch, AskUserQuestion (R-CL-41)
  state: 'idle' | 'working' | 'waiting' | 'stopped' | 'failed'   // coarse, survives restart
  question?: string; finalText?: string; error?: string
  pid?: number; pidStartedAt?: number   // the owned process, for quit cleanup and the orphan sweep
  createdAt: number; updatedAt: number; lastActivityAt?: number; rev: number
}
```

- `Store.sessions: ClaudeSession[]`. `TaskSession.kind` gains `'app'` with `appSessionId`, so every v1 task view (live line, card action, Respond, history) keeps reading the task.
- Migration v4 → v5 (pure, tested on fixtures, R-DATA-6): background `TaskSession`s become `ClaudeSession` records (`claudeSessionId = cliSessionId`), the task points at them. Desktop links are handled per TQ-009. General-task `chat` stays readable; new messages go through a session.
- Live state (streaming text, current tool, "Claude is working") stays in memory (v1's `LiveMap` rule), pushed over SSE.
- Pending permission and question prompts live in main's memory only. They are lost if the app quits; Claude asks again when the session resumes (TQ-012).

## 5. Claude inside the app (AI engineering; ADR-014, ADR-015, ADR-016)

### 5.1 Chat view: Agent SDK on the installed CLI
- `query({ prompt: inbox, options })` per session, in streaming-input mode, so `interrupt()`, `setPermissionMode()` and `setModel()` work.
- Options: `pathToClaudeCodeExecutable` = the `claude` found by `host/locate.ts` (R-OS-3); `spawnClaudeCodeProcess` = our spawner (§5.3); `cwd`; `sessionId` (new) or `resume` (existing); `permissionMode`; `model`; `systemPrompt: { type: 'preset', preset: 'claude_code' }`; `settingSources: ['user', 'project', 'local']` (Juan's CLAUDE.md files and settings apply as in the terminal); `includePartialMessages: true`; `canUseTool`; `onUserDialog` answering `cancelled` with `supportedDialogKinds: []` (as Orca does; see §9).
- Read-only sessions (general conversations) set `tools`/`allowedTools` to the R-CL-41 list plus `AskUserQuestion`.
- **Inbox:** an async-iterable queue with `push`, `fail` and `end` (adapted from Orca's `claude-agent-sdk-user-message-queue.ts`, MIT notice kept). A message sent while Claude works is queued and shown as queued.
- **Normalisation:** SDK messages become our `ChatItem`s: `you`, `claude` (text, deltas coalesced), `activity` (tool use and result, labelled by v1's `describeTool`), `result` (duration, cost, `is_error`), `error` (rate or usage limit text shown as the reason, never retried automatically; v1 §7).
- **Permissions and questions:** `canUseTool(toolName, input, options)` registers a prompt in a per-session registry and resolves only when Juan answers. `AskUserQuestion` arrives the same way (documented SDK behaviour) and is a question prompt: answers go back as `updatedInput: { questions, answers }`, with "Other" text as the answer. Allow, Allow always (echoing a `suggestions` entry), Deny with a message. The abort signal forgets the prompt and answers `null`. A request we cannot decode is denied. Tool text is stripped of ANSI and control characters before display. Questions and plan approval are never auto-answered.
- **Status:** working while a turn runs; Waiting while a prompt is pending; at the end of a turn In review, or Waiting when the final text asks a question (product rule pending TR-035); failed → Waiting with the reason (TQ-006 A, as v1). Task transitions reuse v1's write path: top of the lane, history line, the `question` and `finished` events, toasts, notifications, the manual-move rule (Q-004), and no events for archived projects (Q-039).
- **Idle processes:** each `claude` process costs memory. A chat process is closed after 10 minutes with no turn running and no prompt pending; the next send resumes it.

### 5.2 Terminal view: node-pty + xterm.js
- Main spawns `claude` (argument array, no shell) in node-pty (ConPTY on Windows): `--session-id <id>` for a new session or `--resume <id>`, plus `--permission-mode` and `--model`, in the session's `cwd`, with the same environment as chat.
- The renderer's xterm.js pane talks to it over the preload bridge. Main keeps a 1 MB scrollback ring per session, so a pane that unmounts and remounts (drawer closed, page changed) re-attaches without losing output.
- **Status from hooks** (v1 ADR-009, already installed): events carry `session_id`. `UserPromptSubmit` → working; `Notification` with `permission_prompt` → Waiting; `Stop` → end of turn, then the transcript tail decides In review or Waiting (v1's R-CL-23 rule). The process exiting → stopped. OSC 7501 is a possible later fallback; it is not planned.

### 5.3 Owning the processes (lean version of Orca's `spawnClaudeCodeProcess` use)
- `spawnClaudeCodeProcess` returns our child: `child_process.spawn(command, args, { cwd, env, stdio: 'pipe', windowsHide: true, detached: posix })`. Windows `claude.exe` is spawned directly. A `.cmd` shim is resolved to its script and run with Node, never through a shell (CVE-2024-27980). POSIX children get their own process group.
- **Environment:** v1's `childEnv()` (strips `CLAUDECODE`, `CLAUDE_CODE_ENTRYPOINT`, `CLAUDE_CODE_SSE_PORT`; R-CL-42), plus case-insensitive stripping on Windows. `ANTHROPIC_API_KEY` and `ANTHROPIC_AUTH_TOKEN` are stripped so the CLI uses Juan's own login (assumed, pending TQ-017).
- **Stop:** end stdin, wait up to 3 s, then kill the tree (`taskkill /PID <pid> /T /F` on Windows, `kill(-pgid)` on POSIX), then confirm it exited. On quit, `before-quit` waits (up to 5 s) for every owned tree to stop (TQ-012 A). At start, an orphan sweep stops recorded pids whose start time still matches (v1's `processStartTime`).
- **One owner per Claude session id:** `claude/sessions` holds a lock per `claudeSessionId`. Chat, terminal, adopted v1 runs and the switch all go through it, so two processes never write one transcript.

### 5.4 Switching chat ⇄ terminal (same session)
1. Allowed when no turn is running and no prompt is pending. Otherwise the view asks first (copy from TR-035): Stop Claude and switch, or Cancel.
2. Close the current process (interrupt if needed, then §5.3 stop) and wait for its exit.
3. Start the other view with `resume = claudeSessionId` (no fork), same `cwd`, mode and model. Save `view` on the session.
4. The chat view shows the earlier turns from the transcript (v1's transcript reader, already used for the drawer; R-CL-33), then streams live.
Orca opens a copy in a new tab instead; we keep one session, as Juan asked.

### 5.5 What stays on `claude -p`
The Weekly sync Assistant, the command bar and the calendar keep v1's lean `claude -p` calls (`claude/cli.ts`): they are one-shot, schema-bound and already measured. Moving them to the SDK buys nothing.

## 6. Packaging (Infrastructure; ADR-017)
- **electron-builder.** Windows: NSIS, per-user (no admin), unsigned, desktop and Start menu shortcuts, `npm run dist:win`. macOS: `dmg`, ad-hoc signed (`identity: '-'`), hardened runtime and notarization off, built on Juan's Mac with `npm run dist:mac`; the architecture follows TQ-015.
- `asarUnpack` for node-pty's native files. The SDK's bundled platform `claude` binaries are excluded (we always pass `pathToClaudeCodeExecutable`), which saves a large download.
- No auto-update and no code signing (Juan's decision: unsigned local builds are fine). A locally built installer has no download mark, so SmartScreen and Gatekeeper quarantine do not apply on the machine that built it.
- **macOS specifics** (agent work, checked on the Mac with Juan): an app opened from Finder does not get the login shell's `PATH`, so main reads it once at start (`$SHELL -ilc env`, 3 s timeout, fallback to the R-OS-3 locations). An application menu with Edit roles is needed or Cmd+C and Cmd+V do nothing. `~/Documents` access prompts appear the first time (TCC).

## 7. Testing (Quality; ADR-011 extended)
| Layer | Tool | What |
| --- | --- | --- |
| Unit | Vitest (node) | spawner (fake spawn), env scrub, inbox queue, normalisation, prompt registry, status mapping, session lock and hand-over, migration v5, hook mapping |
| Component | Vitest + jsdom + axe | new DS components (chat items, cards, composer, session header, terminal frame) |
| E2E, browser harness | Playwright (Chromium) on `npm run dev:fixtures` | every v1 spec unchanged; chat flows with the **fake SDK** (`CC_FAKE_SDK=1`: a scripted `query()` double with scenarios reply, tools, permission, question, error, long stream, interrupt) |
| E2E, app | Playwright `_electron` (`npm run e2e:app`) | the app starts on fixture data; terminal pane with the stub `claude` in a PTY; switch views; quit leaves no child process |
| With Juan | ticket checklists | the real CLI (chat, cards, terminal, switch), the installer, the Mac build |

- Isolation (R-Q-3) holds: `CC_DATA`, `CC_CLAUDE_HOME`, `CC_CLAUDE_BIN` and the fake SDK are passed to the Electron process too. Tests never use Juan's data or login.
- The fake SDK sits behind the same `queryImpl` seam Orca uses (`openClaudeStreamJsonConnection(..., queryImpl)`), so tests exercise our manager, not the SDK's wire protocol. One real-CLI check per release is with Juan (T19.03).

## 8. Security
- v1 §8 stands for the HTTP server: 127.0.0.1 only, the guard, the hook token, argument arrays, `resolveFolder` on every path.
- The renderer has no Node. The preload exposes only the terminal bridge; every IPC call is checked against our origin and a known session id.
- Claude's own permission system decides what Claude may do; the app only shows the prompts. Skipping all permissions is not offered (assumed, pending TQ-016).
- The app never reads, stores or forwards Claude credentials. The CLI signs in through Anthropic's own flow.

## 9. Risks and assumptions
1. **Terms (checked 2026-11-18).** Anthropic's Claude Code legal page says developers building products with the Agent SDK should use API keys, and that third parties may not offer Claude.ai login or route requests through subscription credentials on behalf of their users. It also says this does not prevent "an end user from signing in to the unmodified Claude Code binary with their own Claude subscription". Command Center is Juan's personal app: it runs his installed, unmodified `claude`, signed in through Anthropic's flow, for himself only, and it never handles credentials. **Assumption:** this is ordinary individual use. If Command Center is ever shared with others, each person must use their own login, or the app switches to API keys. Usage limits "assume ordinary, individual usage of Claude Code and the Agent SDK". Billing: Anthropic's support article (updates of 2026-06-15 and 2026-10-07) says Agent SDK and `claude -p` use on a plan sign-in still draws from the plan's usage limits; the separate SDK credit announced earlier is paused. This can change; T19.03 rechecks it.
2. **SDK ↔ CLI versions.** The SDK version tracks a Claude Code version (SDK 0.3.N ↔ CLI 2.1.N). Features need a CLI at least that new. We pin the SDK at or below Juan's installed CLI, and Settings → Machine warns when the CLI is older than the pinned SDK needs (T15.02).
3. **`onUserDialog` is not in the public SDK reference.** Questions reach the app through `canUseTool` (`AskUserQuestion`), which is documented. We wire `onUserDialog` the way Orca does (no dialog kinds declared, answer `cancelled`) and revisit if a needed kind appears.
4. **node-pty on Windows** needs a native build or a prebuilt binary that matches Electron. Spike T14.01 decides before any terminal work.
5. **Memory:** every live `claude` process costs memory; mitigated by the 10-minute idle close and one process per session.
6. **macOS PATH and TCC** (§6), checked only on Juan's Mac (T19.02).
7. **Undocumented internals reused from v1** (transcript format, hook payloads) can change with CLI updates; v1's tolerant readers and tests stay.

## 10. Reusing Orca (MIT; ADR-019)
Worth adapting, with the MIT notice (`THIRD_PARTY_NOTICES.md` plus a header line "Adapted from stablyai/orca (MIT), commit 44cf9c33, <file>"):
- the user-message queue (`sdk-transport/claude-agent-sdk-user-message-queue.ts`);
- the permission callback shape: questions and plan approval are never auto-answered, abort answers `null`, bad requests are denied (`structured/permissions/claude-structured-inbound-control.ts`), and presentation sanitising (`claude-permission-presentation.ts`);
- base SDK options and the permission-mode map (`structured/launch/claude-structured-launch-resolution.ts`);
- environment scrubbing ideas (`child-process/claude-child-process-environment.ts`);
- electron-builder and electron-vite config shape (small subset only).

Not taken: the daemon and PTY subprocess host, the provider-process ownership journals and exit-proof ladders, the journal translation layer, accounts, multi-agent registry, OSC 7501, worktrees, remote, mobile, localization, telemetry, update channels. Orca's `AGENTS.md` is not our rules.

## 11. Build order
E14 Electron foundation → E15 Claude sessions in main → E16 chat view and E17 terminal view → E18 retire v1 hand-off paths → E19 release. E16, E17's UI and E18 wait on the design and product answers (TR-035, TR-036) and on Juan's TQ answers; E14 and E15 do not.
