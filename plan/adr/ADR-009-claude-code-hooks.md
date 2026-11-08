# ADR-009 · Claude Code hooks: marked entries, a Node hook script, and an endpoint that needs a token
Status: accepted · 2026-10-19 · amended 2026-11-08 after spike T12.02 · Expertise: AI engineering (Claude Code hooks), security, backend (Git Bash quoting on Windows)

## Context
- Q-042 B: install the hooks automatically on first run. Q-044 A: once removed, they stay removed.
- flows/install-claude-hooks.md fixes three things: the marker `--command-center-hook`, the 1-second limit, and that the token is kept in `data/`.
- R-DATA-2 and R-RUN-2 have written exceptions for this (REQUIREMENTS.md, 2026-10-19).
- **Spike T12.02 (2026-11-08, Claude Code 2.1.319, Windows 11, node 22.12; Evidence in `plan/epics/E12-settings-hooks/T12.02-hooks-spike.md`)** observed:
  - The hook command line is run by **Git Bash** (`SHELL=...\Git\bin\bash.exe`), in the session's `cwd`. `"C:\Program Files\nodejs\node.exe" "C:\...\cc hook spike\probe.mjs" --command-center-hook` (backslash paths, each double-quoted, spaces in both) worked, with `matcher: ""` and `timeout: 10`, appended after the existing pixel-agents and rtk entries.
  - **Claude desktop Code sessions fire user hooks**: `SessionStart` (`source: "startup"`), `UserPromptSubmit` and `Stop`. The payload `session_id` equals the desktop record's `cliSessionId`, and `cwd` equals the record's `cwd` (same backslash form). The record appeared about 4 s before `SessionStart`.
  - Payloads carry many more keys than the six we use: `transcript_path`, `prompt_id`, `permission_mode`, `effort`, `source`, `scratchpad_dir`, `stop_hook_active`, `background_tasks`, `session_crons`, and the conversation text `prompt` (UserPromptSubmit) and `last_assistant_message` (Stop).
  - `Notification` was seen only as `{notification_type: "permission_prompt", message: "Claude needs your permission"}`, from an interactive CLI session. It was **not** observed from a desktop session (that session ran in `auto` mode, so it never asked).
  - An already-running interactive session started firing the hooks as soon as they were added, with no restart.
  - Hooks fire for every Claude session on the machine.
  - The probe ran in 1 to 3 ms; node start-up was **not** timed.

## Decision
- **The script:** Command Center writes `data/hooks/cc-hook.mjs` from a template in `server/claude/hooks/script.ts`.
  - It reads `data/hooks/config.json {port, token}` and the event on stdin.
  - It **picks** only `hook_event_name`, `session_id`, `cwd`, `transcript_path`, `notification_type` and `source` from the payload and POSTs that object, nothing else. `prompt`, `last_assistant_message`, `message` and every other key are dropped in the script, so conversation text never leaves the Claude process, never reaches the server and never reaches a log (R-OS-51).
  - It POSTs to `http://127.0.0.1:<port>/api/hooks` with the `x-cc-hook-token` header and aborts after 700 ms.
  - It prints nothing, catches every error and always exits 0.
  - Its end-to-end time including node start-up is measured in T12.04 (budget: exit within 1 s; target under 300 ms median when the server is down). If it misses the 1 s budget, T12.04 stops and the tech lead opens a question.
- **The hook command:** `"<absolute node.exe>" "<absolute script path>" --command-center-hook`, both paths double-quoted for **Git Bash** (confirmed by T12.02). Inside double quotes bash still expands `$`, backticks and `\` before them, so the installer escapes each `$`, backtick and `\` that precedes one of those (or a closing quote) with a backslash. A path containing `"` or a newline (not possible on Windows, possible elsewhere) is refused with the existing "isn't writable" reason path, never written. T12.03 tests this by running the built command through `bash -c` when Git Bash is present.
- **The installer:**
  - Parses `settings.json` with `JSON.parse`, keeping the key order.
  - Detects the indent from the first indented line and writes the file back with it, so formatting is kept "where possible".
  - Appends to each event's list with `matcher: ""` and `timeout: 10`, after any existing entries.
  - Backs up the original first, writes through a temp file and a rename, and abandons the write if the mtime changed in between.
  - Records the result in `meta.hooks`.
- **The endpoint:**
  - Compares the token with `timingSafeEqual` and caps the body at 64 KB.
  - **Picks fields, never rejects unknown keys:** reads `hook_event_name` and `session_id` (required strings, else 400), `cwd`, `transcript_path`, `notification_type`, `source` (optional strings), and ignores everything else. A strict schema would 400 every real event if the script and Claude disagree. It never logs payload contents, only the event name and a short session id prefix.
  - **Tolerates any session:** events for sessions with no task (Juan's own terminal, other projects, Command Center's own helper calls) are accepted with 204 and only nudge the follower.
  - **Any event can be the first one:** the first event of any type (`UserPromptSubmit`, `Stop`, `Notification`) for a session the server never saw start is treated as that session's start for linking and `lastEventAt`; after a removal, a running session's events simply stop.
  - **Linking:** a hook event never links a task by folder alone. It triggers the follower at once, which re-reads the desktop records; a pending launch links only to a record whose `cliSessionId` equals the event's `session_id` (folders compared with `sameFolder`, which ignores case and slash direction on Windows). If the record is not there yet, the follower retries 4 times at 250 ms, then polling takes over. This keeps a terminal session Juan opens in the same folder from taking a pending desktop launch.
  - **Waiting:** only `Notification` with `notification_type === "permission_prompt"` sets "Approve the step in Claude" at once. Other notification types only nudge the follower. Desktop sessions in a mode that asks are expected to send the same event, unverified until T12.04 QA (or T13.04) runs one with Juan; until then the 45 s stall rule stays as the fallback.
  - Keeps the event in memory (last 200, no payload text). It never writes tasks.
- **Port changes:** the next start rewrites `config.json`. The marked entries stay the same, because they don't contain the port.

## Options considered
- **Putting the token in the hook command.** The flow forbids it: the secret must never be in Claude's settings file.
- **A PowerShell or `curl` hook.** PowerShell takes over 300 ms to start, and quoting `curl` on Windows is fragile. `node` is always there, because it runs Command Center.
- **Forwarding the whole payload and filtering on the server** (rejected 2026-11-08): it ships conversation text (`prompt`, `last_assistant_message`) over HTTP and risks it in logs; it also makes the 64 KB cap reject long turns.
- **Linking on the hook's folder alone** (rejected 2026-11-08): a terminal session in the same folder would take the desktop launch. The record arrives before `SessionStart`, so waiting for it costs almost nothing.
- **Rejecting paths with `$` or backticks instead of escaping** (rejected): it would need new error copy for a legal Windows path.

## Consequences
- The hooks run for every Claude session on the machine, Command Center's own helper calls included. The script is one HTTP POST, and it fails fast when Command Center isn't running.
- Installing or removing the hooks takes effect in sessions that are already running, not only new ones (flow step 4 says otherwise; TR-027 asks the product owner to reword it).
- The desktop permission event stays unverified until a non-`auto` desktop session is run with Juan.
