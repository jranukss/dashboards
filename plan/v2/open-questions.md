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
- Status: answered 2026-11-18 by Juan: **A** (remove the desktop hand-off; linked tasks keep history and continue in the app). Applied: ADR-018 accepted, T18.03 unblocked, T16.04.

### TQ-011 · Where does v2 keep its data, and how does v1's data get there? [blocking: T14.04]
- Affects: T14.04, T19.01, architecture §3, R-DATA-1
- Why it matters: v1 keeps data in the repo (`command-center/data/`). An installed app cannot write inside its install folder, and Juan's real data must come across intact.
- Options:
  A. The app's own user-data folder (Windows `%APPDATA%\Command Center\data`, Mac `~/Library/Application Support/Command Center/data`), with a one-time copy of v1's store, conversations and notebooks on first start. v1 stays untouched and still runnable.
  B. Keep using the repo's `command-center/data/` from the installed app (a path setting). No copy, but the app depends on the repo checkout, and v1 and v2 would share one live file.
  C. Ask on first start (copy, point at a folder, or start empty). Most flexible, one more screen to design.
- Recommendation: A, because it is how desktop apps behave, it protects v1's data, and the `CC_DATA` override still exists.
- Status: answered 2026-11-18 by Juan: **A** (app user-data folder, one-time copy of v1 data, v1 untouched). Applied: T14.04 unblocked.

