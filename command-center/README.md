# Command Center

Local dashboard for projects, tasks (yours and Claude's), notebooks (weekly sync notes) and today's meetings. See `../SPEC.md`.

**Status: UI prototype.** It runs on sample data with a simulated Claude. Nothing reads `~/.claude`,
calls `claude`, or reads your calendar yet.

```bash
npm install
npm run dev          # http://localhost:5280
npm run build        # production build in dist/
npx vite build --mode single --outDir dist-single   # one self-contained HTML file
```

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
