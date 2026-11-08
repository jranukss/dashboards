---
id: BUG-067
epic: E06
title: The Move menu does not open after a drag in the full e2e order (BUG-067)
status: in-progress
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
