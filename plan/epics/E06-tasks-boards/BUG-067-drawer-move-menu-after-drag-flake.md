---
id: BUG-067
epic: E06
title: The Move menu does not open after a drag in the full e2e order (BUG-067)
status: in-qa
branch: ticket/BUG-067
rounds: 0
depends_on: [T06.11]
parallel: true
mode: agent
size: S
updated: 2026-11-08
---
## Goal
After a drag, clicking a card's Move button opens its menu every time, in the full e2e run as well as alone; if the cause is the test, the test waits on the right thing.

## Context
- BUG-067 (`plan/bugs.md`): `tests/e2e/drawer.spec.ts` "T06.04 @drag opening the drawer does not break dragging or the Move menu" failed in two full `CC_E2E_WORKERS=2 npm run verify` runs on v1 at `expect(getByRole('menu')).toBeVisible()` after `click` on "Move Fix login copy" (10 s timeout), and passes 8 of 8 alone.
- Drag is a hard requirement: a Move menu that fails to open after a drag is a product bug until shown to be a test race.

## Scope
1. Reproduce with the full suite or the files around it, same order and workers; keep a Playwright trace of a failure.
2. Find the root cause. Fix it in app code if the product misbehaves, in the test if the test races.
3. Prove it with repeated full-order runs.

Out of scope: changes to drag behaviour beyond the cause found; other specs.

## Acceptance criteria
1. Given the full e2e suite at `CC_E2E_WORKERS=2`, when it runs repeatedly, then the T06.04 drag-and-Move-menu test passes every time (counts in Evidence).
2. The whole `@drag` suite stays green and unchanged unless the cause is in a test.
3. `npm run verify` passes.

## Verification
- `CC_E2E_WORKERS=2 npx playwright test` repeated; `npx playwright test --grep @drag`; `npm run verify`.

## Progress log
- 2026-11-08 · created and started · senior-engineer · from BUG-067
- 2026-11-08 · root cause found: test race, not a product bug (see Evidence) · senior-engineer
- 2026-11-08 · ready for code review · senior-engineer · 209383e
- 2026-11-08 · code review passed · code-reviewer

## Evidence
- **Root cause.** The failure trace Playwright kept in the main checkout (test-results/e2e/drawer-T06-04-..., 16:59:53) shows the mouse-up at t=208603 ms and the Move click performed at t=208641 ms: 38 ms apart. dnd-kit's pointer sensor (node_modules/@dnd-kit/core/dist/core.esm.js: handleStart line ~1506 adds a capture-phase document click listener that calls stopPropagation; detach line ~1479 removes it with setTimeout(..., 50)) swallows every click for 50 ms after a drag ends, so the click did nothing and aria-expanded stayed false. The test's settle checks do not outlast that: the focus assertion is already true before the drop (closing the drawer gave the card button focus; dnd-kit restores focus only for keyboard drags, so the old comment was wrong) and the server-order poll passes in a few ms on a fast machine. A person cannot click a grip within 50 ms of releasing, so the product is fine; the click guard is intended (it stops a drop from opening the card).
- **Reproduced** with a throwaway spec (deleted): same flow, force-click the Move button right after mouse.up: 2 of 3 failed with the menu not visible; with 20, 40, 70 and 120 ms gaps 12 of 12 passed.
- **Fix** (test only): tests/e2e/drawer.spec.ts waits 100 ms (DND_CLICK_GUARD_MS, with the reason in a comment: the guard is a library timer with no state to wait on) before the Move click, and the misleading comment is corrected. No other spec clicks after mouse.up. No app code changed.
- Runs on ticket/BUG-067 in C:UsersJuan RamirezDocumentsdashboards-wtBUG-067 at 209383e: `npm run verify` with CC_E2E_WORKERS=2: typecheck, lint, unit and 474 of 474 e2e passed (exit 0, 9.1 min; the drawer test ran in the full order); `npx playwright test --grep @drag` (workers 4): 49 of 49 passed; `-g "T06.04 @drag opening" --repeat-each 30`: 30 of 30. Before the fix, a full run at the same workers on the unchanged code passed too (the race needs the click under 50 ms), and 40 and 40 repeats under CPU load passed: the failure depends on how fast the machine is, not on spec order or leftover state.
- Look at: the 100 ms fixed wait (the one place a fixed wait is justified, per the comment).

## Code review — round 1
Date 2026-11-08 · reviewer code-reviewer · verdict: approved, no findings.

- **Claim verified in the library.** `node_modules/@dnd-kit/core/dist/core.esm.js`: `handleStart` (line 1504-1508) adds a capture-phase document `click` listener with `stopPropagation` once the 5 px constraint is met; `detach` (line 1479) removes the document listeners with `setTimeout(..., 50)`. So every click is swallowed for 50 ms after a pointer drag ends. Matches the 38 ms in the trace.
- **A user cannot hit it.** A 50 ms gap between releasing the button and clicking a different target is below human reaction and below a physical double-press. The guard is intended (the drop must not open the card). Keyboard drops use `KeyboardSensor`, which does not use this listener, and the next action is a key press. Touch drops: the same guard swallows only the synthetic click that follows the lift, which is the point; a second tap on Move cannot land within 50 ms. No product path clicks within 50 ms of a drop.
- **Fixed 100 ms wait is acceptable.** The guard is a library `setTimeout` with no DOM or state signal to poll, and the test already waits on focus and server order. 100 ms is twice the guard, named, and commented; the fix is in the test only, as the ticket allows. Non-blocking note only: none.
- **Scope.** Only `tests/e2e/drawer.spec.ts` changed (+5 -1); no test weakened; no app code touched.
- **Checks run** in the ticket worktree at 209383e (port 5391, not 5284): `CC_E2E_WORKERS=2 npx playwright test -g "T06.04 @drag opening" --repeat-each 20`: 20 passed. `CC_E2E_WORKERS=4 npx playwright test --grep @drag`: 49 passed. I did not re-run the full `npm run verify` (9 min; per the request I ran the spec with repeats and the @drag suite only); the engineer's 474/474 is taken as their evidence, not mine.
