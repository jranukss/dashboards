# ADR-001 · One Node process for dev and daily use
Status: accepted · 2026-10-19 · Expertise: backend and local runtime

## Context
- R-RUN-1 wants `npm run dev` for development and `npm start` for daily use, with the API in the same Node process.
- The POC's API exists only as a Vite plugin (`server/api.ts`), so it runs only under the dev server.
- The machine has Node 22.12.0. Type stripping is unflagged only from Node 22.18, and `node:sqlite` only from 22.13.

## Decision
- Move the API into a framework-free `createApp(config)` request handler in `server/app.ts`. Two entries mount it:
  - `server/vite-plugin.ts` for `npm run dev`;
  - `server/main.ts`, a `node:http` server that serves `dist/` and the API, for `npm start`.
- `npm run build` does two things:
  - it builds the client to `dist/`;
  - it runs `vite build --ssr server/main.ts --outDir dist-server` to build the server.
- `npm start` runs `node dist-server/main.js`. A `prestart` script builds first if `dist-server/` is missing.
- Minimum Node is 22.12. It is declared in `engines` and checked first thing in `main.ts` and in the plugin, with a clear message (R-RUN-4).
- Bind `127.0.0.1`, port `CC_PORT` (default 5280).

## Options considered
- **`tsx` or `--experimental-strip-types` at runtime.** It adds a dependency, or prints an experimental warning on 22.12, and restricts which TS syntax can be used.
- **Keep Vite as the daily server.** It watches files, recompiles on demand and is slower to start. Daily use shouldn't depend on a dev tool.
- **A separate API process.** It needs two commands, or a process manager, and cross-origin calls that weaken R-RUN-2.

## Consequences
- The daily server and the dev server run the same handler, and Playwright tests run against the built server.
- Background `claude -p` children belong to whichever process started them. A dev-server restart orphans them, so pids are stored and re-adopted (ADR-006).
