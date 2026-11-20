/**
 * The application menu (R-OS-12). macOS has no window menu bar, so without an Edit menu Cmd+C and
 * Cmd+V do nothing in the page. Windows keeps no visible menu bar (windowOptions sets
 * `autoHideMenuBar`), but the same Edit menu stays installed so Ctrl+C, Ctrl+V and Ctrl+Z work. Cmd+[
 * and Cmd+] are left unbound: the terminal view uses them to move between areas (architecture §5.6).
 */
import type { MenuItemConstructorOptions } from 'electron'

export interface MenuOptions {
  platform: NodeJS.Platform
  /** Reload is offered only when the app is not packaged. */
  dev: boolean
}

const EDIT: MenuItemConstructorOptions = {
  label: 'Edit',
  submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }],
}

export function menuTemplate({ platform, dev }: MenuOptions): MenuItemConstructorOptions[] {
  const reload: MenuItemConstructorOptions[] = dev ? [{ role: 'reload' }, { role: 'forceReload' }, { type: 'separator' }] : []
  const view: MenuItemConstructorOptions = {
    label: 'View',
    submenu: [...reload, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }],
  }
  if (platform === 'darwin') return [{ role: 'appMenu' }, EDIT, view, { role: 'windowMenu' }]
  return [EDIT, view]
}
