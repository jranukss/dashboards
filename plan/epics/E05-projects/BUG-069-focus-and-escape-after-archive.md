---
id: BUG-069
epic: E05
title: Focus lands on the page after Archive, Unarchive and Delete, and the dialogs wait while the command runs (BUG-069, BUG-070)
status: in-review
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
- 2026-11-08 · code review passed · code-reviewer
- 2026-11-08 · QA passed · qa-engineer

## Evidence
- Code on ticket/BUG-069 in `C:\Users\Juan Ramirez\Documents\dashboards-wt\BUG-069` at 0d9aacb: new `src/features/archive/focusPageWhenLost.ts` (two animation frames after navigate, then focus `#cc-main` if focus is BODY or detached), called from `archiveProject`, `unarchiveProject`, `deleteProject`; `ArchiveDialog` and `DeleteProjectDialog` pass no `onClose` while `busy` and disable Cancel with a reason.
- Tests: `tests/e2e/archive-focus.spec.ts` (5): focus after Archive, Unarchive, Delete; Archive and Delete dialogs stay open and busy through Escape, Cancel, Close and scrim click with one POST. 5 of 5 pass; `vitest src/features` 218 of 218.
- Full verify at 0d9aacb: `CC_E2E_WORKERS=2 npm run verify` passed (typecheck, lint, unit, 501 of 501 e2e including the whole @drag suite; exit 0, 10.2 min). Recorded hash: 0d9aacb.
- Look at: the two-frame wait in `focusPageWhenLost` (the dialog's focus restore and the page swap have no shared signal to await).

## Code review — round 1
Date 2026-11-08. Reviewer: code-reviewer. Verdict: approved, no blocking findings.

Checked: diff `v1...ticket/BUG-069` (6 files), `Dialog`, `Button`, `AppShell`, `send`/`postCommand`. Scope respected; no new dependency; no `any`.

Commands run in the worktree at 0d9aacb (settings.json sha256 unchanged, port from `freePort`, never 5284):
- `npx playwright test tests/e2e/archive-focus.spec.ts`: 5 passed.
- Fix reverted (the four source files restored to v1, spec kept): 5 of 5 failed (3 on `toBeFocused`, 2 timeouts waiting for the dialog to stay); source restored to 0d9aacb, worktree clean.
- archive, archive-runs, delete-project and archive-focus specs: 42 passed (T07.09 stopFailures toasts and Undo covered there).
- `npx playwright test --grep @drag`: 49 passed.
- Full `npm run verify` not re-run, as asked; relying on the engineer's 501 e2e at 0d9aacb for the rest.

Judgement:
- `#cc-main` is the right target: `main#cc-main` has `tabIndex={-1}` (AppShell:55), is the same target as the skip link and the sidebar's `closeMenu`, so a screen reader reads the page from its start, and the next Tab goes to the first control in the page (WCAG 2.4.3 holds).
- Two frames: reasonable. The Dialog's focus return to the opener runs on unmount; the check "BODY or detached" makes the helper a no-op if anything else already has focus, so it cannot steal focus.
- No regression: `archiveProject` still toasts stopFailures and Undo after the focus call.

Findings
- CR-BUG-069-01 (non-blocking) · `src/features/dialogs/ArchiveDialog.tsx:42`, `DeleteProjectDialog.tsx:48`, `src/data/api.ts:26`: while busy there is no way out if the POST never answers. `fetch` has no timeout, so a half-open connection leaves the dialog uncloseable until the page is reloaded. A refusal or a down server does resolve (`unreachable`/`refused` re-enable it), so this is only the hang case, and the server's stop step is bounded. Suggested fix: a long client-side timeout (for example 30 s via `AbortSignal.timeout`) in `postCommand` that returns `unreachable`, or record it as a known limit.
- CR-BUG-069-02 (non-blocking) · same dialogs: the header Close button stays visually enabled and silent while busy (it has `onClick` undefined, not `aria-disabled`). Cancel explains itself; Close does not. Suggested fix: leave as is, or pass the same reason to the icon button if it supports it.


## QA — round 1
Date 2026-11-08. Commit tested 0d9aacb (worktree log matches). Fixture store `default` via `dev:fixtures` servers on free ports (never 5284); ~/.claude/settings.json sha256 1e62960f... before and after. Scratch script (real keyboard and mouse, own chromium): `test-results/qa/BUG-069/` in the worktree.

Automated
- archive-focus, archive, archive-runs, delete-project specs: 42 passed.
- `npx playwright test --grep @drag`: 49 passed (real-mouse drag suite, includes between lanes and reorder). Full verify not re-run, as asked.

Acceptance
1. PASS: after confirming Archive, Unarchive and Delete by keyboard (Enter/Space), `document.activeElement` was `MAIN#cc-main` in light 1280, dark 1280 and dark 360; the next Tab reached the first control (Add task on the Home board; Home link after Unarchive).
2. PASS: with a live slow background run on Playground and POST /api/commands delayed 3.5 s, Escape (twice), Cancel, Close, a scrim click and Enter on the focused button left the dialog open (Archive and Delete), confirm `aria-busy=true`, exactly 1 POST; the dialog closed when the command ended, the run pid was dead afterwards, focus ended on `#cc-main`. Cancel is `aria-disabled=true` with title and aria-describedby text "Waiting for the background runs to stop."
3. PASS: @drag 49 passed; engineer's verify 501 e2e (reviewer confirmed the 5 new tests fail without the fix).
- Console: no errors or warnings in any run. Dark and 360 dialogs render correctly (busy-delete-light.png, delete-dialog-dark-360.png).
- Note: for a moment between the dialog closing and the page swap focus is BODY; it settles on #cc-main within two frames (read again 1.5 s later). Not a failure.

Reviewer notes, my judgement
- CR-BUG-069-01 confirmed by script: a POST that never answers leaves the dialog open after 8 s and Escape (needs a reload). Needs a hung connection, no data loss: minor, logged BUG-071.
- CR-BUG-069-02 confirmed: header Close looks enabled and gives no reason while busy (Cancel does). Minor, logged BUG-072.

Failures: none. Bugs logged: BUG-071, BUG-072. Verdict: pass.
