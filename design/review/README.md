# UX review checklist (2026-10-19)

- [x] Read the sources: product/ (README, decisions, 10 screens, 12 flows, 39 component files), SPEC.md, REQUIREMENTS.md, the DS (all project files), the canvas (all redesign and parts artboards), prototype code where behaviour mattered (keyboard sensor, composer keys).
- [x] Inventory: screens, dialogs, flows and components mapped to artboards and components (handoff/traceability.md).
- [x] Review every screen: Home, Board, Context, Archived, General, Weekly, Due, Task drawer, Dialogs and toasts, Settings.
- [x] Review every flow: start with Claude, answer Claude, archive and unarchive, add project, file a weekly note, copy the week, add task, move task, general conversation, delete project, command bar, hooks.
- [x] Review all 38 components, plus the new ClaudeWorkingPanel: states, accessibility, tokens, copy.
- [x] Contrast check of every token pair used, in both themes (failures fixed: F-060 to F-064).
- [x] Log findings. Writing `findings.md` was refused twice by the subagent harness ("Subagents should return findings as text, not write report files. Include this content in your final response instead."), so the full table is in the reply to the main thread; status counts are below.
- [x] Fix the DS: DS 1792460871-f248. Bundle checked under Node with React 18: 32 of 32 prop scenarios and 44 of 44 previews render.
- [x] Fix the canvas: canvas 1792466428-2036. Every artboard parses with balanced tags and its renderVals runs.
- [x] CR-001 to CR-015 sent and answered (po-requests.md).
- [x] Questions: DQ-001 to DQ-005 (open-questions.md).
- [x] Handoff in `handoff/`.
- [x] Juan's answers to Q-046 to Q-049 and DQ-005 are applied: DS 1792460871-f248, canvas 1792460890-ff28 (decisions.md). Q-050 and Q-051 confirmed A by Juan on 2026-10-19.
- [x] Archived Context tab and the R-OS-24 prompt-cut note are drawn.

Finding counts: 89 findings (F-088: R-OS-24 note, fixed; F-089: Windows notifications row, drawn, CR-016 accepted).
- By severity: 0 sev 4, 23 sev 3, 45 sev 2, 20 sev 1, 1 sev 0.
- By status: 85 fixed (F-030, F-051 to F-053 and F-083 closed by Juan's answers); 4 won't fix with reasons (F-078 to F-081).
