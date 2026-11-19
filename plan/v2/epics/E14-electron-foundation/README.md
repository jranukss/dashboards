# E14 · Electron foundation

Status: todo (starts after v1's T13.05 is done)

## Goal
Command Center opens as a desktop app on Windows with all of v1 working inside it, its data in the app's own folder, hooks working from the app, a Windows package that builds, and the host code ready for macOS.

## What Juan can verify when it is done
- `npm run app` opens a Command Center window showing his boards; drag, the drawer, Weekly sync and the command bar work as in v1.
- The folder picker and Reveal folder use the native dialogs; a second launch focuses the first window.
- `npm run dist:win` produces an installer; the unpacked app starts on fixture data.

## Tickets, in order

| Ticket | Title | Depends on | Mode | Size | Parallel |
| --- | --- | --- | --- | --- | --- |
| [T14.01](T14.01-spike-versions-native-modules.md) | Spike: Electron, electron-vite, node-pty, xterm and SDK versions on Windows | T13.05 | agent | S | no |
| [T14.02](T14.02-electron-shell.md) | The app opens in an Electron window with the v1 server in main | T14.01 | agent | M | no |
| [T14.03](T14.03-electron-e2e-harness.md) | Playwright runs the Electron app on fixture data | T14.02 | agent | S | no |
| [T14.04](T14.04-data-folder-and-v1-import.md) | Data in the app's folder, with a one-time copy of v1's store | T14.02, TQ-011 | agent | S | yes |
| [T14.05](T14.05-native-host-adapters.md) | Native folder dialog, opener, notification click and quit cleanup | T14.03 | agent | M | yes |
| [T14.06](T14.06-hooks-under-electron.md) | Claude hooks run through the app's executable | T14.03 | agent | S | yes |
| [T14.07](T14.07-windows-package-smoke.md) | Windows package builds and the unpacked app starts | T14.03 | agent | S | no |
| [T14.08](T14.08-macos-host-readiness.md) | Host code ready for macOS (PATH, process groups, menu, folders) | T14.02 | agent | M | yes |
