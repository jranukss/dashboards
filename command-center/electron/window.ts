/**
 * The window and what it may do (ADR-013, architecture §2): sandboxed, no Node in the page, loaded
 * from the helper's own origin and never navigating off it. Electron's objects are passed in, so the
 * rules are tested with fakes.
 */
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

/** Keeps `contents` on `origin`: a navigation anywhere else is refused, and a web link goes to the default browser. A function follows the helper's origin when a new helper has another port. */
export function keepOnOrigin(contents: Pick<WebContents, 'on' | 'setWindowOpenHandler'>, origin: string | (() => string), openExternal: (url: string) => unknown) {
  const refuse = (event: Pick<Event, 'preventDefault'>, url: string) => {
    let sameOrigin = false
    try {
      sameOrigin = new URL(url).origin === (typeof origin === 'function' ? origin() : origin)
    } catch {
      // Not a URL: refused.
    }
    if (sameOrigin) return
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

/** Which of the helper notices to show: `start-failed` is C-HLP-12, `cannot-tell` is C-HLP-14, `keeps-stopping` is C-HLP-13. T20.05 replaces them with the designed StartupNotice pages. */
export type NoticeKind = 'start-failed' | 'cannot-tell' | 'keeps-stopping'

const NOTICE_TITLES: Record<NoticeKind, string> = {
  'start-failed': 'Command Center couldn’t start its background helper',
  'cannot-tell': 'Command Center can’t reach its background helper',
  'keeps-stopping': 'The background helper keeps stopping',
}

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** The minimal local page (a file for `loadFile`) shown when the helper does not start or cannot be reached. `reason` and `logPath` are escaped. */
export function noticePage(kind: NoticeKind, reason: string, logPath: string): string {
  const title = NOTICE_TITLES[kind]
  const second = kind === 'cannot-tell' ? ' Command Center didn’t start a second one, so nothing runs twice.' : ''
  const body = `${reason.replace(/\.$/, '')}.${second} Details are in ${logPath}.`
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${WINDOW_TITLE}</title><body style="font-family:system-ui,sans-serif;margin:3rem"><h1 style="font-size:1.25rem">${escapeHtml(title)}</h1><p>${escapeHtml(body)}</p></body></html>`
}
