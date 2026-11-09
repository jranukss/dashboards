---
id: BUG-069
epic: E05
title: Focus lands on the page after Archive, Unarchive and Delete, and the dialogs wait while the command runs (BUG-069, BUG-070)
status: in-code-review
branch: ticket/BUG-069
rounds: 0
depends_on: [T07.09]
parallel: true
mode: agent
size: S
updated: 2026-11-08
---
## Goal
After Archive, Unarchive or Delete project is confirmed, focus is on a live element, not BODY; and the Archive and Delete dialogs cannot be closed while their command is in flight, so Escape never looks like a cancel that did not cancel.

## Context
- BUG-069 and BUG-070 (`plan/bugs.md`), both found by T07.09 QA round 1 and pre-existing (T05.07, T05.08).
- Standing rule (Juan): focus dropping to BODY is blocking.
- BUG-070 choice: keep the dialog open and busy (safer and simpler than a real cancel, which would need the server to undo stops already done).

## Scope
1. After a successful Archive, Unarchive or Delete, once the new page has rendered, focus goes to the page's main (`#cc-main`) unless something already has it.
2. While the Archive or Delete command is in flight, Escape, Close, the scrim and Cancel do nothing (Cancel is aria-disabled with a reason); a refusal re-enables them.

Out of scope: other dialogs; the Undo paths (already land on main).

## Acceptance criteria
1. Given a confirmed Archive, Unarchive or Delete, then `document.activeElement` is `#cc-main`, not BODY.
2. Given the command delayed, when Escape, Cancel, Close or a scrim click happens while busy, then the dialog stays, exactly one command is sent, and the dialog closes only when the command ends.
3. `@drag` and `npm run verify` pass.

## Verification
- `npx playwright test tests/e2e/archive-focus.spec.ts`; `npx playwright test --grep @drag`; `npm run verify`.

## Progress log
- 2026-11-08 · created and started · senior-engineer · from BUG-069, BUG-070
- 2026-11-08 · ready for code review · senior-engineer · 0d9aacb

## Evidence
- Code on ticket/BUG-069 in `C:\Users\Juan Ramirez\Documents\dashboards-wt\BUG-069` at 0d9aacb: new `src/features/archive/focusPageWhenLost.ts` (two animation frames after navigate, then focus `#cc-main` if focus is BODY or detached), called from `archiveProject`, `unarchiveProject`, `deleteProject`; `ArchiveDialog` and `DeleteProjectDialog` pass no `onClose` while `busy` and disable Cancel with a reason.
- Tests: `tests/e2e/archive-focus.spec.ts` (5): focus after Archive, Unarchive, Delete; Archive and Delete dialogs stay open and busy through Escape, Cancel, Close and scrim click with one POST. 5 of 5 pass; `vitest src/features` 218 of 218.
- Full verify at 0d9aacb: `CC_E2E_WORKERS=2 npm run verify` passed (typecheck, lint, unit, 501 of 501 e2e including the whole @drag suite; exit 0, 10.2 min). Recorded hash: 0d9aacb.
- Look at: the two-frame wait in `focusPageWhenLost` (the dialog's focus restore and the page swap have no shared signal to await).
