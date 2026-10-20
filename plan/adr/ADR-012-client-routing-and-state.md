# ADR-012 · Client: react-router 7, a cache of the server snapshot kept current over SSE, the drawer in the URL
Status: accepted · 2026-10-19 · Expertise: frontend

## Context
- task-drawer.md: "The URL includes the task so Back closes the drawer and a link reopens it."
- R-Q-4: 500 tasks, with no work per render that grows with cards × tasks.
- The POC's 942-line `store.tsx` mixes the data, a simulator and the actions.

## Decision
- **Routing:** `react-router` 7 in declarative mode. The drawer is the `?task=` search parameter.
- **The cache:** `src/data/cache.ts` keeps the snapshot plus indexes, `tasksByLane[projectId | general][status]` and the counts, updated piece by piece on each SSE change.
  - Components read it through `useSyncExternalStore` with narrow selectors.
- **Commands:** they go through `src/data/commands.ts`, which applies them locally right away and rolls them back with a toast on 409.
- **What goes in `localStorage`:** only conveniences for one browser: drafts per task, the last project used in Add task (as a fallback in the client), and whether the Archived disclosure is open. Everything else is server data.

## Consequences
- T04.01 deletes the old `src/state/*` and the old views. Each page is rebuilt on the new cache.
