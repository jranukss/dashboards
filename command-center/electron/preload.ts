/**
 * The only thing the page gets from Electron (architecture §2): `window.cc`. `pickFolder` opens the native folder dialog and `focusWindow` brings the window forward for a notification click (T14.05). `platform` says which
 * modifier the area keys use (Cmd on darwin). `helper` is how the page asks main to restart the background helper (T20.03) or to quit and stop Claude,
 * and `onCommand` how main asks the page to open the confirm for that (T20.06).
 * `startup` exists on the whole-window helper page only (T20.05).
 * The version arrives as a launch argument from windowOptions(), because a sandboxed preload cannot read `app`.
 */
import { contextBridge, ipcRenderer } from 'electron'
import { HELPER_CHANNELS, STARTUP_CHANNELS, WINDOW_CHANNELS } from '../shared/bridge.ts'
import type { AppCommand, CcBridge, HelperUpdate } from '../shared/bridge.ts'

const version = process.argv.find((arg) => arg.startsWith('--cc-version='))?.slice('--cc-version='.length) ?? ''

// Commands that arrive while the page is still loading (the window main just made) wait for the first listener.
const early: AppCommand[] = []
let listener: ((command: AppCommand) => void) | undefined
ipcRenderer.on(HELPER_CHANNELS.command, (_event, command: AppCommand) => (listener ? listener(command) : early.push(command)))

const bridge: CcBridge = {
  version,
  platform: process.platform,
  pickFolder: () => ipcRenderer.invoke(WINDOW_CHANNELS.pickFolder),
  focusWindow: () => ipcRenderer.invoke(WINDOW_CHANNELS.focusWindow),
  helper: {
    restart: () => ipcRenderer.invoke(HELPER_CHANNELS.restart),
    update: () => ipcRenderer.invoke(HELPER_CHANNELS.update),
    onUpdate(listener) {
      const forward = (_event: unknown, update: HelperUpdate) => listener(update)
      ipcRenderer.on(HELPER_CHANNELS.updated, forward)
      return () => void ipcRenderer.removeListener(HELPER_CHANNELS.updated, forward)
    },
    takeRestarted: () => ipcRenderer.invoke(HELPER_CHANNELS.restarted),
    quitAndStop: () => ipcRenderer.invoke(HELPER_CHANNELS.quitAndStop),
    cancelQuitAndStop: () => ipcRenderer.invoke(HELPER_CHANNELS.cancelQuitAndStop),
  },
  onCommand(next) {
    listener = next
    for (const command of early.splice(0)) next(command)
    return () => {
      if (listener === next) listener = undefined
    }
  },
}

// The startup page is a file of the app (T20.05); the helper's page is http. Main checks the sender of each call again.
// (The electron tsconfig has no DOM types: `location` is read from the global.)
if ((globalThis as { location?: { protocol: string } }).location?.protocol === 'file:') {
  bridge.startup = {
    info: () => ipcRenderer.invoke(STARTUP_CHANNELS.info),
    retry: () => ipcRenderer.invoke(STARTUP_CHANNELS.retry),
    copyLogPath: () => ipcRenderer.invoke(STARTUP_CHANNELS.copyLogPath),
  }
}

contextBridge.exposeInMainWorld('cc', bridge)
