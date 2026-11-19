# v2 open questions for Juan (TQ-###)

Numbering continues from v1's `plan/open-questions.md` (TQ-001 to TQ-008); numbers are never reused. Non-blocking questions are planned with the recommendation and marked "assumed, pending TQ-###" in the tickets.

### TQ-009 · What happens to the Claude desktop hand-off in v2? [blocking: T16.04, T18.03]
- Affects: ADR-018, E16 (T16.04), E18 (T18.03), REQUIREMENTS R-CL-3a, R-CL-4, R-CL-5, R-CL-11, R-CL-31, R-CL-43, R-OS-2, R-OS-24; BUG-077
- Why it matters: v1 starts tasks in Claude desktop through `claude://` links and links the desktop's session records, which the desktop app no longer writes (BUG-077). With Claude running inside the app, keeping this path means maintaining fragile, undocumented links for a second way to do the same thing.
- Options:
  A. Remove it. New sessions always run in the app. Tasks already linked to a desktop session keep their history and continue in the app (resume by the same session id). Less code; Settings → Machine stops saying "not installed".
  B. Keep one secondary action, "Open in Claude desktop" (`claude://resume`), on sessions, with no desktop starts and no record linking. Small upkeep; the link is undocumented and may break.
  C. Keep everything as a second run mode. The most code and tests, and linking depends on hooks alone now.
- Recommendation: A, because the in-app chat and terminal cover what the desktop did, and the desktop path is the least reliable part of v1.
- Status: open

### TQ-011 · Where does v2 keep its data, and how does v1's data get there? [blocking: T14.04]
- Affects: T14.04, T19.01, architecture §3, R-DATA-1
- Why it matters: v1 keeps data in the repo (`command-center/data/`). An installed app cannot write inside its install folder, and Juan's real data must come across intact.
- Options:
  A. The app's own user-data folder (Windows `%APPDATA%\Command Center\data`, Mac `~/Library/Application Support/Command Center/data`), with a one-time copy of v1's store, conversations and notebooks on first start. v1 stays untouched and still runnable.
  B. Keep using the repo's `command-center/data/` from the installed app (a path setting). No copy, but the app depends on the repo checkout, and v1 and v2 would share one live file.
  C. Ask on first start (copy, point at a folder, or start empty). Most flexible, one more screen to design.
- Recommendation: A, because it is how desktop apps behave, it protects v1's data, and the `CC_DATA` override still exists.
- Status: open

### TQ-012 · What happens to running Claude sessions when Juan quits the app? [blocking: T14.05, T15.02]
- Affects: ADR-015, T14.05, T15.02, T17.01, architecture §5.3
- Why it matters: Orca keeps terminals alive in a background daemon; that is a second process and a lot of code. Without it, quitting ends Claude's work.
- Options:
  A. Stop them on quit (tree kill, no orphans). The task shows "Stopped because Command Center closed"; the session resumes next time with its history. Lean.
  B. Keep them running in a background helper that survives quitting (Orca's daemon). Work continues; much more code, and a hidden process.
  C. Like A, but if a turn is running, ask first: "Claude is working in 2 sessions. Quit anyway?" Small extra (copy and a dialog).
- Recommendation: C, because it is A's simplicity plus protection against quitting by accident; A if Juan wants no dialog.
- Status: open

### TQ-013 · Does "In the background" stay a separate one-shot run, or become an in-app session Juan is not looking at? [blocking: T16.04, T18.01]
- Affects: T16.04, T18.01, REQUIREMENTS R-CL-3, R-CL-23, R-CL-30, R-CL-34, R-CL-40
- Why it matters: v1's background run is `claude -p` with a `[NEEDS INPUT]` marker; it cannot ask for permission, so it runs in Accept edits or Auto and guesses questions. An in-app session can show real permission and question cards.
- Options:
  A. Fold it in: "Don't open" starts a normal in-app session without opening its chat; permission and question cards bring it to Waiting for you. v1 runs still alive are followed until they end.
  B. Keep both: in-app sessions plus v1's `claude -p` background mode. Two paths to test and explain.
- Recommendation: A, because one path is simpler and the cards replace the question guessing.
- Status: open

### TQ-010 · Does the browser version stay? [non-blocking]
- Affects: ADR-018, T19.04, REQUIREMENTS R-RUN-1
- Why it matters: v2 is a desktop app. The browser build is still the fastest way to run the test suite.
- Options:
  A. Keep the browser build only as the development and test harness (`npm run dev`); daily use is the app. Remove `npm start`.
  B. Keep `npm start` as a supported way to use Command Center in a browser (no terminal view).
- Recommendation: A, because two supported shells double the checks for little value.
- Status: open (assumed A)

### TQ-014 · Does "open in an external terminal" (Windows Terminal, cmd) stay? [non-blocking]
- Affects: ADR-018, T18.04, REQUIREMENTS R-OS-30 to R-OS-34, R-OS-41
- Why it matters: the in-app terminal replaces it; keeping it means keeping the window-focus code and a Mac equivalent.
- Options:
  A. Remove it; "Continue in terminal" opens the in-app terminal.
  B. Keep it as a secondary "Open in Windows Terminal" action (Windows only).
- Recommendation: A, because the in-app terminal is the same CLI with status following.
- Status: open (assumed A)

### TQ-015 · Which Mac is the `.dmg` for? [non-blocking]
- Affects: ADR-017, T19.02
- Why it matters: Apple Silicon and Intel need different builds; a universal build is twice the size and slower to make.
- Options:
  A. Apple Silicon only (arm64).
  B. Intel only (x64).
  C. Universal.
- Recommendation: A if the Mac has an M-series chip (any Mac from late 2020 on), because it is the smallest and fastest build.
- Status: open (assumed A)

### TQ-016 · Which permission modes can a session use? [non-blocking]
- Affects: T15.05, T16.06, R-CL-40
- Why it matters: Claude Code also has a mode that skips every permission check. Offering it in a one-click pill is risky.
- Options:
  A. Ask, Accept edits, Auto and Plan; no "skip all permissions".
  B. A, plus "skip all permissions" behind a confirm.
- Recommendation: A, because Auto already covers unattended work with Claude's own safety checks.
- Status: open (assumed A)

### TQ-017 · Should the app always make Claude use Juan's login, even if an API key is set in his environment? [non-blocking]
- Affects: ADR-014, T15.02
- Why it matters: if `ANTHROPIC_API_KEY` is set on the machine, the CLI may bill that key instead of the subscription. Orca removes these variables for the same reason.
- Options:
  A. Remove API-key variables from Claude's environment in the app, so it always uses the login.
  B. Pass the environment through unchanged.
- Recommendation: A, because Juan's decision is "uses their own login", and it avoids surprise API charges.
- Status: open (assumed A)

### TQ-018 · Which branch does v2 go on? [non-blocking]
- Affects: `plan/v2/README.md`, every v2 ticket's worktree command
- Why it matters: v1 work lives on `v1` (TQ-001). v2 needs a line that starts from the finished v1.
- Options:
  A. After T13.05, create `v2` from `v1`; the main checkout switches to `v2`; plan and status live there; tickets branch from `v2`. `v1` stays as the v1 release.
  B. Keep working on `v1`.
- Recommendation: A, because it keeps a clean v1 to go back to while v2 is half done.
- Status: open (assumed A)
