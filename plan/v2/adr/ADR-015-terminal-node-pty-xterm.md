# ADR-015 · Terminal view: node-pty in the main process, xterm.js in the renderer, status from hooks
Status: accepted (approach: Juan, 2026-11-18; details: tech lead) · 2026-11-18 · Expertise: backend, frontend, local runtime

## Context
- Juan's decision: a terminal view running the real `claude` CLI in node-pty (ConPTY on Windows) + xterm.js, with status from Claude Code hooks.
- Orca runs PTYs in a separate daemon so terminals survive app restarts. That adds a protocol, a process host and lifecycle proofs.
- v1 already installs hooks (`SessionStart`, `Stop`, `Notification`, `UserPromptSubmit`) that report `session_id` to `POST /api/hooks`.

## Decision
- node-pty runs in the main process. No daemon: terminals end when the app quits (TQ-012 A) and come back with `--resume`.
- `claude` is spawned with an argument array (`--session-id` or `--resume`, `--permission-mode`, `--model`) in the session's folder, with the chat view's environment.
- A 1 MB scrollback ring per session lets a remounted pane re-attach.
- Status: hook events by `session_id`. A prompt means working, a permission notification means Waiting, Stop ends the turn and v1's R-CL-23 rule on the transcript tail picks In review or Waiting. The process exiting means stopped.
- Spike T14.01 fixes the versions: node-pty prebuilt or built for Electron, and a stable `@xterm/xterm` rather than Orca's 6.1 beta.

## Options considered
- **A (chosen):** PTY in main. Simple, and enough for one user.
- **B:** a PTY daemon (Orca). Sessions survive restarts, at the cost of a second process and a protocol.
- **C:** keep opening an external terminal (v1's wt.exe). Not "inside the app".

## Consequences
- A crash in the native module can take main down. The spike checks stability, and Claude sessions resume.
- Terminal tests run under Playwright `_electron` with the stub `claude`.
