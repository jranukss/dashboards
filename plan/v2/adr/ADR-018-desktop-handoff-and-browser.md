# ADR-018 · Claude desktop hand-off, external terminals and the browser version in v2
Status: accepted 2026-11-18: Juan answered TQ-009 = A, TQ-010 = A, TQ-014 = A (and TQ-013 = A: v1 background runs become unopened in-app sessions) · Expertise: AI engineering, product cost

## Context
- v1's core path opens Claude desktop with `claude://` deep links and links its session records. BUG-077: the desktop app no longer writes those records; linking now relies on hooks and a transcript scan.
- With Claude Code running in the app, the deep links, the desktop-record reader, the linker, the `wt.exe`/`cmd` opener and the window-focus code have no core job.
- v1 also runs as a web page (`npm start`).

## Decision (as Juan answered)
- **TQ-009 A:** retire the desktop hand-off. New sessions always run in the app. Tasks already linked to a desktop session keep their history (from the transcript) and show "Continue here", which resumes the session in the app by its `cliSessionId`. R-CL-3a, R-CL-4, R-CL-5, R-CL-11, R-CL-43, R-OS-2 and R-OS-24 are marked Removed.
- **TQ-014 A:** retire the external terminal; the in-app terminal replaces it (R-OS-30 to R-OS-34 and R-OS-41 Removed).
- **TQ-010 A:** the browser build stays only as the development and test harness (`npm run dev`), not for daily use.

## Options considered
See TQ-009, TQ-010 and TQ-014 in `../open-questions.md`.

## Consequences
- E18 deletes code and tests, so the app gets smaller. Settings → Machine loses the desktop row, which also closes BUG-077.
