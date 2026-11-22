# ADR-013 · Electron + electron-vite; the v1 server runs in a helper process; the window loads its origin
Status: accepted (stack: Juan, 2026-11-18; transport: tech lead) · amended 2026-11-18 after TQ-012 = B (server moves from main into the helper, ADR-020; terminal over WebSocket instead of IPC) · Expertise: backend and local runtime, frontend, quality

## Context
- Juan's decision: v2 moves to Orca's stack (Electron + electron-vite + React) and keeps our UI, data model and store.
- v1 is one Node process: `createApp(config)` serves `/api`, SSE and the hook endpoint behind a tested localhost guard (ADR-001, ADR-003). 120 tickets and the whole Playwright suite assume HTTP.
- TQ-012 = B: sessions keep running after the app quits, so the process that owns sessions (and writes their status to the store) must outlive the window.

## Decision
- electron-vite builds four entries: `electron/main.ts`, `electron/preload.ts`, `host/main.ts` (the helper) and the renderer (`src/`, same entry).
- The helper runs `createApp` on `127.0.0.1:0`. The BrowserWindow loads that origin, so the client, SSE and the guard work unchanged. Main never touches the store.
- Chat traffic uses HTTP + SSE (new `/api/sessions/*` routes, `chat` events). Terminal I/O uses a WebSocket on the helper (`/api/terminal/:sessionId`), guarded on upgrade.
- The preload exposes only `version` and `pickFolder()` (the native dialog lives in main). Amended 2026-11-19 (TR-036 answer): also `helper.restart()`, `helper.quitAndStop()`, and on the local startup page `startup.info/retry/copyLogPath`, each checked against its sender frame (architecture §2.3). Amended 2026-11-22: also `focusWindow()` (T14.05: the page's `window.focus()` does not restore a minimised window) and the value `platform` (T16.02, for the area keys). Electron serves a second renderer entry, `electron/startup/`, for the whole-window helper pages.
- Dev: the helper proxies non-API GETs to the electron-vite renderer server; the guard is never loosened. `npm run dev` (browser harness) stays for tests.
- One app instance per user (`requestSingleInstanceLock`), one helper per user (ADR-020). Electron defaults: sandbox, contextIsolation, no nodeIntegration, navigation locked, CSP.

## Options considered
- **A (chosen, amended):** server in the helper. One writer for the store and the sessions, which survive quitting; all v1 tests kept.
- **A0 (original):** server in main plus IPC for the terminal. Simplest, but every session would end with the app, against TQ-012 = B.
- **B:** server in main, sessions in the helper. Status written while the app is closed would need a second store writer or a replay queue.
- **C:** everything over IPC. Rewrites the data layer and SSE.

## Consequences
- E14 builds the helper as a child of main first (T14.02); E20 makes it detached and long-lived.
- Moving `/api` to IPC later is no longer a goal: the helper must serve the window over HTTP.
- Terminal tests can run in the browser harness when node-pty loads in plain Node (T14.01); otherwise in `npm run e2e:app`.
