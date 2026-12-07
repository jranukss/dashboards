/**
 * Bringing the window forward for a notification click. The page's own `window.focus()` does not restore a
 * minimised window in Electron (checked in tests/e2e-app/picker.spec.ts), so main does it behind the preload.
 */
import type { BrowserWindow, IpcMain } from 'electron'
import { WINDOW_CHANNELS } from '../../shared/bridge.ts'
import { focusWindow } from '../window.ts'
import { fromOrigin } from './sender.ts'

export const FOCUS_WINDOW_CHANNEL = WINDOW_CHANNELS.focusWindow

export interface FocusWindowDeps {
  ipc: Pick<IpcMain, 'handle'>
  window: () => BrowserWindow | undefined
  /** The helper's origin; undefined until the helper is known, and then every call is refused. */
  origin: () => string | undefined
}

export function registerFocusWindow({ ipc, window, origin }: FocusWindowDeps) {
  ipc.handle(FOCUS_WINDOW_CHANNEL, (event) => {
    if (!fromOrigin(event, origin())) throw new Error('refused: this page may not focus the window')
    const win = window()
    if (win) focusWindow(win)
  })
}
