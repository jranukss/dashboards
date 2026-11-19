# ADR-014 · Chat view: the Agent SDK's query() on Juan's installed claude, with our own process spawner
Status: accepted (approach: Juan, 2026-11-18; details: tech lead) · 2026-11-18 · Expertise: AI engineering, backend

## Context
- Juan's decision: Claude Code runs inside the app. The chat view is the default and uses `@anthropic-ai/claude-agent-sdk` `query()`, with `pathToClaudeCodeExecutable` set to the user's `claude` (their own login), streaming input, permission requests through `canUseTool`, questions shown as cards, and Orca-style process ownership.
- SDK docs (2026-11-18): `AskUserQuestion` and tool approvals both reach `canUseTool`. `onUserDialog` is not in the public reference. The SDK bundles a platform `claude` binary unless `pathToClaudeCodeExecutable` is set. SDK 0.3.N tracks CLI 2.1.N.
- Anthropic's legal page allows an end user to sign in to the unmodified Claude Code binary with their own subscription. Apps must not handle Claude credentials (architecture §9).

## Decision
- One `query()` per session in streaming-input mode, with the base options in architecture §5.1. `spawnClaudeCodeProcess` returns a child we own: argument arrays, no shell, tree kill, stop with the helper, orphan sweep. All of it runs in the background helper (ADR-020, amended 2026-11-18 after TQ-012 = B).
- `canUseTool` feeds a per-session prompt registry; `AskUserQuestion` is a question prompt. `onUserDialog` answers `cancelled` with no kinds declared (as Orca does), and is revisited if a needed kind appears.
- The child environment strips v1's parent markers (R-CL-42) and the API-key variables, so the CLI uses Juan's login (pending TQ-017).
- The SDK is pinned to an exact version at or below Juan's installed CLI. Machine warns when the CLI is older. The SDK's bundled binaries are left out of the package.
- Idle chat processes close after 10 minutes and resume on the next send.
- Tests use a fake `query()` behind a `queryImpl` seam (`CC_FAKE_SDK=1`).

## Options considered
- **A (chosen):** SDK + installed CLI + our spawner. Structured messages, documented permission callbacks, Juan's login and settings.
- **B:** drive `claude -p --input-format stream-json` ourselves. No dependency, but we would own the undocumented control protocol (initialize, can_use_tool, interrupt).
- **C:** the SDK's bundled binary. A larger package, and not the CLI Juan updates and signs in to.
- **D:** Orca's full ownership stack (exit-proof ladders, journals). Built for many agents and remote hosts; too heavy here.

## Consequences
- A CLI update can change behaviour. The version warning and T19.03's real check cover it.
- Pending prompts live in the helper: they survive the app quitting, and are lost only if the helper stops or crashes (Claude asks again on resume).
- TQ-017 = A (2026-11-18, main thread's call with the recommendation): API-key variables are stripped.
