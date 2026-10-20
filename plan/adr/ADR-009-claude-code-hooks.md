# ADR-009 · Claude Code hooks: marked entries, a Node hook script, and an endpoint that needs a token
Status: accepted · 2026-10-19 · Expertise: AI engineering (Claude Code hooks), security

## Context
- Q-042 B: install the hooks automatically on first run. Q-044 A: once removed, they stay removed.
- flows/install-claude-hooks.md fixes three things: the marker `--command-center-hook`, the 1-second limit, and that the token is kept in `data/`.
- R-DATA-2 and R-RUN-2 have written exceptions for this (REQUIREMENTS.md, 2026-10-19).

## Decision
- **The script:** Command Center writes `data/hooks/cc-hook.mjs` from a template in `server/claude/hooks/script.ts`.
  - It reads `data/hooks/config.json {port, token}` and the event on stdin.
  - It POSTs to `http://127.0.0.1:<port>/api/hooks` with the `x-cc-hook-token` header and aborts after 700 ms.
  - It prints nothing, catches every error and always exits 0.
- **The hook command:** `"<absolute node.exe>" "<absolute script path>" --command-center-hook`, with both paths quoted for the shell Claude Code uses on Windows. Spike T12.02 confirms the quoting before the installer ships.
- **The installer:**
  - Parses `settings.json` with `JSON.parse`, keeping the key order.
  - Detects the indent from the first indented line and writes the file back with it, so formatting is kept "where possible".
  - Backs up the original first, writes through a temp file and a rename, and abandons the write if the mtime changed in between.
  - Records the result in `meta.hooks`.
- **The endpoint:**
  - Compares the token with `timingSafeEqual` and caps the body at 64 KB.
  - Accepts only `{hook_event_name, session_id, cwd, transcript_path?, message?, notification_type?}`.
  - Nudges the follower and keeps the event in memory. It never writes tasks.
- **Port changes:** the next start rewrites `config.json`. The marked entries stay the same, because they don't contain the port.

## Options considered
- **Putting the token in the hook command.** The flow forbids it: the secret must never be in Claude's settings file.
- **A PowerShell or `curl` hook.** PowerShell takes over 300 ms to start, and quoting `curl` on Windows is fragile. `node` is always there, because it runs Command Center.

## Consequences
- The hooks run for every Claude session on the machine, Command Center's own helper calls included. The script is one HTTP POST, and it fails fast when Command Center isn't running.
