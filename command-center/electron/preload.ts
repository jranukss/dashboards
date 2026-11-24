/**
 * The only thing the page gets from Electron (architecture §2): `window.cc`. `pickFolder` comes in T14.05. `platform` says which
 * modifier the area keys use (Cmd on darwin). `helper` is how the page asks main to restart the background helper (T20.03).
 * The version arrives as a launch argument from windowOptions(), because a sandboxed preload cannot read `app`.
 */
import { contextBridge, ipcRenderer } from 'electron'
import { HELPER_CHANNELS } from '../shared/bridge.ts'
import type { CcBridge, HelperUpdate } from '../shared/bridge.ts'

const version = process.argv.find((arg) => arg.startsWith('--cc-version='))?.slice('--cc-version='.length) ?? ''

const bridge: CcBridge = {
  version,
  platform: process.platform,
  helper: {
    restart: () => ipcRenderer.invoke(HELPER_CHANNELS.restart),
    update: () => ipcRenderer.invoke(HELPER_CHANNELS.update),
    onUpdate(listener) {
      const forward = (_event: unknown, update: HelperUpdate) => listener(update)
      ipcRenderer.on(HELPER_CHANNELS.updated, forward)
      return () => void ipcRenderer.removeListener(HELPER_CHANNELS.updated, forward)
    },
    takeRestarted: () => ipcRenderer.invoke(HELPER_CHANNELS.restarted),
  },
}

contextBridge.exposeInMainWorld('cc', bridge)
