# Command Center

Local dashboard for projects, tasks (yours and Claude's), notebooks (weekly sync notes) and today's meetings. See `../SPEC.md`.

**Status: UI prototype.** It runs on sample data with a simulated Claude. Nothing reads `~/.claude`,
calls `claude`, or reads your calendar yet.

Needs Node 22.12 or newer. `CC_DATA` moves the data folder (default `data/`), `CC_PORT` the port.

```bash
npm install
npx playwright install chromium   # once per machine, for npm run e2e and npm run shots
npm run dev          # http://127.0.0.1:5280 (CC_PORT, or npm run dev -- --port N; a taken port fails)
npm run build        # app in dist/, server in dist-server/
npm start            # daily use: http://127.0.0.1:5280 (builds first if dist-server/ is missing)
npx vite build --mode single --outDir dist-single   # one self-contained HTML file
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

Never set the same `CC_PORT` in two worktrees: the second server fails or, worse, answers for the first. `npm run e2e` picks a free port by itself.

## Where things are

| | |
| --- | --- |
| `src/state/types.ts` | Project, Task, ClaudeSession, Note, Meeting |
| `src/state/store.tsx` | All state and actions, saved to localStorage, plus the Claude simulator (`tick`) |
| `src/state/seed.ts` | Sample data. Meetings are placed around the current time |
| `src/lib/parseCommand.ts` | Plain-English command parser, standing in for `claude -p` |
| `src/views/` | Home, project board, notebooks, general tasks, due dates |
| `src/features/` | Command bar, add task, take note, run with Claude, task drawer, new project |

To swap in the real backends, replace the simulator, the parser, the sample meetings and the
localStorage persistence. The components stay the same.

Prototype controls (bottom of the sidebar) turn the Claude simulator on or off and restore the sample data.
