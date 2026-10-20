# ADR-006 · Claude processes: background runs as tracked children; one helper for lean `claude -p` calls
Status: accepted · 2026-10-19 · Expertise: AI engineering, local runtime (Windows processes)

## Context
- There are background runs (R-CL-3b, R-CL-34, R-CL-40) and four kinds of one-shot calls: the Assistant, the command bar, the calendar and general conversations.
- The POC spawned `claude.exe` by name and killed nothing.
- The 2026-10-16 test: the default context costs about 53K tokens per call, while the lean flags cost about 1.9K.
- CLI 2.1.304 (`claude --help`, 2026-10-19) lists the permission modes `acceptEdits`, `auto`, `bypassPermissions`, `manual`, `dontAsk` and `plan`.

## Decision
- **One spawn path:** `claude/runs.ts` and `claude/cli.ts` both spawn through `host/processes.ts`.
  - The executable comes from `host/locate.ts` (R-OS-3), or from `CC_CLAUDE_BIN`, a `.mjs` stub run with `process.execPath`. Node refuses to spawn `.cmd` files without a shell since CVE-2024-27980.
  - Arguments are arrays, `windowsHide` is set, and the environment comes from `childEnv()` (R-CL-42).
  - Stdout is capped at 8 MB.
- **Background runs:**
  - The command uses `--session-id` (or `--resume` for a reply), `--permission-mode acceptEdits|auto` (per project, Q-045) and `--append-system-prompt <NEEDS INPUT rule>`.
  - The pid is persisted on the task. After a restart, a pid that is still alive is adopted again.
  - Stop runs `taskkill /PID <pid> /T /F`, which also kills the tool subprocesses.
  - A reply while the process is still alive gets 409 "Claude is still working on this session".
- **Helper calls:** `printJson({preset: 'lean' | 'calendar' | 'chat', schema, model, timeoutMs})`.
  - It parses the last JSON line, turns `is_error` into the reason, and kills the process tree on timeout.
  - Every call is logged to `data/logs/claude-calls.jsonl` with `{kind, model, ms, total_cost_usd, usage}`, so token cost can be tracked.
- **Models (TQ-002, Juan chose B on 2026-10-19):** one setting, `settings.assistantModel` (default Opus, R-NB-1), read at each call. It drives the Assistant, the command bar and the calendar refresh. Conversations about general tasks and background runs use the CLI's default model, as in the POC.
- **Cost visibility:** the cost log feeds a 7-day summary in Settings (T12.06; copy per TR-004).

## Options considered
- **`@anthropic-ai/claude-agent-sdk` instead of the CLI.** Juan decided "Claude features use the local `claude -p` CLI, not an API key" (memory), and the POC already proved the CLI path.
- **`process.kill(pid)` on Windows.** It ends only the parent process, so the tool processes Claude started keep running.

## Consequences
- One place to change flags when the CLI changes.
- The calendar is the most frequent caller (60 calls a day), so with Opus selected it is the largest cost. Spike T09.03 measures the cost per model, and the Settings cost line (T12.06) shows Juan the real spend.
