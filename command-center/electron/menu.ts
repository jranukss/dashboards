/**
 * The application menu (R-OS-12). macOS has no window menu bar, so without an Edit menu Cmd+C and
 * Cmd+V do nothing in the page. Windows keeps no visible menu bar (windowOptions sets
 * `autoHideMenuBar`), but the same Edit menu stays installed so Ctrl+C, Ctrl+V and Ctrl+Z work. Cmd+[
 * and Cmd+] are left unbound: the terminal view uses them to move between areas (architecture §5.6).
 *
 * T20.06: "Quit and stop Claude…" (C-HLP-26) and "Quit" (C-HLP-27) close the File menu (never "Exit"); on macOS they close the Command Center menu,
 * whose Quit stays the system's "Quit Command Center".
 */
import type { MenuItemConstructorOptions } from 'electron'

export interface MenuOptions {
  platform: NodeJS.Platform
  /** Reload is offered only when the app is not packaged. */
  dev: boolean
  /** Picks "Quit and stop Claude…". */
  onQuitAndStop: () => void
}

const EDIT: MenuItemConstructorOptions = {
  label: 'Edit',
  submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }],
}

export function menuTemplate({ platform, dev, onQuitAndStop }: MenuOptions): MenuItemConstructorOptions[] {
  const quitAndStop: MenuItemConstructorOptions = { label: 'Quit and stop Claude…', click: () => onQuitAndStop() }
  const reload: MenuItemConstructorOptions[] = dev ? [{ role: 'reload' }, { role: 'forceReload' }, { type: 'separator' }] : []
  const view: MenuItemConstructorOptions = {
    label: 'View',
    submenu: [...reload, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }],
  }
  if (platform === 'darwin') {
    const app: MenuItemConstructorOptions = {
      label: 'Command Center',
      submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'services' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, quitAndStop, { role: 'quit' }],
    }
    return [app, EDIT, view, { role: 'windowMenu' }]
  }
  return [{ label: 'File', submenu: [quitAndStop, { role: 'quit', label: 'Quit' }] }, EDIT, view]
}
