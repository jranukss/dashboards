# v2 technical change requests (TR-###)

Numbering continues from v1's `plan/requests.md` (TR-001 to TR-034). An agent's answer is not Juan's decision; anything that needs Juan becomes a TQ.

| TR | To | Title | Sent | Answer | Landed in |
| --- | --- | --- | --- | --- | --- |
| TR-035 | product owner | Product rules for in-app Claude sessions and the background helper (v2) | not sent by the tech lead (unreachable, 2026-11-18); text updated 2026-11-18 with Juan's TQ answers for the main thread to relay | | E16, E17 (T17.04), E18, E20 |
| TR-036 | ux-designer | Design for the chat view, cards, composer, session header, terminal pane, session lists and the helper's Settings row (v2) | not sent by the tech lead (unreachable, 2026-11-18); text updated 2026-11-18 with Juan's TQ answers for the main thread to relay | | T16.01 to T16.06, T17.02, T17.04, T20.02, T20.03 |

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
