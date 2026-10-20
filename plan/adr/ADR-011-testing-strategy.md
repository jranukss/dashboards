# ADR-011 · Testing: Vitest and Testing Library, Playwright and axe, fixture Claude folders, a stub `claude`
Status: accepted · 2026-10-19 · Expertise: quality

## Context
- The POC has no test runner. The project memory mentions drag smoke scripts, but they were in an old scratchpad and are not in the repo.
- R-Q-1 to R-Q-6 apply, and R-Q-3 forbids touching the real data, `~/.claude` or real project folders.

## Decision
- **Unit and component tests:** Vitest.
  - The `node` environment for `shared/` and `server/`, `jsdom` for `src/`.
  - Plus `@testing-library/react`, `@testing-library/user-event` and `vitest-axe`.
- **End-to-end tests:** `@playwright/test` on Chromium, with `@axe-core/playwright`.
  - The `webServer` setting starts the **dev server** (`npm run dev -- --port <free>`; changed 2026-10-19 while answering T01.02: both entries share `createApp`, and building on every e2e run would cost every ticket 10 to 20 s). `tests/e2e/server.spec.ts` builds and spawns the built server itself to prove `npm start` serves the same routes. The webServer runs with fixture settings: `CC_DATA` in a temp folder, `CC_CLAUDE_HOME` and `CC_CLAUDE_DESKTOP` as temp copies of the fixtures, `CC_CLAUDE_BIN=tests/fixtures/stub-claude.mjs`, `CC_OPENER_LOG`, and a free `CC_PORT`.
- **Drag tests:** `page.mouse.down`, `move` and `up` with intermediate steps, so real pointer events fire. Keyboard and touch are covered with Playwright's keyboard and touch emulation.
- **The stub `claude`:** the prompt picks a scenario (for example `#scenario:ask`). The stub writes a realistic transcript into the fixture home and prints `--output-format json` output. Scenarios: ask, finish, slow, error.
- **Scripts:**
  - `typecheck` (`tsc -b`);
  - `lint` (oxlint, zero warnings);
  - `test`;
  - `e2e`;
  - `verify`, which runs all four;
  - `shots`, a Playwright script that takes light and dark screenshots at 1440 and 360 px.

## Consequences
- Every ticket's Verification section lists these commands.
- Manual checks are kept to what can't be faked: the real desktop app, real hooks, the native folder dialog and Google Calendar.
