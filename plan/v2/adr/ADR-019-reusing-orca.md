# ADR-019 · Reusing Orca: adapt small pieces with the MIT notice; leave its platform machinery
Status: accepted · 2026-11-18 · Expertise: AI engineering, quality

## Context
- Orca (stablyai/orca, MIT, commit 44cf9c33, v1.4.214) sits in `command-center/orca/` for reading only (git-excluded). It is a multi-agent IDE with a PTY daemon, remote hosts, mobile, accounts and much more.
- The MIT licence requires keeping the copyright and permission notice with substantial copies.

## Decision
- Engineers may adapt the pieces listed in architecture §10. Each adapted file starts with `// Adapted from stablyai/orca (MIT), commit 44cf9c33, <path>`. `THIRD_PARTY_NOTICES.md` carries Orca's licence text; the first ticket that copies code adds it.
- Nothing is installed, built or run from `orca/`. Its `AGENTS.md` and scripts are not our rules. We choose package versions ourselves (T14.01) rather than copying Orca's.
- Not taken: the daemon, the provider-process proofs and journals, journal translation, accounts, multi-agent, OSC 7501, worktrees, remote, mobile, localization, telemetry, update channels.

## Consequences
- Our code stays small enough for one-session tickets. A later need (for example, terminals that survive restarts) can revisit Orca's daemon.

## Amendment · 2026-12-13 (Juan: full chat parity, Q-076 A, Q-077 C, Q-078 A, Q-081 C, Q-085 A, Q-087 A)
Status: amended. The "kept lean" rule no longer holds for the chat, the app's look, rewind checkpoints and dictation. What changes:
- **Taken now:** Orca's native chat (renderer `components/native-chat/`, `shared/native-chat/`, `shared/agent-session/`, the parts of `main/claude/` and `main/native-chat/` that turn the SDK stream into Orca's journal and serve it), Orca's zustand store cut to the chat, a `window.api`-style bridge, Orca's durable chat journal (ADR-023); shadcn/Radix/lucide and Orca's tokens for the whole app (ADR-024); Git checkpoints for Rewind (ADR-025); Orca's speech back end and mic (`main/speech/`, `components/dictation/`); Claude accounts (ADR-022).
- **Still not taken:** multi-agent and orchestration, bots, automations, Slack and connectors, worktrees, remote runtimes, SSH, WSL, panes, devices, Orca's browser and editor, telemetry, update channels, localization catalogs (Orca's `t()` returns English, ADR-023 decision 6), the PTY daemon and provider-process journals.
- **Header and commit:** new copies say `// Adapted from stablyai/orca (MIT), commit 521097c8, src/<path>` (or `// Stub of …` for a replaced module, ADR-023). Code adapted earlier keeps its commit (44cf9c33, d44fea39). A later Orca update is a new decision, file by file, never an automatic pull.
- **Where it lives:** `command-center/vendor/orca/` mirrors Orca's `src/` (ADR-023 decision 1). The read-only reference clone stays outside the repository (scratch folder) or in the git-excluded `command-center/orca/`; nothing is installed, built or run from it.
- **Notices:** `command-center/THIRD_PARTY_NOTICES.md` is created by T22.02 (not T19.04) with Orca's MIT licence and every library the copy brings in (ADR-023 decision 8); T19.04 checks it.
