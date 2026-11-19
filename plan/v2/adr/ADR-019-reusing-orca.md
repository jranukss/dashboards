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
