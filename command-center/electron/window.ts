/**
 * The window and what it may do (ADR-013, architecture §2): sandboxed, no Node in the page, loaded
 * from the helper's own origin and never navigating off it. Electron's objects are passed in, so the
 * rules are tested with fakes.
 */
import { pathToFileURL } from 'node:url'
import type { BrowserWindow, BrowserWindowConstructorOptions, Event, Session, WebContents } from 'electron'

export const WINDOW_TITLE = 'Command Center'

export function windowOptions(preload: string, version: string, platform: NodeJS.Platform = process.platform): BrowserWindowConstructorOptions {
  return {
    width: 1440,
    height: 900,
    minWidth: 360,
    title: WINDOW_TITLE,
    // Windows shows no menu bar (the Edit menu stays installed for its shortcuts); macOS has its own.
    autoHideMenuBar: platform !== 'darwin',
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, preload, additionalArguments: [`--cc-version=${version}`] },
  }
}

function isWebLink(url: string): boolean {
  try {
    const { protocol } = new URL(url)
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

/** True when `url` is the startup page file itself: its query and hash may change, nothing else of the file system is allowed. */
function isStartupFile(url: string, startupFile: string): boolean {
  try {
    const target = new URL(url)
    return target.protocol === 'file:' && target.pathname === pathToFileURL(startupFile).pathname
  } catch {
    return false
  }
}

/**
 * Keeps `contents` on `origin`: a navigation anywhere else is refused, and a web link goes to the default browser. A function follows the helper's origin when a new helper has another port.
 * While the window shows `startupFile` (the helper page, T20.16) it may only go to that same file; the helper's origin is not reachable from it except by main's own load.
 */
export function keepOnOrigin(
  contents: Pick<WebContents, 'on' | 'setWindowOpenHandler'> & Partial<Pick<WebContents, 'getURL'>>,
  origin: string | (() => string),
  openExternal: (url: string) => unknown,
  startupFile?: string,
) {
  const allowed = (url: string) => {
    if (startupFile && contents.getURL && isStartupFile(contents.getURL(), startupFile)) return isStartupFile(url, startupFile)
    try {
      return new URL(url).origin === (typeof origin === 'function' ? origin() : origin)
    } catch {
      return false
    }
  }
  const refuse = (event: Pick<Event, 'preventDefault'>, url: string) => {
    if (allowed(url)) return
    event.preventDefault()
    if (isWebLink(url)) void openExternal(url)
  }
  contents.on('will-navigate', (event, url) => refuse(event, url))
  contents.on('will-redirect', (event, url) => refuse(event, url))
  contents.setWindowOpenHandler(({ url }) => {
    if (isWebLink(url)) void openExternal(url)
    return { action: 'deny' }
  })
}

/** Notifications, and writing text to the clipboard (the terminal's copy, T17.02: the page may only write what Juan just selected, never read). */
const ALLOWED_PERMISSIONS: readonly string[] = ['notifications', 'clipboard-sanitized-write']

/** Allows only notifications and clipboard writes; every other permission request is denied. */
export function restrictPermissions(session: Pick<Session, 'setPermissionRequestHandler'>) {
  session.setPermissionRequestHandler((_contents, permission, callback) => callback(ALLOWED_PERMISSIONS.includes(permission)))
}

/** Brings the window forward, restoring it first when it is minimised. */
export function focusWindow(win: Pick<BrowserWindow, 'isMinimized' | 'restore' | 'show' | 'focus'>) {
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}
