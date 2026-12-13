# Usage, MCP and session: partial and missing features

Same rules as `transcript.md`. Paths under `native-chat/`. Accounts and usage come from E21 (ADR-022: one account per project, bound to a session at creation, TQ-029 A; usage from SDK events and the CLI's own fetch, TQ-035 and TQ-036 open).

## Usage and accounts

### CP-74 · Usage-limit card · Must · M
- Match Orca: `usage/NativeChatUsageLimitCard.tsx`, `NativeChatUsageLimitDock.tsx`, `NativeChatUsageLimitRowControls.tsx`, `usageLimitActions.*` ("You can continue at ‹time›.", "Reset time unknown.", Show details, Copy error).
- Deltas: docked above the box while the chat is stopped on its limit (Orca), in place of our C-CHAT-7 row; C-CHAT-7's words stay on the card except "It doesn't retry on its own", which Q-082 B makes untrue (`../v2/copy.md`); Q-069 C still pauses the queue. Reset time from the session account's usage (E21); "Reset time unknown." when E21 has none.
- AC 1. Given a turn ends on a usage limit, then the card shows the reset time and the queue turns Paused.
- AC 2. Given the chat resumes, then the card fades and its live region says so once.

### CP-75 · Auto-continue at reset · Should · M (Q-082 B)
- Match Orca: `usage/NativeChatUsageLimitActions.tsx` ("Command Center will continue this chat at ‹time›", "Don't continue at ‹time›", "Won't continue automatically", "Auto-continue settings…") and Orca's setting.
- Deltas: **reverses** "Command Center never sends at a time of its own choosing" (`../v2/screens/session-view.md`, written from Q-069 C; Q-082 B, Juan, 2026-12-13). On by default. What is sent is Orca's continue prompt, not Juan's paused messages. The continue turn is not one Juan started, so it does not lift the pause (Q-070 A): paused messages stay Paused, as option B of Q-082 said. Never on an archived project's session. The setting sits in Settings (placement: designer).
- AC 1. Given a chat stopped on a usage limit and auto-continue is on, then the card says when Command Center will continue it, and at that time it sends Orca's continue prompt once.
- AC 2. When Juan presses "Don't continue at ‹time›", then nothing is sent and the card says "Won't continue automatically".
- AC 3. Given auto-continue is off in Settings, then the card says only "You can continue at ‹time›."
- AC 4. Given paused messages, then the auto-continue does not send them and they stay Paused.
- AC 5. Given the reset time is unknown, then nothing is sent automatically ("Reset time unknown.").

### CP-76 · Switch account on a limit · Should · L (Q-083 B)
- Match Orca: `messages/reasoning/NativeChatSwitchingAccountsLine.tsx`, `usage/NativeChatUsageLimitActions.tsx` ("Switch account", "Add account…", "Moved to ‹account›").
- Deltas: by hand only (Orca's button), never automatic. **Reverses TQ-029 A** (a session's account is fixed at creation) for this action (Q-083 B, Juan, 2026-12-13): the session's account is rewritten to the picked one and its conversation is copied into that account's home (ADR-022 gives each account its own `sessions/`); the copy in the old home stays. The project's account and other sessions do not change. "Add account…" opens Settings → Accounts (E21).
- AC 1. When Juan picks Switch account and an account, then this session moves to it, "Moved to ‹account›" shows in the transcript and the next turn runs on that account.
- AC 2. Given the copy fails, then the session stays on its account with Orca's message and nothing else changes.
- AC 3. Given a signed-out account, then it is listed but cannot be picked.
- AC 4. Switching one session never changes the project's account or any other session's.

### CP-77 · `/usage` · Should · M
- Match Orca: `usage/NativeChatAccountUsageDialog.tsx`, `NativeChatAccountUsageCard.tsx` ("Account used by this chat", Retry).
- Deltas: Claude's five-hour and seven-day windows from E21's usage model (`plan/v2/adr/ADR-022` §10); Orca's Codex reset credits are not used. "Usage unavailable", never 0 %, when unknown (ADR-022).
- AC 1. When Juan sends `/usage`, then the dialog shows this session's account and its windows with reset times.
- AC 2. Given usage cannot be read, then "Usage unavailable" with Retry shows.

### CP-78 · Continue after an interruption · Should · S
- Match Orca: `usage/NativeChatInterruptedContinue.tsx` ("Continue", "Continue, and the agent first checks whether its last step finished.").
- AC 1. Given a turn was cut (helper restart, limit), then Continue on its row sends Orca's continue prompt as Juan's message; it is a turn Juan starts, so it lifts a pause (Q-070 A).

## MCP

### CP-79 · `/mcp` tray · Should · L
- Match Orca: `mcp/NativeChatMcpTray.tsx`, `NativeChatMcpServerRow.tsx`, `NativeChatMcpTrayFailure.tsx`, `mcp.*` copy; sign-in opens in the system browser.
- AC 1. When Juan sends `/mcp`, then the tray lists the session's MCP servers with their state ("‹n› connected", "‹n› needs sign-in", "‹n› failed"), Reconnect and Use ‹name›.
- AC 2. Given the list cannot be read, then "Couldn't load" with Retry shows.

### CP-80 · MCP apps · Could · L
- Match Orca: `mcp-apps/NativeChatMcpApps.tsx`, `NativeChatMcpAppFrame.tsx` (sandboxed, opaque-origin frame), `src/main/claude/structured/mcp-apps/`, `mcpApp.*` copy ("Let the ‹server› app run ‹tool›?", "Send this message from the ‹server› app?", "Don't ask again for this app in this chat").
- AC 1. Given a tool returns an app, then it shows in a frame in the reply; it asks before running a tool or sending a message.
- AC 2. The app's frame never reaches the page, Juan's data folder or other sessions.

## Session and pane

### CP-82 · Not signed in · Must · S
- Match Orca: `host-access/NativeChatSignInRow.tsx` (one line, one button, then what to do next).
- Deltas: the button is E21's Sign in again for the session's account.
- AC 1. Given the session's account is signed out, then the row shows above the box with Sign in again; after sign-in it says the chat is ready.

### CP-83 · Claude Code not installed · Should · S
- Match Orca: `host-access/NativeChatInstallHero.tsx`, `NativeChatInstallStrip.tsx`, `NativeChatInstallTile.tsx`.
- Deltas: the card tells Juan how to install Claude Code (Settings → Machine shows the CLI, R-OS); Command Center does not install it.
- AC 1. Given Claude Code is missing, then a new chat shows the install card where the box will be, and a chat with messages shows the one-line strip; the box below never moves when setup finishes.

### CP-84 · Chat settings: text size and width · Should · S
- Match Orca: `appearance/NativeChatSettingsButton.tsx`, `native-chat-font-size*.ts` (Text size with Increase and Decrease, Width, Reset).
- AC 1. When Juan changes Text size, then every chat's text changes and the setting is kept across restarts. AC 2. Reset returns both to the defaults.

### CP-85 · Copy session ID · Should · S
- Match Orca: `pane/actions/NativeChatProviderSessionIdMenuItem.tsx`.
- Deltas: in our header menu (C-SES-3); Claude's session ID only (no Orca session ID). Orca's Resume in CLI is our Chat ⇄ Terminal switch (have).
- AC 1. When Juan picks Copy session ID, then Claude's session ID is on the clipboard.

### CP-86 · `/resume` and Session History · Should · M
- Match Orca: `NativeChatSurface.tsx` (Session History opened by `/resume`), `resumeCommand.*` ("Replace this chat?", "Resuming ‘‹title›’ here will stop what Claude is doing in this chat.").
- Deltas: Session History lists this project's sessions (or general conversations); in a task session, Replace makes the task follow the resumed conversation, as `/resume` in the terminal already does (sessions.md rule 2; Q-088 A).
- AC 1. When Juan sends `/resume ‹search›`, then Session History opens filtered by the search.

### CP-87 · Automatic title · Should · M
- Match Orca: `src/main/claude/conversation-naming/` (title made by Claude after the first exchange).
- Deltas: only project sessions and general conversations (a task session's title is the task's, sessions.md rule 29); a title Juan typed is never replaced.
- AC 1. Given a new project session, then after Claude's first reply its title becomes Claude's short name for it. AC 2. Given Juan renamed it, then it is never renamed again.
