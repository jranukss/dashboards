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

/** Keeps `contents` on `origin`: a navigation anywhere else is refused, and a web link goes to the default browser. */
export function keepOnOrigin(contents: Pick<WebContents, 'on' | 'setWindowOpenHandler'>, origin: string, openExternal: (url: string) => unknown) {
  const refuse = (event: Pick<Event, 'preventDefault'>, url: string) => {
    let sameOrigin = false
    try {
      sameOrigin = new URL(url).origin === origin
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

/** Allows only notifications; every other permission request is denied. */
export function allowOnlyNotifications(session: Pick<Session, 'setPermissionRequestHandler'>) {
  session.setPermissionRequestHandler((_contents, permission, callback) => callback(permission === 'notifications'))
}

/** Brings the window forward, restoring it first when it is minimised. */
export function focusWindow(win: Pick<BrowserWindow, 'isMinimized' | 'restore' | 'show' | 'focus'>) {
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

/** The page shown when the helper does not start (AC 8). `reason` is escaped. */
export function errorPage(reason: string): string {
  const text = `Couldn’t start the background helper: ${reason}`
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>${WINDOW_TITLE}</title><body style="font-family:system-ui,sans-serif;margin:3rem"><h1 style="font-size:1.25rem">${escaped}</h1></body></html>`
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`
}