### TQ-012 · What happens to running Claude sessions when Juan quits the app? [blocking: T14.05, T15.02]
- Affects: ADR-015, T14.05, T15.02, T17.01, architecture §5.3
- Why it matters: Orca keeps terminals alive in a background daemon; that is a second process and a lot of code. Without it, quitting ends Claude's work.
- Options:
  A. Stop them on quit (tree kill, no orphans). The task shows "Stopped because Command Center closed"; the session resumes next time with its history. Lean.
  B. Keep them running in a background helper that survives quitting (Orca's daemon). Work continues; much more code, and a hidden process.
  C. Like A, but if a turn is running, ask first: "Claude is working in 2 sessions. Quit anyway?" Small extra (copy and a dialog).
- Recommendation: C, because it is A's simplicity plus protection against quitting by accident; A if Juan wants no dialog.
- Status: answered 2026-11-18 by Juan: **B** (keep sessions running after quit in a background helper, like Orca's daemon; not the recommendation). Applied: re-planned as ADR-020 and epic E20 (T20.01 to T20.04); ADR-013 and ADR-015 amended; T14.01, T14.02, T14.03, T14.05, T14.06, T14.07, T14.08, T15.02, T17.01, T17.02, T19.01, T19.02, T19.03 updated. New question TQ-019.

### TQ-013 · Does "In the background" stay a separate one-shot run, or become an in-app session Juan is not looking at? [blocking: T16.04, T18.01]
- Affects: T16.04, T18.01, REQUIREMENTS R-CL-3, R-CL-23, R-CL-30, R-CL-34, R-CL-40
- Why it matters: v1's background run is `claude -p` with a `[NEEDS INPUT]` marker; it cannot ask for permission, so it runs in Accept edits or Auto and guesses questions. An in-app session can show real permission and question cards.
- Options:
  A. Fold it in: "Don't open" starts a normal in-app session without opening its chat; permission and question cards bring it to Waiting for you. v1 runs still alive are followed until they end.
  B. Keep both: in-app sessions plus v1's `claude -p` background mode. Two paths to test and explain.
- Recommendation: A, because one path is simpler and the cards replace the question guessing.
- Status: answered 2026-11-18 by Juan: **A** (background becomes an unopened in-app session). Applied: T18.01 unblocked, T16.04.

### TQ-010 · Does the browser version stay? [non-blocking]
- Affects: ADR-018, T19.04, REQUIREMENTS R-RUN-1
- Why it matters: v2 is a desktop app. The browser build is still the fastest way to run the test suite.
- Options:
  A. Keep the browser build only as the development and test harness (`npm run dev`); daily use is the app. Remove `npm start`.
  B. Keep `npm start` as a supported way to use Command Center in a browser (no terminal view).
- Recommendation: A, because two supported shells double the checks for little value.
- Status: answered 2026-11-18 by Juan: **A** (browser only as the test harness). Applied: ADR-018, T19.04.

### TQ-014 · Does "open in an external terminal" (Windows Terminal, cmd) stay? [non-blocking]
- Affects: ADR-018, T18.04, REQUIREMENTS R-OS-30 to R-OS-34, R-OS-41
- Why it matters: the in-app terminal replaces it; keeping it means keeping the window-focus code and a Mac equivalent.
- Options:
  A. Remove it; "Continue in terminal" opens the in-app terminal.
  B. Keep it as a secondary "Open in Windows Terminal" action (Windows only).
- Recommendation: A, because the in-app terminal is the same CLI with status following.
- Status: answered 2026-11-18 by Juan: **A** (remove the external terminal). Applied: ADR-018, T18.04 unblocked.

### TQ-015 · Which Mac is the `.dmg` for? [non-blocking]
- Affects: ADR-017, T19.02
- Why it matters: Apple Silicon and Intel need different builds; a universal build is twice the size and slower to make.
- Options:
  A. Apple Silicon only (arm64).
  B. Intel only (x64).
  C. Universal.
- Recommendation: A if the Mac has an M-series chip (any Mac from late 2020 on), because it is the smallest and fastest build.
- Status: answered 2026-11-18 by Juan: **A** (Apple Silicon, arm64 `.dmg`). Applied: ADR-017, T19.02.

### TQ-016 · Which permission modes can a session use? [non-blocking]
- Affects: T15.05, T16.06, R-CL-40
- Why it matters: Claude Code also has a mode that skips every permission check. Offering it in a one-click pill is risky.
- Options:
  A. Ask, Accept edits, Auto and Plan; no "skip all permissions".
  B. A, plus "skip all permissions" behind a confirm.
- Recommendation: A, because Auto already covers unattended work with Claude's own safety checks.
- Status: answered 2026-11-18 by Juan: **A** (Ask, Accept edits, Auto, Plan; no bypass). Applied: T15.05, T16.06.

### TQ-017 · Should the app always make Claude use Juan's login, even if an API key is set in his environment? [non-blocking]
- Affects: ADR-014, T15.02
- Why it matters: if `ANTHROPIC_API_KEY` is set on the machine, the CLI may bill that key instead of the subscription. Orca removes these variables for the same reason.
- Options:
  A. Remove API-key variables from Claude's environment in the app, so it always uses the login.
  B. Pass the environment through unchanged.
- Recommendation: A, because Juan's decision is "uses their own login", and it avoids surprise API charges.
- Status: decided 2026-11-18: **A**, applied by the main thread with the recommendation (not asked; non-blocking). Juan can override. Applied: ADR-014, T15.02.

### TQ-018 · Which branch does v2 go on? [non-blocking]
- Affects: `plan/v2/README.md`, every v2 ticket's worktree command
- Why it matters: v1 work lives on `v1` (TQ-001). v2 needs a line that starts from the finished v1.
- Options:
  A. After T13.05, create `v2` from `v1`; the main checkout switches to `v2`; plan and status live there; tickets branch from `v2`. `v1` stays as the v1 release.
  B. Keep working on `v1`.
- Recommendation: A, because it keeps a clean v1 to go back to while v2 is half done.
- Status: decided 2026-11-18: **A**, applied by the main thread with the recommendation (not asked; non-blocking). Juan can override. Applied: README.md.

### TQ-019 · Should anything tell Juan that Claude needs him while the app is closed? [non-blocking]
- Affects: ADR-020, E20 (T20.04), R-CL-25
- Why it matters: with TQ-012 = B, sessions keep running after the app quits. A session can stop on a permission or question card and wait for hours, and today nothing shows it until Juan opens the app. The helper runs without Electron, so it cannot use the app's notifications.
- Options:
  A. Nothing while closed. On opening the app, the board, Home's Waiting list and the session show what happened. No extra code.
  B. The helper shows an OS notification itself when a session starts waiting or finishes (Windows toast through PowerShell with the app's id; macOS `osascript`). Clicking it opens the app on the task. About one small ticket; adds a PowerShell or osascript call per event.
  C. A tray or menu-bar icon with a count and "Open" / "Stop all". Needs Electron running all the time (a hidden app process besides the helper); the most code.
- Recommendation: A for v2, because it is the leanest and the cards wait safely; B as a follow-up ticket if Juan misses the alerts in daily use.
- Status: answered 2026-11-19 by Juan: **C, a tray icon like Orca's** (not the recommendation), with an attention image when Claude needs him and the menu Open, Quit, Quit and stop Claude. Applied: ADR-021 (Electron main stays resident in the tray when the window closes; attention over the control pipe; OS notifications from main while no window exists; no launch at login), ADR-020 and architecture §2, §2.1 amended; new T20.08, T20.09, T20.10; T20.02, T20.04, T20.06, T19.01, T19.02 updated. New question TQ-022.

### TQ-020 · Does the designer's Menu focus change ship in v1 too, or only in v2? [non-blocking]
- Affects: T16.10, the v1 Move menu, v1 release (T13.05)
- Why it matters: the ux-designer changed Menu for the composer pills (radio items, opening on the checked item). Every Menu uses it, including v1's Move menu on the card grip, which sits next to drag. v1 is about to be released.
- Options:
  A. v2 only: T16.10 lands on the `v2` line; v1 ships with today's Menu. No risk to the v1 release; the Move menu changes only when Juan moves to v2.
  B. Back-port to v1 now as a v1 ticket. One Menu behaviour everywhere sooner; re-opens drag and Move menu checks just before the v1 release.
- Recommendation: A, because v1's Menu already focuses the first item, opens with Enter, Space and Arrow Down and closes on Tab, so v1 users lose nothing, and the release stays untouched.
- Status: answered 2026-11-19 by Juan: **A** (v2 only). T16.10 unchanged.

### TQ-021 · Is the chat view an acceptable screen-reader alternative to the terminal view? [non-blocking]
- Affects: T17.02, R-Q-5 (WCAG 2.2 AA)
- Why it matters: xterm.js has a screen-reader mode, but it slows rendering and reads Claude Code's redrawn screen poorly. The designer turned it off and named the chat view of the same session as the accessible equivalent (handoff/v2 risk 2).
- Options:
  A. Off; the chat view is the alternative; the terminal's name and bar say how to leave it (Ctrl+Shift+M at the time; now Ctrl+] / Ctrl+[, DQ-012).
  B. A toggle in Settings to turn screen-reader mode on for the terminal. A small extra and a slower terminal when on.
- Recommendation: A, because Command Center has one sighted user today and every terminal session can be switched to chat.
- Status: answered 2026-11-19 by Juan: **A**. T17.02 unchanged apart from the new keys.

### TQ-022 · On Windows, does closing the window keep the app in the tray, or quit it? [non-blocking]
- Affects: ADR-021, T20.08, T20.09, T20.10
- Why it matters: Orca's Windows default is that closing the window quits the app (the tray stays only with the "minimize to tray on close" setting on); on macOS closing never quits. The attention icon and the notifications only work while the app process runs, so if closing quits, Juan sees them only while the window is open, which defeats TQ-019 = C.
- Options:
  A. Closing the window keeps the app in the tray on both platforms; Quit (tray or app menu) and Quit and stop Claude are the ways out. The tray works whenever Juan has not quit. Costs one resident app process (no renderer) while the window is closed.
  B. Orca's default: closing quits on Windows (helper keeps the sessions; no tray, no notifications until reopened); macOS keeps the app. No extra resident process, but no attention while the window is closed on Windows.
  C. A plus a setting "Closing the window: keep in the tray / quit". Most flexible; one more Settings row, copy and test.
- Recommendation: A, because the point of Juan's choice is to be told while the window is closed, and Orca users get the same by turning its setting on.
- Status: answered 2026-11-19 by Juan: **B, Orca's default** (not the recommendation). On Windows closing the window quits the app; sessions keep running in the helper and nothing alerts Juan until he reopens. On macOS closing the window leaves the app running in the menu bar and the Dock (platform norm, as Orca). The tray and attention icon exist only while the app process runs. Applied: ADR-021 rewritten; T20.08, T20.10 re-planned (T20.10 is macOS only); T20.02, T20.04, T20.06, T20.09, T19.01, T19.02, architecture §2, §2.1, §3, §9 updated; TR-037 item 2 updated.

### TQ-023 · The Claude sessions tab's screen-reader name: keep the shared Tabs wording, or add the comma? [non-blocking] (resolved: A)
- Affects: T16.05 AC 6, `product/v2/copy.md` C-SES-13, the shared `Tabs` molecule (`handoff` components), BUG-105
- Why it matters: the copy line says "Claude sessions, 1 waiting for you"; the shared `Tabs` component reads every tab's count without a comma ("Board 10 open tasks", now "Claude sessions 1 waiting for you"). Screen readers read both clearly; the comma only adds a short pause. Code review and QA both flagged it as minor.
- Options:
  A. Keep the shared Tabs wording: the product owner changes C-SES-13's accessible name to drop the comma and AC 6 follows. No code change; every tab reads the same way.
  B. Give `Tabs` a separator for every tab ("Board, 10 open tasks", "Claude sessions, 1 waiting for you"): one small change in a shared component (design system port, its tests and the e2e names on every project page).
  C. Comma only on the Claude sessions tab: matches the copy line, but two tabs side by side read differently.
- Recommendation: A, because the shared component is the design system's contract and the difference is not audible as a problem (WCAG 2.5.3 holds: the visible label "Claude sessions" starts the name in every option).
- Status: **resolved 2026-11-24, Juan: A.** No code change (T16.05, merged ddf3f15, already reads "Claude sessions 2 waiting for you"). T16.05 AC 6 updated; TR-043 asks the product owner to drop the comma from C-SES-13 and the flow's AC 10 (not sent: agent unreachable). BUG-105 resolved.

### TQ-024 · TR-041 (paused rows design) has waited since 2026-11-20: get the designer's answer, or build from the product spec? [blocking for T16.15, T16.16, T16.17] (resolved: A)
- Affects: T16.15 (blocked), T16.16, T16.17, and through T16.17 the Windows installer T19.01; `plan/v2/requests.md` TR-041.
- Why it matters: the Composer's paused rows (Paused tag, Send, Edit, Remove per row, Resume and Remove all, edit in place, Edit on queued rows) are Juan's own Q-067 D to Q-073 B decisions, with product copy written (C-CHAT-2, C-CHAT-24 to C-CHAT-34). The design for them is missing: the ux-designer has not been reachable from a tech-lead run since 2026-11-20, and TR-041 is still unsent. Every other E16 ticket is done or planned, so this is now the one design gap on the release path.
- Options:
  A. The main thread starts the ux-designer on TR-041 (with its 2026-11-21 update) and T16.15 waits for `handoff/v2` and the design system's Composer to be updated. Design stays the designer's; the wait is whatever the designer needs.
  B. Build T16.15 now from the product spec and the existing Queued row (same tokens, 44 px targets, warning tag), as TR-041's ask describes, marked "assumed pending TR-041"; the designer reviews it afterwards and any change is a follow-up ticket. No wait; risk of rework if the designer draws it differently.
  C. Keep paused rows out of the first v2 install: T19.01 stops depending on T16.15 to T16.17, and Paused messages ship after. Fastest release; Juan's paused-message decisions wait.
- Recommendation: A, if the designer can be run this week, because the rows have many states (edit in place, disabled reasons, Paused and Queued switching in place) where a guess is likely to be redone. B if not: the product spec is detailed enough to build from.
- Status: **resolved 2026-11-25, Juan: A** (run the designer). Result (ux-designer run, 855a25a): no new design was needed. TR-041 and TR-038 had already been designed on 2026-11-21 (5963884: Composer README, `index.d.ts`, bundle, canvas sheet, `handoff/v2/components.md`); the tech-lead runs had not seen it because the designer's answer was never relayed. T16.15 unblocked (todo, built from `index.d.ts`), T16.16 and T16.17 follow it.

### TQ-025 · Schedule T20.18 (the app takes up to 20 s or more to exit on a heavily loaded machine)? [non-blocking]
- Affects: T20.18 (E20, S, low priority, todo but not scheduled); T14.03 AC 3 (bound amended by the CR19.05-02 ruling, 2026-12-07); nothing in E19.
- Why it matters: T19.06's evidence shows Electron's exit after the window closes takes 5.7 to 18.3 s under load and hits the test's 20 s cap (`quit-forced`) in 8 of 20 heavy-load runs; on a quiet machine no run was slow. Nothing in our quit code waits (senior engineer); the likely cause is Electron's own shutdown on a starved machine. Juan sees no window during this time, and the helper and its Claude sessions keep running either way. The cost today is slower, noisier test runs under load, not a product fault anyone has seen.
- Options:
  A. Schedule it after the agent tickets and before or alongside T19.01: an S ticket that logs each quit stage to `app.log` and removes any delay that is ours; if the delay is Electron's own, it stops at the numbers. Small cost; a slow quit becomes visible in Juan's own logs.
  B. Leave it unscheduled until a slow quit is seen in daily use (the ticket stays as written, low priority). No cost now; the e2e-app suite keeps its `stop-slow` and `quit-forced` reports under load.
  C. Close it as won't fix: accept Electron's shutdown latency under heavy load as a known limit (Juan's T19.06 load bar already does). No cost; the ticket is marked won't do.
- Recommendation: B, because the evidence points at Electron's shutdown under artificial load, nobody waits on the closed window, and T19.01 matters more; A if Juan wants the stage log lines in the installed app for later diagnosis.
- Status: answered B by Juan 2026-12-07 (T20.18 stays unscheduled)

## E21 · Claude accounts per project (2026-12-13)
Juan asked whether the app can sign in several Claude accounts like Orca, then set the rule "a Claude account per project, falling back to a global default". The plan is `epics/E21-claude-accounts/` and ADR-022 (accepted 2026-12-13). TQ-026 to TQ-038 all answered the same day.

### TQ-026 · Build E21 (Claude accounts per project), and when? [blocking for E21]
- Affects: all of E21 (10 tickets, ADR-022, R-ACC-1 to R-ACC-9, TR-048, TR-049); ADR-019 ("Not taken: accounts").
- Why it matters: it is about 8 agent tickets (mostly M) plus 2 with Juan, touches every place the app starts `claude` or reads Claude's files, and needs new copy and design. v2's own release (T19.01 to T19.04) is not done yet.
- Options:
  A. Build it after v2 ships (after T19.04), as the first post-v2 epic. v2 ships on the code that has been tested for weeks; E21 starts on a stable base.
  B. Build it now, in parallel with E19. Sooner, but T19.01's installer and T19.03's acceptance would be re-run once E21 lands, and E21's launch-path changes land while the release is being checked.
  C. Not now: keep one account; revisit later. No cost.
- Recommendation: A, because E21 changes every launch path and the hooks installer, which T19.01 and T19.03 are about to sign off; doing it after keeps that sign-off meaningful.
- Status: answered B by Juan 2026-12-13: build E21 now, alongside T19.01 to T19.04 (order: TQ-038)

### TQ-027 · What does an account's Claude home share with Juan's own? [non-blocking]
- Affects: T21.02 (dropped under B), T21.03, T21.04, ADR-022 item 6.
- Why it matters: decides whether settings, CLAUDE.md, skills, MCP servers and conversation history are set up once or once per account, and whether a conversation can continue on another account.
- Options:
  A. Everything but the login (**Orca's way**): one set of settings, skills and memory; one history, so any session can continue on any account; the app keeps reading one `projects` folder.
  B. Nothing: each account is a clean, separate Claude setup. Stronger separation between, say, a client account and a personal one; Juan configures each account himself; a session can only continue on its own account; every reader scans every home.
- Recommendation: A, because Juan uses one machine and one set of tools, and B makes a removed account's conversations impossible to continue.
- Status: answered A by Juan 2026-12-13

### TQ-028 · Can a single task use a different account from its project? [non-blocking]
- Affects: ADR-022 item 2, the resolver (T21.01), an extra ticket T21.11.
- Why it matters: Juan asked for a per-task override "only if cheap". It costs one S ticket (about 4 files: a `Task.accountId` field, the resolver's first step, a picker in the task drawer, tests), because the resolver and badges already exist. The cost is mostly one more field in every task drawer.
- Options:
  A. No: tasks always take their project's account. Simplest; no extra drawer field.
  B. Yes: an optional "Claude account" field in the task drawer, defaulting to "Project's account (‹name›)"; T21.11 (S) after T21.08.
- Recommendation: A for the first cut, because a project per client already separates accounts and B can be added later without changing the data already saved.
- Status: answered A by Juan 2026-12-13 (no per-task account; T21.11 not created)

### TQ-029 · When a project's account changes, what do its existing sessions do? [non-blocking]
- Affects: T21.03 AC 3 and AC 4, T21.08 (card badge rule).
- Why it matters: a session might continue on the old account (its history was made there) or on the new one.
- Options:
  A. Each session keeps the account it was created on; only new sessions use the project's new account. If its account is removed, it continues on the project's current account. The card shows a badge when they differ.
  B. Every launch follows the project's current account (**Orca's way**: Orca resolves the account at each launch). Simpler to explain, but a conversation can switch accounts in the middle.
- Recommendation: A, because it is predictable (a conversation never hops accounts) and the badge makes the difference visible; history sharing (TQ-027 A) still lets a removed account's sessions continue.
- Status: answered A by Juan 2026-12-13

### TQ-030 · If a project's account is signed out, what happens to new sessions there? [non-blocking]
- Affects: ADR-022 item 3 and 8, T21.03 AC 5, T21.07, T21.08 AC 5 and 6.
- Why it matters: falling back silently could run client work on a personal account (or the reverse).
- Options:
  A. Block: Start is disabled with "Signed out" and **Sign in again**; nothing runs until Juan signs in or picks another account.
  B. Fall back to the global default with a visible warning on the session.
  C. Ask each time: a dialog offers Sign in again or Use ‹default› once.
- Recommendation: A, because the point of per-project accounts is that work runs on the right account; the fix is one click. (Orca has one active account, so it has no per-project fallback to compare.)
- Status: answered A by Juan 2026-12-13

### TQ-031 · Which account do sessions without a project use (general conversations, weekly sync, the agenda, the command bar)? [non-blocking]
- Affects: T21.03 AC 7, T21.06 (the default choice's wording).
- Options:
  A. The global default (Settings → Accounts, "Default for new projects and general sessions"), which is System default unless changed.
  B. Always System default, whatever the global default is.
  C. A separate choice for general sessions.
- Recommendation: A, because one default is easier to reason about, and it is Orca's single active account in effect.
- Status: answered A by Juan 2026-12-13

### TQ-032 · Keep Juan's own login as a fixed "System default" entry? [non-blocking]
- Affects: ADR-022 item 1, R-ACC-1, T21.06.
- Options:
  A. Yes (**Orca's way**): always listed, never removable, the app never moves or rewrites it; his `~/.claude` works as today in any terminal.
  B. Import it as a managed account in the app's folder and hide System default. Uniform list, but moves his login (and on macOS his Keychain item) under the app.
- Recommendation: A, because it keeps his own `claude` in any terminal exactly as it is.
- Status: answered A (yes) by Juan 2026-12-13

### TQ-033 · macOS in the first cut? [non-blocking]
- Affects: T21.09 (with Juan on his Mac, after T19.02).
- Options:
  A. Yes: the same tickets work on macOS; T21.09 checks the Keychain on his Mac after T19.02.
  B. Windows first; macOS accounts later (on the Mac, the Accounts card says not available yet).
- Recommendation: A, because the code is shared and only the Keychain clean-up differs; T21.09 is small.
- Status: answered A (yes) by Juan 2026-12-13

### TQ-034 · Show each account's usage limits? [non-blocking]
- Affects: nothing planned; would be a new ticket.
- Options:
  A. Not now: show who is signed in only.
  B. Yes (**Orca's way**: Orca reads each account's usage): a usage line per account on Settings → Accounts. Needs a reading the CLI does not document; more risk of breaking on CLI updates.
- Recommendation: A, because the usage reading relies on CLI internals; revisit if Juan switches accounts to stay under limits.
- Status: answered **B** by Juan 2026-12-13 (changed from the recommendation): usage limits per account like Orca. New tickets T21.12 (reading) and T21.13 (UI); ADR-022 item 10; the token question is TQ-035

### TQ-035 · May the app read an account's login token to fetch its usage directly (Orca's active fetch)? [non-blocking]
- Affects: ADR-022 items 9 and 10, R-ACC-9, T21.12; a new ticket only under B or C.
- Why it matters: Orca reads each account's OAuth token (from `.credentials.json`, or the macOS Keychain) and calls `GET https://api.anthropic.com/api/oauth/usage` itself. That breaks our rule that the app never reads a credential (R-ACC-9), and the endpoint is undocumented and can change. Our recommended design gets the same figures without it: chat sessions report usage live (`rate_limit_event` in the Agent SDK stream), and on demand the helper asks the CLI's own usage request (the CLI fetches with its own login). That request is marked experimental in the SDK and could be removed in a CLI update.
- Options:
  A. Never read tokens: live chat reports plus the CLI-fetched request; if the CLI drops the request, accounts without a recent chat turn show "Usage unavailable".
  B. A, plus Orca's direct fetch as a fallback only when the CLI request fails: the app reads the token in memory for that call, never stores or logs it, 10 s timeout, at most once per 5 minutes per account; on macOS each read may show a Keychain prompt. One M ticket after T21.12.
  C. **Orca's way** only: always the direct fetch with the token.
- Recommendation: A, because it keeps logins out of our code entirely and today gives the same five-hour and weekly figures; B is the fallback if a CLI update removes the request.
- Status: answered **C** by Juan 2026-12-13 (Orca's way: the app reads the token in memory per request and calls the usage endpoint; ADR-022 item 10 and R-ACC-9 amended; the SDK experimental request dropped; `rate_limit_event` kept as a live supplement)

### TQ-036 · Live usage from terminal sessions: wrap Juan's own status line? [non-blocking]
- Affects: T21.12 (terminal sessions), a new ticket only under B.
- Why it matters: in the terminal view Claude reports usage only to the **status-line command** (CLI 2.1.80 and later). Orca installs its own status line only where none exists and leaves the user's alone. Juan's `~/.claude/settings.json` already has a `statusLine` (checked 2026-12-13), and account homes copy it (TQ-027 = A), so under Orca's rule terminal sessions never report usage live.
- Options:
  A. Leave his status line alone (**Orca's rule**): terminal-only use updates usage through the on-demand fetch (Settings open, Refresh, end of a turn), not live.
  B. Wrap it: our command runs his command with the same input, prints exactly its output, and posts `rate_limits` to the helper (at most every 15 s); uninstall puts his original back. His status line looks the same but now runs through ours. One M ticket after T21.12 and T21.04.
  C. Replace it with ours (no output): live usage, but he loses his status line.
- Recommendation: A, because end-of-turn refresh is close enough and it keeps his status line exactly as he made it; B if he wants live meters while working only in the terminal.
- Status: answered A by Juan 2026-12-13 (his status line is left alone)

### TQ-037 · Which usage figures to show? [non-blocking]
- Affects: T21.12 (what is kept), T21.13, TR-048, TR-049.
- Options:
  A. Five-hour and weekly windows (percent used, reset time) everywhere the account label shows; the extra-usage spend line on Settings → Accounts only when extra usage is enabled.
  B. A plus the per-model weekly windows (Opus, Sonnet, model-scoped rows) on Settings.
  C. **Orca's way**: five-hour, weekly and extra-usage spend, in its status bar (no per-model rows).
- Recommendation: A, because it answers "can I keep working on this account" without crowding the headers; B adds rows the CLI marks as varying by plan.
- Status: answered **C** by Juan 2026-12-13 (Orca's set and display: `5h`, `wk`, percent used, reset time, extra-usage spend; no per-model rows)

### TQ-038 · E21 is built now: when does it merge relative to the v2 release (T19.01 to T19.04)? [non-blocking]
- Affects: E21 order (epic README), T21.09, T21.10, T19.01, T19.03.
- Why it matters (the conflict): T19.01 and T19.03 are Juan's sign-off that the app installs, migrates his data, launches Claude in chat and terminal and tracks it through hooks. E21 changes all three (launch paths, hooks installer, store schema v5 → v6). Anything signed off before E21 lands must be partly re-checked after it; and E21's UI tickets wait on product and design answers.
- Options:
  A. Build E21 now on an integration branch `e21` (from `v2`); ship v2 from the current tip through T19.01 to T19.04; merge `e21` into `v2` after T19.03 is signed off; T21.10 installs the merged build over the release and re-checks T19.01's data steps and T19.03's launch and hooks steps. v2 ships as tested; the cost is a second, shorter acceptance.
  B. Merge E21's backend (T21.01 to T21.05, T21.12) into `v2` before T19.01, so the release sign-off covers the new launch paths, hooks and schema; the UI tickets come later as an update. The release waits for about six M tickets; with only System default nothing visible changes.
  C. Hold the v2 release until all of E21 is done, then T19.01 to T19.04 once. One sign-off, but the release waits on TR-048 and TR-049 and ten tickets.
- Recommendation: A, because it starts E21 now as Juan asked without changing what T19.01 and T19.03 sign off; B if Juan prefers one sign-off for the risky backend parts.
- Status: answered **C** by Juan 2026-12-13 (hold the v2 release until E21 is done; no `e21` branch; T21.10 before T19.01; T19.01 depends on T21.10, T19.04 on T21.09)

## Chat parity (2026-12-13)
No tech-lead question is open for chat parity: Juan answered Q-076 to Q-093 (product) and DQ-022 to DQ-024 (design). The calls the tech lead made on the product owner's and designer's open points (t() returns English, the licence list, CP-25 vs T16.06, the durable journal, CP-30 in Settings → Chat) are in `decisions.md` (2026-12-13, chat parity). One may become a question: if `transcribe-cpp` is not under a permissive licence, T25.18 stops and the tech lead asks Juan.

## Designer's questions assumed in the plan (pending Juan; owner: ux-designer, `design/open-questions.md`)
Not tech-lead questions; listed so the plan's assumptions are visible in one place. Each is on Juan's morning list (`overnight-report.md`). If Juan answers otherwise, only the named tickets change.

| Question | Assumed (designer's recommendation) | Orca's way | Tickets that change if Juan picks otherwise |
| --- | --- | --- | --- |
| DQ-014 tray menu status row | **B:** a disabled first row only when it has something to say (waiting, finished, working) | no status row | T20.09 (menu row only) |
| DQ-015 Quit and stop Claude with nothing running | **Decided by Juan 2026-11-25: Orca's way, always asks** (the designer's option B; relayed as "A, Orca's way"; recorded by its substance). Closed. Was assumed: quits at once, no dialog | always asks (confirmed in the source: `quitAndStopAllSessionsFromUserCommand` in `src/main/startup/main-window/main-window-actions.ts` shows the confirm with no count check; Cancel is the default). Juan's "do as Orca does it" (2026-11-20) was given for the stop limit only; if it covers this too, DQ-015 becomes B | T20.06 (one branch, one test) |
| DQ-016 areas for Ctrl+] / Ctrl+[ | **A:** chat Header, Messages, Requests (only while a card waits), Message box; terminal Header, Terminal; wrap | Orca moves between panes (no chat view) | T16.02, T16.03, T17.02 (data in `areas.ts`) |
| DQ-017 tray picture | **A:** the `>_` tile | reuses the app icon | image files only (T14.07 copies them) |
| DQ-018 the paused line on an archived project's rows | **A:** hidden (rows read-only, no buttons) | (no archive in Orca) | T16.15 (one condition) |
| DQ-019 paused and queued rows' text length | **A:** 4 lines then cut; Edit shows all | full text | T16.15 (CSS clamp) |
| DQ-020 at 360 to 480 px wide with a card docked, may the page scroll? (new 2026-11-25, non-blocking) | **A:** yes, the page scrolls up and down (about 230 px at 360 × 700), never sideways; nothing hidden or cut | (no docked cards in Orca) | T16.22 (B: compact header and composer while a card waits under 480 px, a new ticket; C: hide the log, a new ticket; the floors are built either way) |
| DQ-021 does the page scroll to a card that arrives below the fold on a too-small window? (new 2026-11-25, non-blocking) | **A:** no automatic scroll; the header badge says "Waiting for you" and Respond lands on the heading | (no docked cards in Orca) | T16.22 (B or C: a scroll-into-view rule in `PromptDock`, a small new ticket) |

DQ-010, DQ-011, DQ-013 (A) and DQ-012 (Ctrl+] / Ctrl+[) are answered by Juan (2026-11-19; numbered DQ-006 to DQ-009 before the designer's renumbering).
