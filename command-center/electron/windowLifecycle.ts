/**
 * The window's life around the tray (T20.08, ADR-021, Orca's defaults, TQ-022 = B): on Windows closing the window quits the app (the helper keeps the sessions), on
 * macOS it leaves the app running in the menu bar and the Dock, and Open then makes a window again, on the page the last one showed. Orca's rule is
 * `shouldQuitWhenAllWindowsClosed` (quit unless darwin); its Windows hide-to-tray setting is not taken.
 */
import type { WebContents } from 'electron'
import type { Helper } from './helper.ts'

/** Closing the last window quits the app everywhere but on macOS. */
export const shouldQuitWhenAllWindowsClosed = (platform: NodeJS.Platform): boolean => platform !== 'darwin'

export interface RouteMemory {
  /** Follows a window's page changes. */
  watch(contents: Pick<WebContents, 'on'>): void
  /** The page the last window showed on the helper's origin (path, query and hash), or the start page. */
  get(): string
}

/** Keeps in memory the last page the app showed: a window made later opens on it, not on Home. The helper's own pages and notices (files) are not remembered. */
export function createRouteMemory(): RouteMemory {
  let route = '/'
  const remember = (url: string) => {
    try {
      const shown = new URL(url)
      if (shown.protocol === 'http:') route = `${shown.pathname}${shown.search}${shown.hash}`
    } catch {
      // Not a URL: the last page stays.
    }
  }
  return {
    watch(contents) {
      contents.on('did-navigate-in-page', (_event, url) => remember(url))
      contents.on('did-navigate', (_event, url) => remember(url))
    },
    get: () => route,
  }
}

export interface OpenWindowDeps<W> {
  /** The window that exists and is not destroyed. */
  existing: () => W | undefined
  /** Brings a window forward, restoring it first when it is minimised. */
  focus: (window: W) => void
  /** Adopts or starts the helper: it may have exited while the app ran with no window. */
  ensure: () => Promise<Helper>
  /** Makes the window and loads `route` on the helper; resolves when the page can receive commands. */
  create: (helper: Helper, route: string) => Promise<W>
  route: () => string
}

/**
 * Open Command Center: the tray's Open, the tray icon's left click, a second launch and the Dock icon. With a window it comes forward; without one (macOS) the helper is ensured
 * first, then a window loads the last page. Asked twice at once, it makes one window.
 */
export function createOpenWindow<W>(deps: OpenWindowDeps<W>): () => Promise<void> {
  let making: Promise<void> | undefined
  return async () => {
    const window = deps.existing()
    if (window) return deps.focus(window)
    making ??= (async () => {
      const helper = await deps.ensure()
      deps.focus(await deps.create(helper, deps.route()))
    })().finally(() => (making = undefined))
    return making
  }
}
