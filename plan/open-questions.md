# Open questions for Juan (tech lead)

TQ-001 to TQ-005 are answered. Open: TQ-006 (non-blocking). TQ-007 and TQ-008 answered 2026-11-18. Numbered TQ-###, never reused. A question marked **[blocking]** stops work until Juan answers it. A **[non-blocking]** question is planned with the recommendation and marked "assumed, pending TQ-###" where it applies.

## Blocking

### TQ-001 · Which branch does the v1 build go on? [blocking]
- Affects: every ticket's commit (plan/README.md step 9), T01.01 (blocked on this), ADR-002.
- Why it matters:
  - The plan rebuilds the app and deletes the prototype UI in T04.01. If that happens on `poc`, Juan's working POC is gone until E05 to E07 land.
  - `product/`, `design/`, `handoff/`, `.claude/` and now `plan/` are untracked. They should be committed before the first ticket's commit, so tickets can link to them.
- Options:
  A. Commit the planning folders on `poc`, then create a new branch `v1` from `poc` for all ticket work. The POC stays usable on `poc`. v1 keeps its data in `data/cc-store.json` and imports the POC's `data/store.json` without changing it (ADR-002), so both can run (not at the same time, they share port 5280).
  B. Build on `poc` directly. Simpler history, but the POC breaks from T04.01 until the pages are rebuilt.
  C. Build on `main` (it holds the UI prototype tag `prototype-v1`). It loses the POC's server work, which v1 reuses.
- Recommendation: A. It keeps a working tool while v1 is built, and costs one `git switch -c v1`.
- Status: answered 2026-10-19: **A** (see decisions.md). T01.01 is unblocked.

### TQ-007 · Fix the bounce after a drawer reply (BUG-078, T13.10) before the v1 release? [blocking]
- Affects: T13.10, T13.05 (depends_on), STATUS.md Next up
- Why it matters: every drawer reply to a background run sends the card back to Waiting for you for a few seconds and, by the code, raises a second "Claude needs an answer" toast (and a Windows notification when they are on) for the question Juan just answered. v1 is the daily tool until v2 ships, and T13.05 is the release.
- Options:
  A. T13.10 before T13.05 (order T13.09 → T13.10 → T13.05). Agent ticket, S, server-only with unit tests and one e2e; about one more pipeline pass before release.
  B. Release first, T13.10 right after T13.05 as a v1 patch. Release sooner; the spurious alert stays in daily use meanwhile.
  C. Won't fix in v1; v2 (sessions in the app) replaces this path. No work; the bounce and alert stay in v1.
- Recommendation: A, because the fix is small and contained (one session field and one guard) and a false "Claude needs an answer" alert on every reply undermines trust in the alerts Juan relies on daily.
- Status: answered 2026-11-18 by Juan: **A** (T13.10 before T13.05; order T13.09 → T13.10 → T13.05). T13.05 now depends on T13.10.

## Non-blocking

### TQ-002 · Which model do the command bar and the calendar use? [non-blocking]
- Affects: ADR-006, T09.03 (spike), T09.04, T11.01; Juan's token cost.
- Why it matters:
  - Settings only sets the Assistant's model (default Opus).
  - The command bar parses one sentence. It needs speed under the 20 s limit, and it runs with the lean setup (about 2K tokens).
  - The calendar call can't use the lean setup, because the Google Calendar connector comes from the claude.ai account. It loads Juan's connectors, about 50K tokens per call by the 2026-10-16 measurement. At every 10 minutes for 10 hours that is 60 calls a day: roughly $25 a day on Opus without caching, about $3 on Haiku. Caching may cut this a lot, which the spike measures.
- Options:
  A. Command bar on Sonnet; calendar on Haiku. Both fixed in config, not in Settings. The calendar extraction is simple; Haiku once misfiled a note, but here it only copies events.
  B. Both use the Assistant's model from Settings. One knob, but Opus makes the calendar the largest cost in the app.
  C. Both on Haiku. Cheapest, but the command bar may misread more often.
- Recommendation: A. Spike T09.03 would measure real cost and accuracy with Juan before T09.04 is built.
- Status: answered 2026-10-19: **B**, not the recommendation. One knob: the command bar and the calendar use the model chosen in Settings. The T09.03 spike keeps measuring the cost per model, and Settings shows the 7-day spend (T12.06, TR-004).

