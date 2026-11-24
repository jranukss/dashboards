# ADR-020 · A background helper owns the server, the store and every Claude session, and survives the app quitting
Status: accepted (behaviour: Juan, TQ-012 = B, 2026-11-18; design: tech lead) · 2026-11-18 · Expertise: local runtime, backend, data, AI engineering

## Context
- Juan chose (TQ-012 = B) to keep Claude sessions running after he quits the app, "in a background helper, like Orca's daemon", and asked for the leanest version.
- Whoever runs the sessions must also record their status (Waiting, In review) and hold pending permission prompts, or work done while the app is closed is lost or invisible.
- Orca's daemon (`src/main/daemon/`, read as reference only) solves more: remote hosts, many agents, terminal checkpoints, a socket-ownership protocol hardened by many race fixes.

## Decision
- **One helper per user:** the app's executable run as Node (`ELECTRON_RUN_AS_NODE=1`) on `out/host/main.js`. It hosts the v1 server (`createApp`), the store, the follower, the hooks endpoint, lean `claude -p` calls, chat sessions (SDK), terminals (node-pty), the prompt registry and the owned-process registry.
- **Control pipe:** a Windows named pipe `\\.\pipe\command-center-host-<user>[-<CC_HOST_PIPE>]`, or `<userData>/host.sock` (mode 0600) on macOS. Listening on it is the singleton lock. Messages are NDJSON: `hello` → `{ version, protocol, pid, startedAt, port }` and `stop` → stops every owned tree, then exits. The per-start token for local WebSocket clients is not on the pipe: the helper writes it to `<data>/helper.token` (mode 0600 where modes exist) before it publishes its port, and main reads it there (2026-11-24, below).
- **Start or adopt:** main (holding Electron's single-instance lock) connects. It adopts on a matching `protocol`; otherwise it spawns the helper detached (`detached: true`, `stdio: 'ignore'`, `windowsHide: true`, `unref()`) and waits for `hello` (10 s). "Can't tell" (timeout, `EPERM`) is never treated as "not running".
- **Lifetime:**
  - The app quitting stops nothing.
  - The helper exits by itself after 10 minutes with no window connected and no live Claude process.
  - Stop from Settings → Machine or from the installer.
  - No launch at login. The tray icon (TQ-019 = C, 2026-11-19) is ADR-021: the app process stays in the tray when its window closes.
- **Crashes:** while the app process runs (window open or in the tray, ADR-021), main restarts the helper (at most 3 in 60 s, then an error with the log path). At start, the helper sweeps pids recorded on session records (pid plus start time) and stops live orphans, whose stdio owner is gone. Their sessions become `stopped` and resume on the next message.
- **Versions:**
  - A different `hello.version` restarts an idle helper. A busy one is kept, and a banner offers the restart.
  - The Windows installer and uninstaller run `"Command Center.exe" --stop-helper` before touching files. This holds for the installer (also when it upgrades, since `customInit` runs before the old uninstaller) and for the interactive uninstaller (Apps and features). A **silent** uninstall (`/S`) with a helper running is not supported: electron-builder's running-app check runs before `customUnInit` there, force-ends the helper and the uninstall exits -1 with nothing removed. A scripted uninstall runs `--stop-helper` first (2026-11-24, below).
- **Logs:** `data/logs/host.log`, rotated at 1 MB.

## Options considered
- **A (chosen):** one helper that is the whole v1 server. One store writer; prompts and statuses survive quitting; v1 code moves almost unchanged.
- **B:** a helper that owns only sessions and queues events for main to apply on reconnect. Two processes with half the state each, and a replay protocol to get right.
- **C:** Orca's daemon as is. Proven, but its endpoint protocol, per-terminal subprocesses and checkpoints are far more than one user on one machine needs.
- **D:** the app hides to a tray instead of quitting. No second process, but it is not what Juan chose: quitting would still end sessions.

## Consequences
- New epic E20 (lifecycle, crash and orphan recovery, stop and updates, reconnect). E14's shell starts the helper as a child first (T14.02).
- The terminal moves from Electron IPC to a WebSocket on the helper (ADR-015); the folder dialog stays in main behind `window.cc.pickFolder()`.
- R-OS-42 changes: quitting keeps processes; stopping the helper stops them.
- A helper can run unseen. Mitigated by the idle exit, the Machine row and the log.
- Amended 2026-11-19 (product owner, TR-035 answer): only sessions that were working or waiting get a stopped reason and count in the helper number; Stop background helper restarts a fresh helper at once (no stopped state), so the Mac replacement path is Quit and stop Claude (T20.06, Q-063 B assumed); a busy old-version helper is replaced silently once idle. The whole-window failure pages are served by Electron (architecture §2.3, T20.05).
- Amended 2026-11-19 (Juan, TQ-019 = C): a tray icon like Orca's; the Electron app process stays resident in the tray when its window closes, learns attention from the helper over the control pipe and posts OS notifications while the window is closed. See ADR-021. Option D below stays rejected: quitting still keeps the sessions.
- Noted 2026-11-21 (code review CR20.01-02 on T20.01): the control pipe hands the per-start token to whoever opens it, and the Windows default named-pipe DACL may be wider than the current user (the pipe name carries the user only as a label). Acceptable on a single-user machine; T20.03 checks the effective permissions and moves the token to a user-only file if other accounts can open the pipe, and records the result here.
- Recorded 2026-11-24 (T20.03, CR20.01-02 result; tech lead): the effective DACL of a Node `net` named pipe on Windows 11, read with `NamedPipeClientStream.GetAccessControl()`, is `D:(A;;FR;;;WD)(A;;FR;;;AN)(A;;FA;;;SY)(A;;FA;;;BA)(A;;FA;;;<user SID>)`: Everyone and ANONYMOUS LOGON can open it for read, so any local account could read `hello`. Therefore `hello` no longer carries the token (`Hello.token` removed); the token lives in `<data>/helper.token` in the user's own profile, written before the port is published, mode 0600 where the platform has modes. On macOS the socket is `chmod 0600` after `listen`. Accepted residual risk: another local account can still send `stop` on the pipe; that ends the running Claude sessions (marked `helper-stop`, conversations kept) and the app starts a fresh helper. Node cannot set a pipe DACL, and Command Center is a single-user machine's app, so this is accepted for v2; hardening later means requiring the token file's value in `stop` (`--stop-helper` and main run as the user and can read it).
- Recorded 2026-11-24 (T20.03 engineer question; tech lead): no `customCheckAppRunning` macro. Replacing electron-builder's check would make our NSIS script own closing the window, the tray process (ADR-021) and the helper, with its own kill fallback: more risk than the one unsupported path it fixes. Install, upgrade and the interactive uninstall stop the helper gracefully; a silent uninstall with a helper running fails safe (nothing removed, data kept). T19.01 checks the interactive uninstall with Juan; T19.04 documents the scripted order (`--stop-helper`, then `Uninstall Command Center.exe /S`).
