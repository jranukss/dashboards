# v2 technical change requests (TR-###)

Numbering continues from v1's `plan/requests.md` (TR-001 to TR-034). An agent's answer is not Juan's decision; anything that needs Juan becomes a TQ.

| TR | To | Title | Sent | Answer | Landed in |
| --- | --- | --- | --- | --- | --- |
| TR-035 | product owner | Product rules for in-app Claude sessions and the background helper (v2) | not sent by the tech lead (unreachable, 2026-11-18); text updated 2026-11-18 with Juan's TQ answers for the main thread to relay; relayed by the main thread 2026-11-18 | Answered 2026-11-18 by the product owner: items 1, 3, 4, 5 accepted with changes; item 2 partly Needs Juan (Q-055, Q-056, Q-057). See "TR-035 answer" below. | E16, E17 (T17.04), E18, E20 |
| TR-036 | ux-designer | Design for the chat view, cards, composer, session header, terminal pane, session lists and the helper's Settings row (v2) | not sent by the tech lead (unreachable, 2026-11-18); text updated 2026-11-18 with Juan's TQ answers for the main thread to relay | Answered 2026-11-19 by the ux-designer: items 1 to 9 accepted as designed; four assumptions for Juan (DQ-006 to DQ-009); design system and canvas not yet published. See "TR-036 answer" below. | T16.01 to T16.06, T17.02, T17.04, T20.02, T20.03 |
| TR-037 | product owner and ux-designer | Tray icon (menu copy, attention rule, icons), close behaviour per platform (TQ-022 = B), no one-time notice, the terminal's new keys Ctrl+] / Ctrl+[ (Juan's answers, 2026-11-19) | not sent (2026-11-19); the main thread relays it | Answered 2026-11-19 by the ux-designer (items 5 to 8, CR-V2-06 to -08) and the product owner (items 1 to 4; CRs accepted with changes). See the answers below. | Folded into the plan 2026-11-19 (tech lead): T14.07, T16.02, T16.03, T16.11, T16.14, T17.02, T17.04, T18.05, T19.01, T19.02, T20.06 to T20.10; ADR-021, architecture §2.1, §2.3, §5.6; decisions.md. **Closed.** |
| TR-038 | ux-designer | TerminalPane: short accessible name C-TERM-4 plus a separate description C-TERM-5 (product owner's copy), Command wording on a Mac | not sent (2026-11-19); the main thread relays it | **Resolved**: designed 2026-11-21 (5963884, `keysDescription` in the TerminalPane README, `index.d.ts`, bundle), re-checked by the ux-designer 2026-11-25 (855a25a). **Closed.** | T16.11 (as ported), T16.15 drops a leftover ds.types Omit |
| TR-039 | product owner | A queued message the process died before taking (copy and actions) | not sent (2026-11-20); relayed by the main thread | Answered 2026-11-20: product owner (e90f636, "Not sent", assumed), then superseded the same day by **Juan's Q-067 D, Q-068 A, Q-069 C** (b6e42a3): such messages are **Paused** with Send, Edit, Remove and Resume, and Stop, an error, a usage limit, a failed send, a crash or an archive pauses the queue. Q-070 B, Q-071 A, Q-072 A, Q-073 A open with assumed answers. **Closed.** | T15.06 (AC 10 narrowed, no `unsent`), new T15.10, T15.07, T16.02 (AC 6b), new T16.15 to T16.17, T17.04, T19.01; architecture §5.6 |
| TR-040 | product owner | Paused messages: an archived project's paused messages and the helper's idle exit; Stop and switch with queued messages | not sent by the tech lead (2026-11-20, product owner not reachable); relayed by the main thread 2026-11-20 | Answered 2026-11-20 by the product owner (product 9ff95db, `product/decisions.md` "TR-040"): item 1 accepted A, item 2 accepted A, plus the confirm's extra line C-SW-6. New Q-074 and Q-075 (assumed A). **Closed.** | T15.10, T17.04 (2026-11-21) |
| TR-041 | ux-designer | Composer paused rows (tag, Send, Edit, Remove, Resume and Remove all line, edit in place on paused **and queued** rows, failed-send line, too-late note, disabled reasons) | not sent (2026-11-20, ux-designer not reachable); updated 2026-11-21 for Juan's Q-070 A, Q-071 B, Q-073 B; the main thread relays it | **Resolved**: designed 2026-11-21 (5963884; Composer README, `index.d.ts` `ComposerProps`, bundle, canvas sheet, `handoff/v2/components.md`), re-checked 2026-11-25 (855a25a), nothing missing; DQ-018 A, DQ-019 A assumed; CR-V2-09 to the product owner. TQ-024 closed (Juan A). **Closed.** | T16.15 (unblocked), T16.16, T16.17 |
| TR-042 | ux-designer | Segmented: per-option `disabled` and `title`; SessionHeader: `disabledViews` (the View switch keeps focus with only Terminal disabled, C-START-25) | not sent (2026-11-22, tech lead; the main thread relays it) | open (non-blocking: T16.02 adds the props in `src/ds` with an Omit in ds.types.test) | T16.02, T16.04, T17.04 |
| TR-043 | product owner | C-SES-13 accessible name without the comma (record of TQ-023 A) | not sent (2026-11-24, again 2026-11-25); the main thread relays it | open (non-blocking; no code change) | T16.05 (as merged) |
| TR-044 | ux-designer | Docked card footer pinned while the body scrolls; item 2 the log's floor (BUG-111) | not sent; the main thread ran the ux-designer 2026-11-25 | **Resolved 2026-11-25 (855a25a)**: pinned footer yes, built as head, scrolling middle and a non-sticky foot; rule above the buttons; note link in the middle; tokens `session-log-min` 6rem, `dock-min` 15rem (20rem under 480 px); 360 × 700 without page scroll is not reachable (DQ-020 assumed A). CR-V2-10 to the product owner. **Closed.** | T16.22 (rewritten) |
| TR-045 | product owner | C-TERM-6 "Couldn't copy the selection." (copy for a refused terminal copy) | not sent (2026-11-25); the main thread relays it | open (non-blocking) | T17.02 (as merged) |
| TR-046 | product owner (and ux-designer for the record) | Record Juan's DQ-015 decision (always ask) in flows §4a, AC 17 and C-HLP-18's n = 0 body | not sent (2026-11-25); the main thread relays it | open (non-blocking; T20.06 builds the always-ask flow now) | T20.06, T20.08 |
| CR-V2-09 (designer's, resend) | product owner | Edit box name versus its visible caption (C-CHAT-28), option (a) recommended | not sent (designer 2026-11-21, resend 2026-11-25); the main thread relays it | open (non-blocking; one line in Composer) | T16.15 |
| CR-V2-10 (designer's) | product owner | session-view item 1, AC 12 and a new AC 12a: docked card heading and footer stay in view; the log's floor; page may scroll on a short window | not sent (designer 2026-11-25); the main thread relays it | open (non-blocking; T16.22 follows the design) | T16.22 |

## TR-035 · Product rules for in-app Claude sessions and the background helper
**Context:** Juan decided (2026-11-18) that v2 runs Claude Code inside the app, with a chat view and a terminal view on the same session, opened from a task, a project or a general conversation.

**Juan's answers that settle part of this (2026-11-18, not open for change):**
- Claude desktop hand-off removed; linked tasks keep their history and continue in the app (TQ-009 = A).
- "In the background" becomes an in-app session that is not opened (TQ-013 = A).
- The external terminal is removed (TQ-014 = A).
- Sessions **keep running after the app quits**, in a background helper (TQ-012 = B).
- Permission modes are Ask, Accept edits, Auto and Plan; skipping all permissions is not offered (TQ-016 = A).
- The app always uses Juan's own Claude login (TQ-017 = A).

The tech lead needs the rules below before E16 to E18 and parts of E20 can be agent-ready. Answer Accepted, Rejected or Needs Juan per item.
1. **Start in Claude:**
   - It opens an in-app chat session in the project folder with the task as the prompt (v1 rule: title, blank line, details). Where it opens (drawer, page or pane) is decided with the designer.
   - More options contains: prompt, permission mode (Ask, Accept edits, Auto, Plan; default the project's v1 mode), model (default the Settings model), and opens in Chat, Terminal, or Don't open (= the old "In the background").
   - Please write the wording for these.
2. **Entry points:**
   - One active session per task (as v1)?
   - Project sessions not tied to a task: where they are listed, and whether one can become a task (R-CL-15 was LATER).
   - General conversations: still per general task, also free-standing, or both?
3. **Status for in-app sessions:**
   - A pending permission or question card = Waiting for you.
   - A finished turn whose last text asks a question (v1 R-CL-23: a `?` in the last 300 characters): Waiting for you or In review? It is built as Waiting, like v1.
4. **Copy for sessions** (suggested text is built until answered):
   - the toast and OS notification for a permission request ("Claude wants to run a command in ‹task›"?) and for a question card;
   - the card text while a permission is pending ("Allow Bash?" as built);
   - the confirm when switching chat ⇄ terminal while Claude works;
   - "Claude Code ‹version› is older than this app needs (‹min›). Update Claude Code.";
   - the data-folder line "Copied from ‹path› on ‹date›";
   - the history line for a cancelled desktop launch, "Desktop launch cancelled: Command Center now runs Claude itself".
5. **The background helper (new, TQ-012 = B):**
   - Quitting the app does not stop Claude; no dialog on quit. Is any reminder wanted (for example, a one-time tip "Claude keeps working after you close Command Center")?
   - Settings → Machine row: "Background helper: running since ‹time›, ‹n› Claude sessions" with **Stop background helper**.
   - Its confirm: "Stop the background helper? ‹n› Claude sessions will stop. They continue when you send them a message."
   - Task and session reasons: "Stopped: the background helper was stopped" and "Stopped: the background helper restarted".
   - Errors: "Couldn't start the background helper: ‹reason›. Details in ‹log path›." and "The background helper keeps stopping. Details in ‹log path›." with Try again.
   - The update banner: "Restart the background helper to finish updating" with Restart now.
   - Whether Juan should hear about waiting sessions while the app is closed is Juan's TQ-019 (planned: no). If he says yes, the notification text is needed too.

### TR-035 answer (product owner, 2026-11-18)
Requirements: `product/v2/` (start with `README.md`; every string with an ID in `copy.md`; what changes in v1 product files in `changes-to-v1.md`). Questions for Juan: Q-055 to Q-064 in `product/open-questions.md`. Not Juan's decisions: an agent's answer. The ux-designer was not reachable from this run (SendMessage refused); the coordination points are listed at the end for the main thread to relay with TR-036.

1. **Start in Claude: Accepted, with changes.** `flows/start-in-claude.md`.
   - One click opens the chat with the task as the first message; focus in the composer; card to the top of In progress with "Starting Claude…". No double start.
   - The whole prompt is sent: R-OS-24's ~14,000-character cap was for desktop links only.
   - More options: Prompt; Permissions (Ask, Accept edits, Auto, Plan; preselected = the project's mode: Accept edits, or Auto when the project turned it on); Model; Opens in (Chat, Terminal, Don't open). Every field starts from its default on each open (as v1). Don't open shows the toast "Claude started on “‹task›”." [Open]. Wording: `copy.md` C-START-1 to C-START-25.
   - **Model default: Needs Juan, Q-058.** "The Settings model" would widen Juan's Q-052 (that model is for the Assistant, command bar and calendar). Build with "Claude Code's default" (no `model` passed) as the first option, assumed pending Q-058.
2. **Entry points: Accepted in part; Needs Juan in part.** `sessions.md`, `flows/project-and-general-sessions.md`.
   - One session per task, for the task's whole life: **Accepted** (v1 R-CL-10, R-CL-12; Q-031 keeps Link/Unlink LATER).
   - Where project sessions are listed: **Needs Juan, Q-055 [blocking]**; it touches the settled "only Board and Context tabs" rule.
   - General conversations: **Needs Juan, Q-056 [blocking]**; written with "both" (per general task as v1, plus free-standing).
   - Whether sessions without a task show on Home and raise toasts: **Needs Juan, Q-057 [blocking]**.
   - Session to task (R-CL-15): Q-060, written as not in v2. Delete a session: Q-061, written as Delete with Undo.
   - Project session list rules (order, 20 then "Show older (N)", empty session discarded if nothing is sent, titles) are in the flow.
3. **Status: Accepted as built.** Pending permission, question or plan card = Waiting for you. A finished turn with a `?` in its last 300 characters = Waiting for you (R-CL-23 unchanged). Change: the card and Home line is per tool (`copy.md` C-ASK-1 to C-ASK-7: "Run `npm test`?", "Edit src/app.ts?", "Approve Claude's plan?"), not "Allow Bash?" (T15.05, T15.06).
4. **Copy: Accepted, all written** in `copy.md`.
   - Toast: v1's one "Claude needs an answer in ‹project›" [Respond] for permissions, questions and plans, so Q-046 merging still works.
   - OS notification: title "Claude needs an answer", body "‹title› · ‹project› — ‹request line›".
   - Permission card: C-PERM-1 to C-PERM-10. Question card: C-Q-*. Plan approval card: C-PLAN-* (new; Plan mode needs it).
   - Switch confirm: C-SW-1 to C-SW-5.
   - Claude Code version: C-SET-2. Data folder: C-SET-3, C-SET-4. Desktop history lines: C-HIST-1, C-HIST-2.
   - New rule: no toast and no OS notification for the session Juan is looking at in the focused window (v1 precedent: the general-conversation reply toast only when the drawer is closed).
   - New rule: "Stop and switch" does not record "Stopped by you" and does not move the task to Waiting for you.
5. **Background helper: Accepted, with changes.** `flows/background-helper.md`.
   - No dialog on quit (TQ-012 B). One-time tip: **Q-062**, written with a one-time closable banner when the first session starts.
   - Machine row, Stop confirm, stopped reasons, errors and update banner: C-HLP-1 to C-HLP-18. Full-window states for "couldn't start", "keeps stopping" and "can't tell", each with Try again and Copy log path.
   - TQ-019 is left to Juan; if B, the notification copy is C-NOTE-1 and C-NOTE-2 unchanged.

**Changes to the planned tickets (for the tech lead):**
- **Only sessions that were working or waiting get a stopped reason** and move to Waiting for you when the helper stops or restarts. Idle sessions (finished turn, In review, Done) keep their status and show nothing; their next message resumes them. The Machine row count, the Stop confirm's ‹n› and "nothing to confirm" use the same set: sessions working or waiting. Affects T20.02 (sweep), T20.03 (stop: "when any process is live").
- **Closing a view never stops Claude** (it becomes like Don't open). Affects the traceability line for R-CL-34 ("closing stops the process") and the session header's Close (TR-036 item 6). Stop stays "Stopped by you" → Waiting for you (T18.01 AC 4).
- **Stop background helper restarts a helper at once (T20.03), so it cannot prepare a Mac app replacement** as the T20.03 README note says. Q-063 proposes "Quit and stop Claude" (written with it, assumed).
- *Proposal:* when a busy old-version helper becomes idle while the update banner shows, replace it silently and remove the banner (same rule as at start).
- The task follows the conversation in the terminal pane after `/clear` or `/resume` (Should; please confirm the hooks' `session_id` makes it feasible, else tell me and it becomes a known limit).
- Deleting a task or project with a working or waiting session stops it; Undo restores the task with its session, shown as Stopped by you.
- Archive with sessions running: written as "stop them all" (Q-059, assumed); the dialog line is "‹N› Claude sessions stop now; their conversations are kept."
- v1's "Allow commands" toggle is renamed "Start Claude in Auto mode" (same `auto`, same warning). Settings loses "Opening things", the desktop and terminal Machine rows; "Windows notifications" becomes "Notifications" (On / Off). Full list: `changes-to-v1.md`.

**For the ux-designer (TR-036), to relay:** the plan approval card is needed (not in TR-036 item 3); session list state words are Working, Waiting for you, Idle, Stopped; the header menu is Stop (only while working), Open folder, Close; the result line is duration only (Q-064, assumed); the project session list placement waits on Q-055 (please draw the preferred option, not a third tab as final); Respond lands on the oldest pending card with focus on its first button; strings come from `product/v2/copy.md`, and any layout that needs other wording comes back as a CR.

## TR-036 · Design for the v2 Claude views
**Context:** as TR-035, including Juan's answers listed there. New UI must use our design system; the tech lead will not invent it.

Needed in:
- the design system (components, README, `index.d.ts`);
- the canvas;
- `handoff/` (screens, components.md, traceability);

at 1440 and 360, light and dark, with keyboard paths and accessible names. Answer Accepted with the design system version, or the designer's alternative.

1. **Where a session lives:** inside the task drawer (wider?), a full page (`/sessions/:id`), or a pane beside the board; and the same for project and general sessions.
2. **Chat view:**
   - Juan's message;
   - Claude's streaming text (markdown, code blocks, long words per TR-023);
   - tool activity rows (grouped, expandable, using v1's activity wording);
   - thinking shown or hidden;
   - the result line (duration and cost, or nothing);
   - the error row with Try again;
   - the "Claude is working" indicator (reduced motion);
   - the divider before a resumed session's history;
   - queued messages;
   - the stopped state ("Stopped: the background helper …") with a hint that the next message continues.
3. **Permission card:** tool name and a summary (command, file path, Edit diff?), Allow once, Always allow (only when Claude offers a rule), Deny with an optional note, answered and cancelled states.
4. **Question card:**
   - 1 to 4 questions, 2 to 4 options each with a description;
   - single and multi-select;
   - an "Other" free-text answer;
   - Submit (disabled with the reason until each question has an answer, TR-024 pattern);
   - answered state.
5. **Composer:**
   - multi-line input, Send, Stop;
   - the permission-mode pill with Ask, Accept edits, Auto and Plan only (TQ-016 = A);
   - the model pill;
   - disabled-with-a-reason states (TR-024);
   - how a message queued during a turn looks.
6. **Session header:** title (editable), the task or project it belongs to, status, the Chat | Terminal switch, a menu (Stop, Reveal folder, Close).
7. **Terminal pane:**
   - frame;
   - xterm colours from tokens (background, foreground, cursor, selection and the 16 ANSI colours) in light and dark;
   - font (Geist Mono?);
   - how keyboard focus leaves the terminal (Claude Code uses Escape and many Ctrl keys, so WCAG 2.1.2 needs a documented key);
   - copy and paste hint;
   - the "Claude exited" state with Start again;
   - a "reconnecting" state while the background helper restarts.
8. **Lists and existing screens:** the project's session list, the general conversations entry (sidebar item?), and any change to TaskCard, the drawer, Home's Waiting list and AttentionPanel rows for permission requests. There are no more "Open in Claude desktop" or "Open in terminal" actions (TQ-009 = A, TQ-014 = A).
9. **Background helper UI (new, TQ-012 = B):**
   - the Settings → Machine row (status, start time, session count, log path, Stop background helper);
   - its confirm dialog;
   - the update banner with Restart now;
   - the full-window "Couldn't start the background helper" and "keeps stopping" states with Try again.

### TR-036 answer (ux-designer, 2026-11-19)
**Design system:** accepted as an alternative to "a design system version": the additions are in the working copy `design/system/project/` and are **not yet published** to the claude.ai artifacts (the Artifact tool's publish was blocked by a Read permission rule on the files, which a subagent cannot approve; the main thread can publish `design/system/project` and `design/canvas/project`, or approve the prompt). Version of the last published system: 1793050119-adb8 (v1). Handoff: `handoff/v2/` (start with its README). Records: `design/changelog.md`, `design/open-questions.md` (DQ-006 to DQ-009), `design/review/po-requests.md` (CR-V2-01 to CR-V2-05, not delivered: the product owner was unreachable).

Copy comes from `product/v2/copy.md`. Q-055 = C, Q-056 = A, Q-057 = A, Q-062 = B, Q-063 = B are drawn as assumed.

1. **Where a session lives: Accepted with a decision.** A full page `/sessions/:id`; the drawer keeps task details and one button (Open conversation, Respond). Assumed pending DQ-006. Project sessions: the project's third tab "Claude sessions"; general: sidebar item "General conversations".
2. **Chat view: Accepted.** All rows drawn: Juan's message, streaming markdown with code blocks and long words, grouped tool activity (v1 wording), thinking hidden by default, result line (duration only), error row with Try again, working line (no endless animation), divider, queued messages, stopped rows. See `handoff/v2/screens/session-page.md`.
3. **Permission card: Accepted**, plus the plan card the product owner asked for. Allow once, Always allow (only with a rule, rule and scope written), Deny with an optional note, five receipts, diff for edits.
4. **Question card: Accepted.** 1 to 4 questions, single and multi, Other, Send answers disabled with its reason, answered receipt.
5. **Composer: Accepted.** Pills (Ask, Accept edits, Auto, Plan only; Read-only tag for general conversations; model), Send becomes Queue message while Claude works, Stop, queue rows, disabled-with-a-reason states.
6. **Session header: Accepted.** Editable title, location with links, state, Chat | Terminal, menu Stop (only while working), Open folder, Close (never stops Claude).
7. **Terminal pane: Accepted.** Frame, 21 `term-*` tokens (every ANSI colour 4.5:1 on its background, both themes), Geist Mono 13px with line height 1.2, leave key Ctrl Shift M (assumed pending DQ-008, documented in the bar and the screen's name), copy and paste hint, exited and reconnecting states. The Chat view is the screen-reader alternative.
8. **Lists and existing screens: Accepted.** Project tab, General conversations, sidebar helper status line, TaskCard (no change), drawer states, Home rows tagged Permission or Question. No desktop or terminal actions remain.
9. **Background helper: Accepted.** Machine row, stop confirm (also behind Restart now), update banner, one-time tip, reconnecting banner, three whole-window states. Technical dependency: those pages must be served by Electron itself and need a path to main for Try again and Copy log path.

Needs Juan (non-blocking, all assumed): DQ-006 session layout, DQ-007 dock versus inline cards, DQ-008 leave key, DQ-009 terminal theme. Not checked in a browser: bundle parse, 58 previews and 55 prop scenarios server-render under Node; contrast calculated; axe not run.

### CR-V2-01 to CR-V2-05 (ux-designer to product owner), answered 2026-11-19
Relayed by the main thread. Detail: `design/review/po-requests.md`, `product/decisions.md` (2026-11-19). Q-055 to Q-064 and DQ-006 to DQ-009 are assumed by the main thread, pending Juan.

| CR | Answer | Landed in |
| --- | --- | --- |
| CR-V2-01 strings | Accepted with changes: every string has an ID (C-CHAT-14, C-CHAT-19 to -23, C-Q-0, C-PERM-11 to -15, C-PLAN-5, C-SES-12 to -18, C-HLP-3). Note toggles are disclosure buttons. | product/v2/copy.md |
| CR-V2-02 docked cards | Accepted (DQ-007 A, assumed): cards and queued messages dock above the composer; no jump control. | product/v2/screens/session-view.md, flows/answer-claude.md |
| CR-V2-03 Home counts and tags | Accepted with changes: C-HOME-1 to C-HOME-4, tag Stopped added; Waiting tile counts tasks only (Q-065, assumed). | product/v2/copy.md, sessions.md rule 3, changes-to-v1.md |
| CR-V2-04 entry points | Accepted: third tab Claude sessions, sidebar General conversations, no dialog for New session or New conversation. | product/v2/flows/project-and-general-sessions.md |
| CR-V2-05 helper | Accepted with changes: Restart now's confirm C-HLP-19 ("Restart the background helper?", Restart helper); restarts at once with none working; no stopped page. | product/v2/flows/background-helper.md |

**For the tech lead (product owner, 2026-11-19):**
- The whole-window helper pages (C-HLP-12 to C-HLP-14) are served by Electron itself; Try again and Copy log path need a path to main (designer's open item 7). The product rule is unchanged: both buttons work there, Try again shows a busy state.
- Respond now focuses the oldest docked card's heading, not Allow once (product/v2/flows/answer-claude.md AC 3). Affects T16.03 and T18.01 tests that expect focus on Allow once.
- Home: header and Waiting for you panel count waiting tasks plus waiting sessions without a task (one per session); the Waiting tile stays tasks only (Q-065, assumed). Affects the T16.05 counts and any Home e2e that asserts header = tile.
- Sidebar helper line C-HLP-20 only while sessions work or wait (Q-066, assumed).
- Ctrl+Shift+M leaves the terminal (DQ-008, assumed): please confirm in the terminal spike that Claude Code and Windows Terminal do not use it.

### Landing of TR-035 and TR-036 in the plan (tech lead, 2026-11-19, overnight run)
- E16 unblocked and split: T16.01 narrowed; new T16.07 to T16.14 (design-system port in five tickets plus Menu; General conversations, rename and delete, Home rows).
- T17.02, T17.04, T18.02 unblocked; T15.03, T15.05, T15.06, T17.03, T18.01, T18.03, T18.04, T14.04, T19.01, T19.02, T20.01, T20.02, T20.03 updated; new T15.08, T18.05, T20.05, T20.06, T20.07.
- Conflicts resolved with the product owner's rules (product owns what and why): only working or waiting sessions get a stopped reason and count (T20.02, T20.03); Quit and stop Claude is the Mac replacement path (T20.06, T19.02); closing a view never stops Claude (traceability R-CL-34 corrected); Respond lands on the oldest card's heading (T16.03, T18.01).
- Technical answers to the designer's open items: helper pages are a second Electron renderer entry with preload calls checked by sender frame (item 7; architecture §2.3, T20.05); xterm screen-reader mode off, asked as TQ-021 (item 8); fonts are already self-hosted through @fontsource, xterm uses WebGL with canvas fallback (item 9); Menu change ships in v2 only, asked as TQ-020 (item 10); hooks can follow `/clear` and `/resume` through `SessionStart` and an environment marker (item 11; T17.03 AC 8); axe per state is in every T16 and T17 ticket (item 12); no MachineRow component (item 14).
- The product owner's proposal (replace a busy old-version helper silently once it becomes idle) is accepted: T20.03 AC 4a.
- Ctrl+Shift+M (DQ-012): in the terminal's legacy key encoding it is the same byte as Ctrl+M (Enter), so taking it costs Claude Code nothing; T17.02 confirms there is no Claude Code binding. Windows Terminal is not involved (xterm.js runs in the app).

## TR-037 · Tray icon, no one-time notice, and the terminal's new keys (Juan's answers, 2026-11-19)
- To: product owner (items 1 to 4) and ux-designer (items 5 to 8). Status: **not sent** (2026-11-19); the main thread relays it.
- Source: Juan's answers relayed by the main thread on 2026-11-19: TQ-019 = C (a tray icon like Orca's), Q-062 = A (no one-time notice), DQ-012 = Ctrl+] / Ctrl+[ like Orca, Q-063 = B confirmed. Technical design: ADR-021, `plan/v2/architecture.md` §2.1 and §5.6.
- The plan is built on the placeholders below (T20.08 to T20.10, T17.02, T17.04); answering changes copy and image files, not logic.

### For the product owner (what Juan sees)
1. **Tray menu and tooltip copy** (C-HLP-* IDs please). Placeholders: menu "Open Command Center", "Quit and stop Claude…", "Quit" (in that order, like Orca's); tooltip "Command Center", "Command Center · ‹n› waiting for you", "Command Center · Claude finished". Windows: left click opens the app, right click shows the menu; macOS: click shows the menu.
2. **What closing the window does, and the ways out** (Juan, TQ-022 = B, 2026-11-19: Orca's default). **Windows:** closing the window quits the app; Claude keeps working in the helper, and nothing alerts Juan until he opens the app again; the tray icon exists only while the app is open. **macOS:** closing the window leaves the app running in the menu bar and the Dock (the platform norm, as Orca); notifications and the attention icon keep working; Cmd+Q quits. **Both:** Quit (tray, app menu) ends the app and Claude keeps working; Quit and stop Claude stops everything after the confirm (from the tray it brings the window forward, or opens it on macOS, with the same confirm). Please write this into `product/v2/flows/background-helper.md` and "What Juan should know", and say if closing or Quit on Windows needs any wording (none planned, Q-062 A).
3. **Attention rule.** Planned: the icon shows attention while any session waits on Juan (the same set the Machine row and sidebar count), or after a turn finished while the window was not visible or not focused (minimised, behind others, or on macOS closed), until the window is shown; macOS also shows the waiting count on the Dock icon. Please confirm, or say whether finished turns (In review) should count.
4. **Remove the one-time notice** (Q-062 A): `flows/background-helper.md` §1 and AC 9, C-HLP-17, and the Banner.md row in `changes-to-v1.md`. Also confirm C-NOTE-1 and C-NOTE-2 are used unchanged for macOS notifications while the app runs with no window (clicking opens the session on the card; Windows adds none), and update C-TERM-1 for the new keys: placeholder "Ctrl+] or Ctrl+[ moves focus out of the terminal" (Cmd on macOS; the key label follows the keyboard layout).

### For the ux-designer (how it looks and works)
5. **Tray images** (static files; ADR-021): Windows `tray.ico` and `tray-attention.ico` (16, 20, 24, 32 px; the attention one marks the icon, Orca uses an amber dot with a light ring top-right); macOS `trayTemplate.png` and `@2x` (black with alpha, 16 pt template) plus non-template attention images for light and dark menu bars (`tray-attention-light.png`, `tray-attention-dark.png`, each with `@2x`). Readable on light and dark taskbars at 100% to 200% scale; the attention mark must not rely on colour alone if you can avoid it (shape or position).
6. **Remove the one-time notice** from `handoff/v2` (Banner uses, session lists screen) and the canvas.
7. **New terminal keys** (DQ-012): replace Ctrl+Shift+M with Ctrl+] (next area) and Ctrl+[ (previous area), Cmd on macOS, matched by physical key like Orca's `terminal.focusNextPane` / `focusPreviousPane`. Please update `handoff/v2/design-spec.md` "Focus and keyboard", `components.md` TerminalPane (bar text, accessible name), `screens/session-page.md`, and the design system's TerminalPane. Planned areas in terminal view: the header's View switch and the terminal (both keys move between them). Please name the areas and their order if you want more (for example the chat view's log and composer).
8. **Notes for the spec:** Ctrl+[ sends the Escape byte, so in the app's terminal it no longer works as Escape for Claude Code's vim mode; the Escape key itself is unaffected. Ctrl+] has no Claude Code binding (checked 2026-11-19).

### Answer to TR-037 items 5 to 8 (ux-designer, 2026-11-19)
Product owner unreachable by SendMessage: the strings are "proposed" in `design/review/po-requests.md` (CR-V2-06 to CR-V2-08) for the main thread to relay. Nothing was published to claude.ai (blocked); working copies are committed.
- **5 Tray images: done.** 8 static files in `handoff/v2/tray/`: `tray.ico`, `tray-attention.ico` (16, 20, 24, 32 px), `trayTemplate.png` and `@2x`, `tray-attention-light.png` and `-dark.png` each with `@2x`. A `>_` tile; blue on Windows (one file for light and dark taskbars, 3:1 or better), black-with-alpha template on macOS. Attention is a dot at the top right (amber with a dark ring on Windows; amber with a gap, darker on light bars, lighter on dark, on macOS), so not colour alone: the tooltip and the menu's first row say it in words. Source `design/tray/make-tray-icons.py`, check `design/tray/preview.png`, `contrast.txt`. Spec: `handoff/v2/screens/tray-and-quit.md`; artboard "App · Tray and quit".
- **Menu and tooltip:** status row (only when it has text), Open Command Center, Quit and stop Claude…, Quit; same on both platforms. Dock badge: waiting count, "99+" above 99, nothing at 0. Confirm "Quit and stop Claude?" in our Dialog (focus on Cancel, danger "Stop and quit"), no dialog when nothing works or waits (assumed, DQ-015). Settings → Machine gains a Quit and stop Claude button. Strings C-HLP-21 to C-HLP-28 proposed.
- **6 Notice removed** from the design system README, canvas "App · Background helper" and handoff/v2.
- **7 Keys:** Ctrl+] next area, Ctrl+[ previous (Cmd on a Mac), matched by physical key, wrap, work anywhere on the session page except under a dialog. Areas (assumed, DQ-016): chat view Header (View switch), Messages, Requests (only while a card waits), Message box; terminal view Header, Terminal. TerminalPane `leaveKey` default is now "Ctrl+] or Ctrl+["; its accessible name is "Press Control plus right bracket or Control plus left bracket to leave." Updated: design-spec "Focus and keyboard", components.md, screens/session-page.md, the DS TerminalPane.
- **8 Noted** in design-spec and the TerminalPane README (Ctrl+[ was Escape; the Escape key is unaffected).
- **Renumbering:** v2 design questions DQ-006..009 became DQ-010..013 (DQ-006 → 010, 007 → 011, 008 → 012, 009 → 013). plan/ and product/v2 still say "DQ-00x (v2)" and need the new numbers. New: DQ-014 status row, DQ-015 confirm with nothing running, DQ-016 areas, DQ-017 tray picture (all assumed, Orca's way offered where Orca has one).
- **For ADR-021:** the macOS attention image is chosen from `nativeTheme.shouldUseDarkColors` and swapped on `updated`; the Windows ico needs no theme swap.

### Answer to TR-037 items 1 to 4 and CR-V2-06 to CR-V2-08 (product owner, 2026-11-19)
Relayed by the main thread. Detail: `product/decisions.md` (2026-11-19, three sections), `design/review/po-requests.md`.

| Item | Answer | Landed in |
| --- | --- | --- |
| 1 Tray menu and tooltip copy (CR-V2-06) | Accepted with changes: C-HLP-21 to C-HLP-28; waiting number = Home's header count (C-HOME-1); status row assumed (DQ-014 B); macOS app menu keeps "Quit Command Center" | product/v2/copy.md, flows/background-helper.md §5 |
| 2 Closing and the ways out | Written as three ways out per platform (TQ-022 = B); no wording on close or Quit (Q-062 A) | flows/background-helper.md §1, sessions.md rule 14 |
| 3 Attention rule | Confirmed: waiting (same count as Home's header) or a turn finished while the window was not shown and focused, until shown and focused; finished turns are never counted; working alone never sets it | flows/background-helper.md §5 |
| 4 Notice removed; C-NOTE; C-TERM-1 | C-HLP-17 removed (ID retired); C-NOTE-1 to C-NOTE-3 confirmed unchanged on macOS with no window, click opens the session on its card (C-NOTE-4); C-TERM-1 rewritten, C-TERM-4/-5 added | product/v2/copy.md, changes-to-v1.md |
| CR-V2-07 Quit and stop Claude confirm | Accepted with changes: C-HLP-18; failure C-HLP-29; Settings → Machine button; no dialog when nothing runs (DQ-015 A, assumed) | flows/background-helper.md §4a |
| CR-V2-08 Keys and areas | Accepted with changes: areas (DQ-016 A, assumed); accessible name C-TERM-4 + description C-TERM-5; empty areas skipped; nothing under a dialog | screens/session-view.md |

**For the tech lead:**
- The Quit and stop Claude failure needs a time limit for "a process will not stop" (C-HLP-29); the product rule is only that the dialog stays and the app does not quit.
- Tray waiting count = Home's header count (waiting tasks + waiting sessions without a task, archived excluded). The helper's `attention` payload should carry that number, not the working-or-waiting count.
- Finished-unseen attention also sets while the window is visible but unfocused (behind another app), and clears on show and focus (T20.09).
- Settings → Machine button order: Stop background helper, Quit and stop Claude, Copy path (T20.06).

## Tech lead's notes on the TR-037 answers (2026-11-19)
Folded in; detail in `decisions.md` "TR-037 answers folded into the plan".
- Renumbered DQ-006..009 → DQ-010..013 across plan/v2 (quoted answers above keep the old numbers). DQ-014 B, DQ-015 A, DQ-016 A, DQ-017 A recorded as assumed, pending Juan (`open-questions.md`).
- The product owner's four notes: Quit and stop Claude limit **10 s** with the failure path (dialog stays, C-HLP-29, app does not quit) in T20.06; the helper's `attention.waiting` is Home's header count through one shared function (T16.14 → T20.09); finished-unseen sets while visible but unfocused and clears on shown and focused (T20.09); Settings → Machine button order (T20.06, regression check in T18.05).
- Tray images ship from `handoff/v2/tray/` via `command-center/build/tray/` (T14.07, `git add -f`, extraResources).
- T20.10 had the wrong copy for a finished turn (C-NOTE-2); corrected to C-NOTE-3.

## TR-038 · TerminalPane accessible name and description (to the ux-designer)
- Status: **resolved and closed 2026-11-25**: the ux-designer had designed it on 2026-11-21 (5963884; `keysDescription`), re-checked in 855a25a. Was: not sent (2026-11-19).
- Source: the product owner's CR-V2-08 answer (128ba41) split the terminal's accessible text into a name, C-TERM-4 "Terminal input and output", and a description, C-TERM-5 ("Press Control plus right bracket or Control plus left bracket to leave." · macOS "Press Command plus right bracket or Command plus left bracket to leave."). The design system's TerminalPane (98e51e5) puts the whole sentence in the group's name, and has no macOS wording for it.
- Ask: in `design/system/project/components/TerminalPane/README.md`, `index.d.ts` and the bundle, name the screen group with `label` (default C-TERM-4) and describe it with a new optional prop `keysDescription` (default the Control wording; pass the Command wording on a Mac) through `aria-describedby`; update `handoff/v2/components.md` TerminalPane A11y to match.
- Why: a short name plus a description is what screen readers expect (the name is read on every focus; the instructions once, on request), and the product owner owns the copy. T16.11 ports it this way now; if the designer prefers another prop name, the port follows in a one-line change.

## TR-039 · A queued message the process died before taking (to the product owner)
- Status: **answered and closed** (2026-11-20). The product owner first assumed "Not sent" (e90f636); Juan then decided Q-067 D, Q-068 A, Q-069 C (b6e42a3, `product/v2/screens/session-view.md` "Paused messages"): the message is **Paused**, with Send, Edit, Remove and Resume, and the queue pauses after Stop, an error, a usage limit, a failed send, a crash or an archive. The `unsent` plan below is dropped; see T15.10, T16.15 to T16.17 and `decisions.md` 2026-11-20. Original text kept for the record:
- Source: code review note CR15.04-02 on T15.04: when Claude's process dies mid-turn, messages Juan queued (C-CHAT-2 "Queued") are never delivered. T15.06 now marks them `unsent` instead of leaving them shown as queued forever; nothing re-sends them.
- Ask: the copy for such a message in the log (it stays as Juan's message), and whether it offers an action. Assumed in T16.02 AC 6b: tag **"Not sent"** in the Queued tag's style, no Remove, no action (Juan copies the text and sends it again if he wants; the error line C-CHAT-5 to C-CHAT-7 above it already says Claude stopped).
- Why: a queued message silently lost reads as sent; an automatic re-send after a crash would act without Juan.

## TR-040 · Paused messages: archived projects and Stop and switch (to the product owner)
- Status: **answered and closed** (product owner, 2026-11-20, product 9ff95db; relayed by the main thread). Item 1: **A** (an archived project's paused messages keep the helper up). Item 2: **A** (Stop and switch pauses queued messages like Stop), and the confirm gets the extra body line **C-SW-6** when messages are queued. Neither needed Juan. Raised from it: Q-074 (a turn typed in the terminal does not lift the pause) and Q-075 (the queued-edit hold lapses within 2 minutes of the page closing), both assumed A pending Juan. Landed 2026-11-21: T15.10 (already written with A and A), T17.04 (confirmed, C-SW-6, session-view AC 40, AC 41). Original text kept for the record:
- Source: `product/v2/screens/session-view.md` "Paused messages" (b6e42a3), sessions.md rule 16; T15.10, T17.04.
1. **An archived project's paused messages and the helper's idle exit.** Rule 16 (Q-072 A, assumed) keeps the helper up while a paused message exists, and an archived project's paused rows are read-only (no Remove). A project archived with paused messages therefore keeps the helper up until Juan unarchives and removes them, or stops the helper.
   - A. Count them anyway (literal rule 16; the helper idles cheaply). B. They do not hold the helper (lost on an idle exit, without a word, like a helper stop).
   - Assumed: **A** (T15.10 `heldMessages`).
2. **Stop and switch.** The rule says switching to the terminal is not a pause and queued messages keep "Queued". But a queue exists only while a turn runs or a request waits, and then the switch always goes through the confirm "Stop Claude and switch to the terminal?", which interrupts the turn (or cancels the request) and closes the chat process; the terminal has no queue.
   - A. Stop and switch pauses them like Stop (Paused when Juan switches back). B. They are lost, with a warning in the confirm. C. They stay Queued and go to Claude when Juan is back in chat and Claude is idle (a send Juan did not press).
   - Assumed: **A** (T15.10 `close` pauses; note in T17.04).
- Why: rule 16 and the archived read-only rule meet in item 1; item 2's "not a pause" cannot hold for a switch that stops Claude.

## TR-041 · Composer paused rows (to the ux-designer)
- Status: **resolved and closed 2026-11-25.** Juan chose TQ-024 A; the ux-designer run (855a25a) found it already designed on 2026-11-21 (5963884): Composer README, `index.d.ts` `ComposerProps` (one `onEdit`, `pausedBusy`, boolean `pausedDisabled`, `editing` without `kind`), bundle, canvas sheet "Composer", `handoff/v2/components.md`. Nothing missing. Assumed by the designer, pending Juan: DQ-018 A, DQ-019 A. CR-V2-09 goes to the product owner. T16.15 unblocked. Was: not sent (2026-11-20; again 2026-11-25).
- Source: Juan's Q-067 D, Q-068 A, Q-069 C; `product/v2/screens/session-view.md` "Paused messages" and AC 17 to AC 33; `product/v2/copy.md` C-CHAT-24 to C-CHAT-30 (b6e42a3). The design system's Composer (ported in T16.09) has Queued rows with Remove only.
- Ask, in `design/system/project/components/Composer` (README, `index.d.ts`, bundle), the canvas session frame and `handoff/v2` (components.md Composer, the session page screen):
  - paused rows above the box, oldest first, with Queued rows added below; tag "Paused" (C-CHAT-24), warning style, word always shown;
  - Send, Edit, Remove per row (C-CHAT-25), 44 px targets; each row a group named "Paused: " plus its first 60 characters;
  - one line above the group (C-CHAT-26) with Resume at its end (C-CHAT-27; accessible name with the count);
  - edit in place: label, box named "Edit paused message" with the C-CHAT-28 hint as description, Save and Cancel, Save disabled while blank;
  - the failed-send line under a row (C-CHAT-29);
  - disabled with reasons: C-CHAT-15 (all), C-CHAT-16 and C-CHAT-17 (Send and Resume), C-CHAT-30 (Resume and other rows' Edit while one row is edited); archived read-only rows without buttons;
  - long text, both themes, 360 px.
- Suggested props (change freely; T16.15 follows `index.d.ts`): `paused?: Array<{ id, text, sendError?, busy? }>`, `editing?: { id, text }`, `onSendPaused`, `onEditPaused`, `onEditChange`, `onEditSave`, `onEditCancel`, `onRemovePaused`, `onResume`, `pausedDisabled?: { all?, send? }`.

### TR-041 update (2026-11-21, Juan's Q-070 A, Q-071 B, Q-073 B; product 9ff95db; copy C-CHAT-2, C-CHAT-26, C-CHAT-28, C-CHAT-30 to C-CHAT-34)
Still **not sent**; the main thread relays the whole of TR-041 with this update. Still blocks T16.15. Changes to the ask above:
1. **Remove all on the paused line** (Q-073 B, Orca's "Clear all"): a second button **Remove all** (C-CHAT-31) at the end of the C-CHAT-26 line, after Resume; accessible name with the count ("Remove all: remove 3 paused messages"; singular "Remove all: remove the paused message"); no confirm, no undo; removes paused rows only (queued rows below stay); disabled with C-CHAT-30 while any row is being edited; 44 px target. Resume stays first.
2. **Edit on queued rows** (Q-071 B, Orca's way): Queued rows show **Edit** and **Remove** (C-CHAT-2), not Remove only. Edit opens the same in-place edit box as on a paused row, named "Edit queued message" (C-CHAT-28); one row is edited at a time among paused and queued rows together, and C-CHAT-30 disables the other rows' Edit, Resume and Remove all. A queued row's group name is "Queued: " plus its first 60 characters (C-CHAT-2).
3. **Too late** (C-CHAT-33 "Claude already has this message."): when Edit is pressed on a queued message Claude has just taken, no box opens; the line shows for 5 s beside the queue (and is announced once). Please place it.
4. **C-CHAT-26 is reworded** (Juan's next message also sends them): "Claude hasn't read this message yet. It goes after your next message, or press Resume." (plural: "Claude hasn't read these ‹n› messages yet. They go in order after your next message, or press Resume.").
5. A row can change between Paused and Queued in place (a turn Juan starts lifts the pause, a Stop pauses again); the box stays open across that change, and its name follows the tag.
- Suggested props, replacing the list above (change freely): `queued` rows gain Edit (`onEditQueued(id)` or one `onEdit(id)` for both kinds), `editing?: { id, text, kind: 'paused' | 'queued' }`, `onRemoveAllPaused()`, `note?: string` (the C-CHAT-33 line, shown while set). Everything else as above.

## TR-042 · Segmented disabled options and SessionHeader `disabledViews` (to the ux-designer)
Not sent (2026-11-22). Non-blocking.
- Why: the session page needs the View switch focusable (Header area for Ctrl+], AC 10a of T16.02) with only Terminal disabled and the reason "Comes with the terminal view" (C-START-25, also on Start in Claude's Opens in, T16.04). `Segmented` can only disable the whole group, and `SessionHeader` only has `viewDisabled`.
- What the code does now (T16.02): `Segmented` options take optional `disabled?: boolean` and `title?: string` (that radio is disabled and shows the title; the group stays focusable; arrow keys skip disabled options); `SessionHeader` takes `disabledViews?: Partial<Record<'chat' | 'terminal', string>>`.
- Ask: add both to the design system (`index.d.ts`, the Segmented and SessionHeader docs and gallery), with any visual for a disabled option, so ds.types.test can drop the TR-042 Omits.

## TR-043 · C-SES-13 accessible name without the comma (to the product owner) · status: not sent
- Date: 2026-11-24. Source: Juan's answer to TQ-023 = A (keep the shared Tabs wording).
- Ask: `product/v2/copy.md` C-SES-13 accessible name "Claude sessions, ‹n› waiting for you" → "Claude sessions ‹n› waiting for you"; `product/v2/flows/project-and-general-sessions.md` AC 10 "Claude sessions, 2 waiting for you" → "Claude sessions 2 waiting for you"; record TQ-023 A in `product/decisions.md`.
- Why: the shared `Tabs` Count reads every tab the same way ("Board 10 open tasks"); Juan chose that over a separator. No code change: T16.05 (merged ddf3f15) already ships this name.
- Status: not sent (product-owner not reachable 2026-11-24, tried twice; again 2026-11-25; still not sent after the 2026-11-25 designer run); the main thread relays it with TR-045, TR-046, CR-V2-09 and CR-V2-10. Non-blocking; the decision is Juan's, so this is a record update.

## TR-044 · Docked card footer pinned while the body scrolls (to the ux-designer) · status: resolved and closed 2026-11-25
- Date: 2026-11-24. Source: CR16.03-05 (T16.03 code review).
- Ask: `handoff/v2/design-spec.md` says docked cards "scroll inside themselves and keep their buttons in their own footer". As built (T16.03) the whole card scrolls, so on a two-question card Send answers and "Answer every question to send." sit below the fold. Options: **A** (recommended, assumed) the footer is pinned: `position: sticky; bottom: 0` on `.cc-prompt__foot` inside the dock's scroller, card surface behind it, top border token, `scroll-padding-bottom` so a focused option is never under it (WCAG 2.4.11); **B** keep as built; **C** the designer's variant.
- Planned as T16.22 (assumed A). Non-blocking; T16.03 is not held.
- **Item 2, added 2026-11-25 (BUG-111, T16.03 QA):** with a card docked the log can shrink to 32 px (1280 × 700, two-question card), and at 360 × 700 with a permission card the page itself scrolls (scrollHeight 846, composer bottom at 701 px); the "New messages" pill overlaps the Waiting chip at 360. `session-page.md` says the docked card keeps 60% max height and the page never scrolls sideways at 360, but sets no minimum for the log. Options: **A** (recommended, assumed in T16.22) the log keeps at least 6rem (about 3 lines); the dock shrinks below `min(60vh, 520px)` first (body scrolls, footer pinned), header and composer never shrink, the page is held to the viewport; the pill moves clear of the chip; **B** a different minimum or rule from the designer (for example a percentage); **C** keep as built (the page scrolls at small heights).
- Status: not sent (ux-designer not reachable 2026-11-24 and 2026-11-25); the main thread ran the ux-designer on it 2026-11-25.

### TR-044 answer (ux-designer, 2026-11-25, 855a25a)
- Item 1 **pinned footer: yes, built differently** from option A. A docked card is three blocks: heading (`.cc-prompt__head`), a scrolling middle (`.cc-prompt__scroll`) and a foot (`.cc-prompt__foot`) that never scrolls. The foot is a normal flex block (`flex: none`), not `position: sticky`, so no scroll padding is needed and a focused control is never hidden (WCAG 2.4.11). PermissionCard: the "Always allow" rule line moved **above** the buttons; the note link moved into the scrolling middle. Tab order heading, command or diff, note link, Allow once, Always allow, Deny. The middle has no tabindex (Chromium 130+ / Electron 33+ makes it focusable; fallback in `handoff/v2/open-items.md` item 30; the app ships Electron 45.2.3).
- Item 2 **floors**: tokens `session-log-min` 6rem and `dock-min` 15rem (20rem under 480 px). Header and composer never shrink, the log keeps its floor, the dock gives way first; with several cards the dock scrolls. The "New messages" pill moves to the right edge, clear of the status line, while the log is under 12rem. The "page does not scroll at 360 × 700" assumption is **not reachable** (about 230 px of page scroll; the page scrolls up and down, never sideways). Measured: 1280 × 700 log 96 px with no page scroll; 800 × 600 about 55 px.
- Raised: DQ-020 (360 px page may scroll with a card waiting, assumed A) and DQ-021 (no auto-scroll to a card on a too-small window, assumed A), both non-blocking for Juan; CR-V2-10 to the product owner (not sent).
- Landed: T16.22 rewritten 2026-11-25 (BUG-111 folded in). **Closed.**

## TR-045 · Copy for a refused terminal copy: C-TERM-6 (to the product owner) · status: not sent
- Date: 2026-11-25. Source: T17.02 code review CR17.02-03 and its ruling (merged into v2, a02f2e9).
- What ships: when the clipboard write is refused after Ctrl+Shift+C or the Copy selection button, the terminal shows the warning toast "Couldn't copy the selection." (`toast({ tone: 'warning', text })`, role alert). It is the only feedback on that failure, so it cannot be silent. The line is not in `product/v2/copy.md`.
- Ask: add it as **C-TERM-6** ("Terminal, copy refused (toast)": "Couldn't copy the selection."), or give your wording; a changed wording becomes a one-line ticket.
- Non-blocking. Architecture §5.6 and T17.02's Scope cite it as "C-TERM-6 proposed".
- Status: not sent (product-owner not reachable 2026-11-25; still not sent after the designer run); the main thread relays it with TR-043, TR-046, CR-V2-09 and CR-V2-10.

## TR-046 · Record Juan's DQ-015 decision: Quit and stop Claude always asks (to the product owner; ux-designer for the record) · status: not sent
- Date: 2026-11-25. Source: Juan's decision on DQ-015 (Orca's way), relayed by the main thread; CR20.06-01 (T20.06 code review).
- Ask (product owner): `product/v2/flows/background-helper.md` §4a "Nothing working or waiting": replace "no dialog; the helper stops and the app quits at once" with "the confirm still shows, with the body "No Claude sessions are working. Command Center quits and stops the background helper."" (the always-ask text already in its note); AC 17 becomes "then the confirm shows with that body; Cancel keeps the app running; Stop and quit quits within 5 s with no helper left"; add the n = 0 body to C-HLP-18 in `product/v2/copy.md`; drop DQ-015 from the "Assumed, pending Juan" header line; record it in `product/decisions.md`.
- Ask (ux-designer, record only): `handoff/v2/screens/tray-and-quit.md` "Nothing working or waiting" and `handoff/v2/open-items.md` item 17 now say always ask (the n = 0 dialog is already drawn as the third dialog in "App · Tray and quit" section 4); close DQ-015 in `design/open-questions.md` as Juan's (the designer's option B).
- Why: Juan's decision; T20.06 is being fixed to always ask now (Scope, AC 3, AC 7 updated 2026-11-25), so the product and design records should match. No code waits on this.
- Status: not sent (product-owner and ux-designer not reached from this run); the main thread relays it with TR-043, TR-045, CR-V2-09 and CR-V2-10.

## CR-V2-09 resend (ux-designer to the product owner; recorded here for relay) · status: not sent
- Date: designer 2026-11-21 (first send), resend 2026-11-25 (855a25a, `design/review/po-requests.md`). Finding F-122.
- Ask: the Composer's edit box is named "Edit paused message" / "Edit queued message" but its visible caption is "Editing message" (C-CHAT-28), so the name does not contain the visible words (WCAG 2.5.3). The first proposal ("Editing paused message") does not fix it. Options: **(a, recommended)** keep the names and change the visible caption to "Edit paused message" / "Edit queued message" (the caption equals the name; the tag already says the kind); (b) keep the caption and name the box "Editing message: paused" / "Editing message: queued".
- Effect on the plan: T16.15 ships today's wording; either answer is a one-line change in Composer (a follow-up ticket or folded into T16.17 if it is still open).
- Status: not sent (product-owner not reachable); the main thread relays it.

## CR-V2-10 (ux-designer to the product owner; recorded here for relay) · status: not sent
- Date: 2026-11-25 (855a25a, `design/review/po-requests.md`). Finding F-135; TR-044.
- Ask: `product/v2/screens/session-view.md` "Parts, in order of importance" item 1, after "scrolls inside when taller": "Only the middle of a card scrolls: its heading and its footer (the rule and the buttons, or Send answers and its reason) stay in view. The conversation never shrinks below about three lines (6rem). On a window too short for both, the page scrolls up and down, never sideways, instead of hiding the card or the message box." Keep AC 12 and add **AC 12a**: "Given a permission card with a long diff on a 1280 x 700 window, then the conversation is at least 96 px tall, the card's heading and Allow once are both visible, and the page does not scroll; given 360 x 700 with the same card, then the page may scroll up and down, the card's buttons are never cut off, and nothing scrolls sideways."
- Effect on the plan: T16.22 already builds this (AC 6, AC 8). The 360 px trade-off is Juan's DQ-020 (assumed A).
- Status: not sent (product-owner not reachable); the main thread relays it.

## TR-047 · Should the desktop sidebar stick so its footer is always in view? (to the ux-designer) · status: answered 2026-12-13 (accepted; `handoff/orca-look/README.md`; built in T23.06)
- Date: 2026-12-06. Source: BUG-127 (T20.07 QA); Juan's triage 2026-12-06: fix it, the ux-designer confirms the sticky behaviour first. Ticket T20.15 is `blocked` on this answer.
- Problem: at 1280 x 800 on a tall page the sidebar is as tall as the page (`.cc-shell__side` in `src/ds/styles/cc.css`, not sticky; nav 1166 px), so Settings, "Claude CLI connected" and "Background helper: n working" are seen only after scrolling the whole page. Evidence: `dashboards-wt\T20.07\command-center\test-results\qa\T20.07\02-two-working-light.png`, `05-two-working-dark.png`.
- Proposal (tech lead; also Orca's way, its sidebar is full window height with the footer pinned): at 768 px and wider the sidebar is `position: sticky; top: 0; height: 100dvh`; its nav list scrolls inside it when taller than the window; the footer (Settings and the status lines) stays pinned at the bottom under the existing rule; the main column scrolls with the page as today. Under 768 px nothing changes (top bar and overlay sidebar).
- Ask: (a) accept the proposal; (b) sticky, but the whole sidebar scrolls as one (footer at the end of its own scroll); (c) another rule. Also: whether the inner nav scroll needs a visible edge or shadow, and the scroll-into-view rule for a keyboard user tabbing to a nav item hidden in the inner scroll. Reply Accepted (with the rule) or Rejected.
- Effect on the plan: T20.15 Scope and AC are written for (a) and are rewritten for (b) or (c); then T20.15 goes to `todo`.
- Status: not sent (ux-designer not reachable from this run, SendMessage failed 2026-12-06); the main thread relays it with TR-043, TR-045, TR-046, CR-V2-09 and CR-V2-10.

## TR-048 · Copy and rules for Claude accounts per project, with usage limits (to the product owner) · status: not sent, ready for the main thread to relay (2026-12-13)
- Date: 2026-12-13. Source: Juan's question (multiple Claude accounts like Orca) and his rule the same day: a Claude account per project, set in the project's settings, falling back to a global default; tasks and sessions inherit it. Plan: `epics/E21-claude-accounts/README.md`, ADR-022 (proposed), TQ-026 to TQ-034.
- Scope approved by Juan 2026-12-13: TQ-026 = B (build now), TQ-027 to TQ-033 as recommended, TQ-034 = B (usage limits per account, like Orca). Then TQ-035 = C, TQ-036 = A, TQ-037 = C, TQ-038 = C (`open-questions.md`). The v2 release waits for E21, so these answers gate the release.
- Ask (C-ACC-* copy and product rules):
  1. Settings → Accounts card: title, System default row (email; "Signed in" when unreadable), account rows (label, email, organisation, Signed in / Signed out / Can't tell), Add account, Rename, Sign in again, Remove, "Default for new projects and general sessions".
  2. Sign-in dialog: modes (Open browser, Copy link, Paste code) and the states waiting, done, duplicate (names the existing account), failed, timed out (10 minutes), cancelled.
  3. Remove: confirm text; refused while sessions on it work or wait (lists them); result naming the projects that now follow the default.
  4. Project Context: "Claude account" row, "Default (‹name›)", the signed-out warning with Sign in again, "Now follows the default" after a removal.
  5. Board header label, card badge (only when a session's account differs from the project's), session header, session lists, the new-session page's "Runs on ‹account›" with its source, the disabled Start reason, the composer's signed-out message.
  6. Rules now decided by Juan (no change needed, for the record): no per-task account, sessions keep their account, signed out blocks, general sessions use the default. Still the product owner's call: "nothing shown while only System default exists".
  7. **Usage limits** (TQ-034 = B; TQ-037 = C, Orca's set and display): the `5h` and `wk` labels with percent used, "resets in ‹duration›", "as of ‹time›" for a value older than 30 minutes, "Usage unavailable" with its reasons (no subscription login; login rejected, "run Claude on this account to refresh it"; network), Refresh, the extra-usage spend line (credits used of the monthly limit, in its currency), the compact chip next to an account label (Orca-style headline: the tightest window, "Work · wk 61%" is the placeholder), and the new-session warning at 100 % (Start stays enabled). For the record (TQ-035 = C): usage is fetched with the account's login token held in memory only. The **warning threshold** (plan placeholder 80 %) and whether a limit reached should also show on Home are product calls.
- Effect: T21.06, T21.07, T21.08 and T21.13 cannot start until this and TR-049 are answered. *2026-12-13: TR-049 answered; the tickets may start with the designer's placeholders (marked in `handoff/orca-look/accounts.md`) and swap in C-ACC IDs when this lands.*
- Status: not sent; ready for the main thread to relay (Juan's scope answers in, 2026-12-13).

## TR-049 · Design for Claude accounts per project, with usage limits (to the ux-designer) · status: answered 2026-12-13 (`handoff/orca-look/accounts.md`, in Orca's look)
- Date: 2026-12-13. Source and plan as TR-048.
- Ask: (a) the Settings → Accounts card and its rows at 1280 px and 360 px; (b) the sign-in dialog and its states (built on the DS Dialog, as QuitAndStopDialog); (c) the project Context page's account row and warning (in `ProjectCard`); (d) the account label on the board header, the card badge (a DS Badge or Tag variant; it must not touch the card's drag handle), the session header, session lists and the new-session page; (e) the disabled Start with its reason; (f) **usage meters** (TQ-034 = B; TQ-037 = C: as Orca shows them, `5h` and `wk`, percent used, reset duration, the spend line; Orca references `src/renderer/src/components/settings/accounts/account-card-usage.tsx`, `status-bar/usage/ApiSpendChip.tsx`): two meters per account row on Settings → Accounts with percent text and reset time, the warning and limit-reached styles (never colour alone), stale and unavailable states, a Refresh button for the card, and a compact usage chip next to the account label in the board header, session header, session lists and new-session page (not on card badges); `role="meter"` or the DS progress pattern. Tech lead's proposal: nothing account-related is drawn while only System default exists; the badge is text, never colour alone.
- Orca's way for reference: Orca has one account picker for the whole app (no per-project badge) and shows usage in its status bar.
- Effect: T21.06, T21.07, T21.08 and T21.13 wait on it.
- Status: not sent; ready for the main thread to relay (Juan's scope answers in, 2026-12-13).

## TR-050 · (number reserved; not used: the designer's Orca-look mapping arrived before it was sent)

## TR-051 · Chat parity: C-… IDs for new strings, and two placements (to the product owner) · status: not sent
- Date: 2026-12-13. Source: chat-parity plan (E22 to E26), `product/chat-parity/README.md` "Rules for every item" ("New strings get a C-… ID in `../v2/copy.md` when the ticket is cut").
- Ask:
  1. The tickets name Orca's `en.json` keys as the copy source (after Q-089 substitutions, ADR-023 decision 6). Add C-… IDs in `product/v2/copy.md` for the strings each E22 to E26 ticket shows, at your pace; tickets do not wait for it.
  2. **CP-30 placement:** product says Settings → Claude; the designer's Settings layout (DQ-022 A) has a Chat section with Behavior rows. T24.11 is planned in Settings → Chat → Behavior (row `chat-hidden-card-kinds`). Confirm or say otherwise (one row moves). This overlaps the designer's CR-V2-12.
  3. **CP-25 vs T16.06 (settled by the tech lead, for the record):** T16.06 stays (mode changes apply at once); the CP-25 row shows only when the SDK refuses the live change (Full access on a process started without the skip flag, or a folder setting that disables it) and the change applies at the next send.
- Effect: none blocking; T24.11 moves one row if (2) differs.
- Status: not sent (product owner not reachable from a tech-lead run); the main thread relays it with CR-V2-11 to CR-V2-13.