### TQ-003 · Keep publishing the prototype artifact? [non-blocking]
- Affects: T13.05 (release cleanup), `vite.config.ts` (`--mode single`, `__CLAUDE_PROJECTS__`), the `vite-plugin-singlefile` dependency.
- Why it matters:
  - The memory describes a pipeline that rebuilds the shared prototype artifact (https://claude.ai/artifact/PNwffYB9PUUHeYAQPSjS6n) from the app.
  - Since 2026-10-17 the design lives on the Claude Design canvas instead.
  - v1 has a real server, so a single-file build would only show empty pages.
- Options:
  A. Remove the single-file build and the snapshot injection in T13.05. The old prototype artifact stays as it is.
  B. Keep it, and add a demo data mode so the artifact still works. That takes extra work and goes against "no sample data" (R-DATA-8).
- Recommendation: A. The canvas replaced the prototype as the place to iterate on the UI.
- Status: answered 2026-10-19: **A** (T13.05 removes the single-file build).

### TQ-004 · Can Juan keep talking to Claude in a general task's conversation after the task moves into a project? [non-blocking]
- Affects: T08.02, T08.03, product/flows/general-task-conversation.md AC 4
- Why it matters: the product says the conversation "stays with" the task, but not whether it stays usable. A project task otherwise talks to Claude through a session in the project folder (E07), so the drawer could show two ways to talk to Claude.
- Options:
  A. Keep it usable: the drawer shows the conversation with its composer; Start in Claude (E07) is offered as for any project task. Trade-off: two Claude threads on one card.
  B. Read-only after the move: the conversation shows, the composer is replaced by Continue in terminal. Trade-off: one more state to design.
  C. Ask the product owner and ux-designer to specify it.
- Recommendation: A, because it is what "stays with it" most plainly means and needs no new design; starting a new conversation on a project task is refused either way (T08.03).
- Status: answered 2026-10-26 by Juan: **A** (the conversation stays usable after the move; composer stays; Start in Claude is offered as for any project task). Landed in T08.02 (Scope, AC 5) and T08.03

### TQ-005 · How should a disabled button tell keyboard and screen-reader users why it is disabled? [non-blocking]
- Affects: BUG-059, T13.06, T13.07, T13.02 AC 7, TR-024; every saving control (28 files name `CANNOT_SAVE_REASON` today).
- Why it matters:
  - Today the reason ("Can't save: Command Center's server isn't reachable.", "Save or discard your changes on this page first.") is only a mouse tooltip. A native disabled button is skipped by Tab and announces no reason.
  - WCAG does not strictly require disabled controls to be focusable, but the handoff asks for the reason, and without it a keyboard user just finds the button missing.
- Options:
  A. Focusable "disabled with a reason": `aria-disabled`, stays in the Tab order, ignores presses, reason as its description and tooltip. Two tickets (T13.06 components plus Archive/Delete, T13.07 everywhere else). No layout change.
  B. Visible helper text near each disabled control. Clear for everyone, but a design change on every page and more layout to test at 360 px.
  C. Won't fix for v1: keep `disabled` + `title`. No work; keyboard and screen-reader users get no reason.
- Recommendation: A. It fixes the gap once in the design system, keeps every page's look, and the unreachable case is rare enough that a description is the right weight.
- Status: answered 2026-11-02 by Juan: A (a disabled button stays reachable by Tab and reads its reason; no look change), as planned.

### TQ-006 · Where does a task go when its background run ends with an error on its own? [non-blocking]
- Affects: T07.07 (Scope, AC 7), T07.09 (a run found dead at server start), TR-030, product/flows/start-task-with-claude.md
- Why it matters: today a background run that exits with an error (Claude CLI logged out, session id rejected, a crash) leaves the task In progress forever with no message, and Home counts it as working. T07.07 adds the reason line "Couldn't start Claude: ‹reason›"; the card also has to go somewhere.
- Options:
  A. Split by progress: no transcript activity yet → back to Pending with Start in Claude (same as a start failure in the flow); some activity → Waiting for you with "Claude stopped with an error: ‹reason›. Respond to continue." Respond resumes the session. Trade-off: two outcomes to test; the second line is new copy (TR-030).
  B. Always Waiting for you with the reason; Respond resumes. Simple, but a run that never started shows as a question to answer.
  C. Always back to Pending with the reason; Start in Claude starts a fresh session. Simple, but work already done in that session is no longer one click away (still in History and Claude).
  D. Leave the card where it is and show only the line; Juan moves it. Least code, but Home keeps counting it as working.
- Recommendation: A. It matches the flow for a start that never got going and keeps a half-done session resumable; Home's counts stay true.
- Status: open; T07.07 is planned with A (assumed, pending TQ-006).

### TQ-008 · Claude desktop no longer writes session records (BUG-077): fix the Machine page in v1, or leave it for v2? [non-blocking]
- Affects: BUG-077, REQUIREMENTS.md R-OS-2 / R-CL-11 / R-CL-12 / R-CL-30, Settings → Machine
- Why it matters: Settings → Machine says the desktop app is "not installed" while it works. Linking still works (hooks, plus the transcript scan) and Respond's `claude://resume` fallback opened the same conversation in T13.04; only the Machine line and the unused record code are wrong. v2 removes the desktop hand-off.
- Options:
  A. Leave the code for v2; REQUIREMENTS.md notes the observed behaviour (done). No work; the Machine line stays misleading in v1.
  B. One small agent ticket: detect the desktop app by its data folder or its registered `claude:` handler, and say "installed, no session records (links through hooks)" on Machine. About half a day plus the pipeline; a small change to Settings copy (product owner, not reachable, so a TR "not sent").
- Recommendation: A, because nothing Juan does daily breaks, he now knows the line is wrong, and code for the desktop app's changing files would be thrown away in v2.
- Status: answered 2026-11-18 by Juan: **A** (BUG-077 and the Machine wording left for v2; REQUIREMENTS notes only).
