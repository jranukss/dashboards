/**
 * The only thing the page gets from Electron (architecture §2): `window.cc`.
 * The version arrives as a launch argument from windowOptions(), because a sandboxed preload cannot read `app`.
 */
import { contextBridge, ipcRenderer } from 'electron'

const version = process.argv.find((arg) => arg.startsWith('--cc-version='))?.slice('--cc-version='.length) ?? ''

contextBridge.exposeInMainWorld('cc', {
  version,
  /** The native folder dialog (T14.05): the chosen path, or `{ cancelled: true }`. */
  pickFolder: (): Promise<{ path: string } | { cancelled: true }> => ipcRenderer.invoke('cc:pick-folder'),
  /** Brings the window forward, restoring it when minimised: what a click on a Claude notification needs (T14.05). */
  focusWindow: (): Promise<void> => ipcRenderer.invoke('cc:focus-window'),
})
