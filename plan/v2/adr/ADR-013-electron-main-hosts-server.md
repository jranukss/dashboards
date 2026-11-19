# ADR-013 · Electron + electron-vite; the main process hosts the v1 server; IPC only for the terminal
Status: accepted (stack: Juan, 2026-11-18; transport: tech lead) · 2026-11-18 · Expertise: backend and local runtime, frontend, quality

## Context
- Juan's decision: v2 moves to Orca's stack (Electron + electron-vite + React) and keeps our UI, data model and store.
- v1 is one Node process: `createApp(config)` serves `/api`, SSE and the hook endpoint behind a tested localhost guard (ADR-001, ADR-003). 120 tickets and the whole Playwright suite assume HTTP.
- The terminal view needs a low-latency byte stream, and node-pty runs only in the Electron process.

## Decision
- electron-vite builds three bundles: `electron/main.ts`, `electron/preload.ts`, and the renderer (`src/`, same entry).
- Main imports `createApp` and listens on `127.0.0.1:0`. The BrowserWindow loads that origin, so the client, SSE and the guard work unchanged.
- Chat traffic uses the same HTTP + SSE path (new `/api/sessions/*` routes, `chat` events).
- Terminal I/O uses IPC through a typed `contextBridge` API (`window.cc.terminal`), checked against our origin.
- Dev: main proxies non-API GETs to the electron-vite renderer server; the guard is never loosened. `npm run dev` (browser harness) stays for tests.
- One instance per machine (`requestSingleInstanceLock`). Electron defaults: sandbox, contextIsolation, no nodeIntegration, navigation locked, CSP.

## Options considered
- **A (chosen):** server in main plus IPC for the terminal. The smallest port, all tests kept, and hooks need HTTP anyway. Cost: a localhost port stays open (same as v1, same guard).
- **B:** everything over IPC. Closes the port except for hooks, but rewrites the data layer and SSE, and every e2e test would need Electron.
- **C:** keep a browser app and add a separate terminal helper. Not what Juan chose.

## Consequences
- E14 is mostly packaging, adapters and a data-folder move, not a rewrite.
- Moving `/api` to IPC later touches only `src/data/api.ts` and the SSE client.
- Terminal tests need Playwright's `_electron` runner (`npm run e2e:app`).
