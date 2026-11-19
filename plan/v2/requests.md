# v2 technical change requests (TR-###)

Numbering continues from v1's `plan/requests.md` (TR-001 to TR-034). An agent's answer is not Juan's decision; anything that needs Juan becomes a TQ.

| TR | To | Title | Sent | Answer | Landed in |
| --- | --- | --- | --- | --- | --- |
| TR-035 | product owner | Product rules for in-app Claude sessions (v2) | not sent (product owner unreachable, 2026-11-18) | | E16, E17 (T17.04), E18 |
| TR-036 | ux-designer | Design for the chat view, cards, composer, session header, terminal pane and session lists (v2) | not sent (ux-designer unreachable, 2026-11-18) | | T16.01 to T16.06, T17.02, T17.04 |

## TR-035 · Product rules for in-app Claude sessions
Context: Juan decided (2026-11-18) that v2 runs Claude Code inside the app, with a chat view and a terminal view on the same session, opened from a task, a project or a general conversation. The tech lead needs these rules before E16 to E18 can be agent-ready. Answer Accepted, Rejected or Needs Juan per item.
1. **Start in Claude:** it opens an in-app chat session in the project folder with the task as the prompt (v1 rule: title, blank line, details). Where it opens: the drawer, a page or a pane (with the designer). What More options contains (recommended: prompt, permission mode, model, opens in Chat / Terminal / Don't open). "In the background" goes to Juan as TQ-013 (recommended: Don't open = an in-app session not shown).
2. **Entry points:** one active session per task (as v1)? Project sessions not tied to a task: where they are listed, and whether one can become a task (R-CL-15 was LATER). General conversations: still per general task, also free-standing, or both?
3. **Status for in-app sessions:** a pending permission or question card = Waiting for you. A finished turn whose last text asks a question (v1 R-CL-23: a `?` in the last 300 characters): Waiting for you or In review? (built as Waiting, like v1).
4. **Copy:** the toast and OS notification for a permission request ("Claude wants to run a command in ‹task›"?) and for a question card; the history line and card text while a permission is pending ("Allow Bash?" as built); the confirm when switching chat ⇄ terminal while Claude works; the quit dialog if Juan picks TQ-012 C; "Claude Code ‹version› is older than this app needs (‹min›). Update Claude Code."; "Stopped because Command Center closed"; the data-folder line "Copied from ‹path› on ‹date›"; "Desktop launch cancelled: Command Center now runs Claude itself" (if TQ-009 A).
5. **Permission modes and model:** which modes a session offers (Juan: TQ-016; recommended Ask, Accept edits, Auto, Plan), the default per session (the project's v1 permission mode), and whether each session can pick its model (default: the Settings model).

## TR-036 · Design for the v2 Claude views
Context: as TR-035. New UI must use our design system; the tech lead will not invent it. Needed in the design system (components, README, `index.d.ts`), the canvas and `handoff/` (screens, components.md, traceability), at 1440 and 360, light and dark, with keyboard paths and accessible names. Answer Accepted with the design system version, or the designer's alternative.
1. **Where a session lives:** inside the task drawer (wider?), a full page (`/sessions/:id`), or a pane beside the board; and the same for project and general sessions.
2. **Chat view:** Juan's message; Claude's streaming text (markdown, code blocks, long words per TR-023); tool activity rows (grouped, expandable, using v1's activity wording); thinking shown or hidden; the result line (duration and cost, or nothing); the error row with Try again; the "Claude is working" indicator (reduced motion); the divider before a resumed session's history; queued messages.
3. **Permission card:** tool name and a summary (command, file path, Edit diff?), Allow once, Always allow (only when Claude offers a rule), Deny with an optional note, answered and cancelled states.
4. **Question card:** 1 to 4 questions, 2 to 4 options each with a description, single and multi-select, an "Other" free-text answer, Submit (disabled with the reason until each question has an answer, TR-024 pattern), answered state.
5. **Composer:** multi-line input, Send, Stop, permission-mode pill, model pill, disabled-with-a-reason states (TR-024), and how a message queued during a turn looks.
6. **Session header:** title (editable), the task or project it belongs to, status, the Chat | Terminal switch, a menu (Stop, Reveal folder, Close).
7. **Terminal pane:** frame; xterm colours from tokens (background, foreground, cursor, selection and the 16 ANSI colours) in light and dark; font (Geist Mono?); how keyboard focus leaves the terminal (Claude Code uses Escape and many Ctrl keys, so WCAG 2.1.2 needs a documented key); copy and paste hint; the "Claude exited" state with Start again.
8. **Lists and existing screens:** the project's session list, the general conversations entry (sidebar item?), and any change to TaskCard, the drawer, Home's Waiting list and AttentionPanel rows for permission requests.
