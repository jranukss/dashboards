# ADR-015 · Terminal view: node-pty in the helper, xterm.js in the renderer over a WebSocket, status from hooks
Status: accepted (approach: Juan, 2026-11-18; details: tech lead) · amended 2026-11-18 after TQ-012 = B (PTYs live in the background helper, ADR-020) · Expertise: backend, frontend, local runtime

## Context
- Juan's decision: a terminal view running the real `claude` CLI in node-pty (ConPTY on Windows) + xterm.js, with status from Claude Code hooks; sessions keep running after the app quits (TQ-012 = B).
- Orca runs PTYs in a daemon (one subprocess per terminal, an endpoint-ownership protocol, checkpoints) so terminals survive app restarts.
- v1 already installs hooks (`SessionStart`, `Stop`, `Notification`, `UserPromptSubmit`) that report `session_id` to `POST /api/hooks`.

## Decision
- node-pty runs inside the helper (ADR-020) on the Electron binary run as Node, so the module built for Electron loads. Terminals survive the app quitting; they end when the helper stops or crashes and come back with `--resume`.
- `claude` is spawned with an argument array (`--session-id` or `--resume`, `--permission-mode`, `--model`) in the session's folder, with the chat view's environment.
- The pane talks to the helper over `ws://127.0.0.1:<port>/api/terminal/:sessionId` (the `ws` package; Host and Origin checked on upgrade). A 1 MB scrollback ring per session replays on reconnect.
- Status: hook events by `session_id`. A prompt means working, a permission notification means Waiting, Stop ends the turn and v1's R-CL-23 rule on the transcript tail picks In review or Waiting. The process exiting means stopped.
- Spike T14.01 fixes the versions: node-pty prebuilt or built for Electron, a stable `@xterm/xterm` rather than Orca's 6.1 beta, and `ws`.

## Options considered
- **A (chosen):** PTYs in our one helper. Survives quitting with one extra process, not one per terminal.
- **B:** Orca's daemon with a PTY subprocess per terminal. Isolates native crashes, at the cost of a protocol and much more code.
- **C:** PTYs in main (the original plan). Terminals end with the app, against TQ-012 = B.

## Consequences
- A crash in the native module takes the helper, and with it every session, down. Sessions resume, and main restarts the helper while the app is open (T20.02).
- Terminal tests run in `npm run e2e:app`, or in the browser harness if node-pty loads in plain Node.
