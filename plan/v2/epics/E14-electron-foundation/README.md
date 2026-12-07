# E14 · Electron foundation

Status: in progress (2026-12-06: all done except T14.05, in-review, not merged: two hand checks with Juan, the Browse dialog and a real Windows toast click). Pinned versions: `plan/v2/architecture.md` §2.2.

## Goal
Command Center opens as a desktop app on Windows with all of v1 working inside it, served by the v1 server running in a helper process (made long-lived in E20). Its data lives in the app's own folder, hooks work from the app, a Windows package builds, and the host code is ready for macOS.

## What Juan can verify when it is done
- `npm run app` opens a Command Center window showing his boards; drag, the drawer, Weekly sync and the command bar work as in v1.
- The folder picker and Reveal folder use the native dialogs; a second launch focuses the first window.
- `npm run dist:win` produces an installer; the unpacked app starts on fixture data.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T14.01](T14.01-spike-versions-native-modules.md) | Spike: versions, native modules and the detached helper on Windows | T13.05 (waived by Juan) | agent | S | no |
| [T14.02](T14.02-electron-shell.md) | The app opens in an Electron window, served by the v1 server in a helper process | T14.01 | agent | M | no |
| [T14.03](T14.03-electron-e2e-harness.md) | Playwright runs the Electron app on fixture data | T14.02 | agent | S | no |
| [T14.04](T14.04-data-folder-and-v1-import.md) | Data in the app's folder, with a one-time copy of v1's store | T14.02 | agent | S | yes |
| [T14.05](T14.05-native-host-adapters.md) | Native folder dialog, opener and notification click | T14.03 | agent | S | yes |
| [T14.06](T14.06-hooks-under-electron.md) | Claude hooks run through the app's executable | T14.03 | agent | S | yes |
| [T14.07](T14.07-windows-package-smoke.md) | Windows package builds and the unpacked app starts | T14.03 | agent | S | no |
| [T14.08](T14.08-macos-host-readiness.md) | Host code ready for macOS (PATH, process groups, menu, folders) | T14.02 | agent | M | yes |

Revised 2026-11-18 after Juan's answers: TQ-011 = A unblocked T14.04; TQ-012 = B moved the server into a helper process (T14.02), moved the folder dialog behind the preload and dropped quit cleanup (T14.05, now S), and added the helper checks to the spike (T14.01).
