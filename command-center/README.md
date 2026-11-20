# Command Center

Local dashboard for projects, tasks (yours and Claude's), notebooks (weekly sync notes) and today's meetings. See `../SPEC.md`.

**Status: v1 in progress.** The shell, routes and live sidebar read the local store; most pages are placeholders until their epics.

Needs Node 22.12 or newer. `CC_DATA` moves the data folder (default `data/`), `CC_PORT` the port. The Electron app keeps its data in its own user-data folder (`<userData>/data`; `CC_DATA` still wins). On its first start with no store there, it copies v1's `cc-store.json`, `conversations/` and `notebooks/` from `CC_V1_DATA` (default `data/` in this folder) once, keeps the untouched file as `backups/cc-store-v<schemaVersion>-before-v2-import.json`, and never writes to the v1 folder.

```bash
npm install
npx playwright install chromium   # once per machine, for npm run e2e and npm run shots
npm run dev          # http://127.0.0.1:5280 (CC_PORT, or npm run dev -- --port N; a taken port fails)
npm run build        # app in dist/, server in dist-server/
npm start            # daily use: http://127.0.0.1:5280 (builds first if dist-server/ is missing)
npx vite build --mode single --outDir dist-single   # one self-contained HTML file
npm run app          # the Electron window (builds out/ first when it is missing or older than the code); a second run focuses the first window
npm run app:dev      # the same with HMR; the window is served by the helper process, which proxies the renderer in development
npm run app:build    # out/ only
```

## Checks

```bash
npm run typecheck    # tsc -b
npm run lint         # oxlint, warnings fail
npm test             # Vitest: node project (shared/, server/) and jsdom project (src/)
npm run e2e          # Playwright on Chromium; starts the dev server on a free port (or CC_PORT)
npm run verify       # all four; every ticket runs it
npm run perf         # timing budgets (*.perf.test.ts), left out of npm test; run it for tickets with a speed budget and T13.01
npm run shots -- <route> [--dark] [--narrow]   # screenshot to test-results/shots/
```

`shots` in other shells:
- Windows PowerShell 5.1 drops a bare `--`, and then npm swallows flags it does not know, so quote the separator: `npm run shots -- '--' / --dark`.
- Git Bash turns a leading `/` into its install folder: `MSYS_NO_PATHCONV=1 npm run shots -- / --dark`, or leave the route out for `/`.
- The script refuses a route that looks like a file path or a URL (`//host`, `http://…`) and any option it does not know.

When another worktree is running tests, use `CC_E2E_WORKERS=2 npm run verify` (Git Bash). In PowerShell: `$env:CC_E2E_WORKERS=2; npm run verify`. Unset or invalid means Playwright's default worker count.

Never set the same `CC_PORT` in two worktrees: the second server fails or, worse, answers for the first. `npm run e2e` picks a free port by itself.

## Where things are

| | |
| --- | --- |
| `src/app/` | Entry, routes, providers and the live sidebar |
| `src/pages/` | Pages (placeholders until their epics) |
| `src/data/` | The client cache, fed by `GET /api/state` and the event stream, and the command client |
| `src/ds/` | The design system, with a dev-only gallery at `/__ds` |
| `server/`, `shared/` | The local API and the model shared with the browser |
