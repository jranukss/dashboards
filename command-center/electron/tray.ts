/**
 * The tray icon (T20.08, ADR-021; T20.09 swaps its image, tooltip and status row when Claude needs Juan): while the app runs, an icon in the Windows notification area or the macOS menu bar, whose menu opens the app, quits it, or quits and stops Claude.
 * Electron's objects are passed in, so the rules are tested with fakes. Ideas from Orca's tray: the module keeps its own reference (Electron removes the icon of a
 * tray that is garbage collected), and every menu click is wrapped so an error is logged and never thrown into main.
 * Windows: a left click opens the app and a right click shows the menu. macOS: a click shows the menu.
 */
import path from 'node:path'
import type { AttentionView } from './attention.ts'
import type { Menu, MenuItemConstructorOptions, NativeImage, Tray } from 'electron'

export const TRAY_TOOLTIP = 'Command Center'
export const OPEN_LABEL = 'Open Command Center'
export const QUIT_AND_STOP_LABEL = 'Quit and stop Claude…'
export const QUIT_LABEL = 'Quit'
/** macOS only: a menu item can carry a tooltip there (C-HLP-28). */
export const QUIT_AND_STOP_HINT = 'Also stops every Claude session. Quit alone leaves them working.'

/** The designer's images (build/tray, shipped as resources/tray). Windows: one icon for light and dark taskbars. macOS: a template image, tinted by the menu bar. */
export const TRAY_IMAGE = { win32: 'tray.ico', darwin: 'trayTemplate.png' } as const

/**
 * The attention images (T20.09), the plain image plus an amber dot with the same glyph placement. Windows: one icon. macOS: not template images (the dot keeps its colour), one
 * for a light and one for a dark menu bar.
 */
export const TRAY_ATTENTION_IMAGE = { win32: 'tray-attention.ico', darwin: { light: 'tray-attention-light.png', dark: 'tray-attention-dark.png' } } as const

/** Where a tray image is: `resources/tray/<name>` in an installed app, `build/tray/<name>` when run from the sources. */
export function trayImagePath(name: string, { packaged, resourcesPath, appRoot }: { packaged: boolean; resourcesPath: string; appRoot: string }): string {
  return packaged ? path.join(resourcesPath, 'tray', name) : path.join(appRoot, 'build', 'tray', name)
}

export interface TrayMenuState {
  platform: NodeJS.Platform
  onOpen: () => void
  onQuit: () => void
  onQuitAndStop: () => void
  /** C-HLP-24: the disabled first row, with a separator after it; left out, there is none. */
  statusRow?: string
}

/** The menu, top to bottom. One function builds it, so the status row of T20.09 is added in one place; the order is the same on both platforms. */
export function buildTrayMenu({ platform, onOpen, onQuit, onQuitAndStop, statusRow }: TrayMenuState): MenuItemConstructorOptions[] {
  return [
    ...(statusRow ? [{ label: statusRow, enabled: false }, { type: 'separator' as const }] : []),
    { label: OPEN_LABEL, click: onOpen },
    { type: 'separator' },
    { label: QUIT_AND_STOP_LABEL, click: onQuitAndStop, ...(platform === 'darwin' ? { toolTip: QUIT_AND_STOP_HINT } : {}) },
    { label: QUIT_LABEL, click: onQuit },
  ]
}

export interface TrayDeps {
  platform: NodeJS.Platform
  /** Electron's `Tray` class and `nativeImage.createFromPath`, `Menu.buildFromTemplate`. */
  Tray: new (image: NativeImage) => Tray
  createImage: (file: string) => NativeImage
  buildMenu: (template: MenuItemConstructorOptions[]) => Menu
  imagePath: (name: string) => string
  openWindow: () => unknown
  quit: () => void
  requestQuitAndStop: () => unknown
  log: (message: string) => unknown
  /** macOS: whether the menu bar is dark now (`nativeTheme.shouldUseDarkColors`), and a listener for its changes (`nativeTheme` `updated`) that returns how to remove it. */
  isDark: () => boolean
  onThemeChange: (listener: () => void) => () => void
  /** Runs an image or menu change after the current call (`setImmediate`): changing a macOS tray from inside one of its own events can crash the app. */
  defer: (run: () => void) => unknown
}

/** What a test drives: the menu's words, a click on one of them (the same wrapped handler the OS calls), whether the icon still exists, and what the icon shows now. */
export interface TrayHandle {
  /** Every row of the menu, a separator as `-`. */
  labels(): string[]
  click(label: string): void
  isAlive(): boolean
  /** The file name of the image shown now and the tooltip (what the OS draws; both change after the deferred update). */
  image(): string
  tooltip(): string
  /** Shows the attention state (T20.09): the image, the tooltip and the status row. */
  setAttention(view: AttentionView): void
}

/** The one tray. A module variable keeps it referenced for as long as the app runs. */
let tray: Tray | undefined
let handle: TrayHandle | undefined
let stopWatchingTheme = () => {}

/** Makes the tray on Windows and macOS (none elsewhere, and never a second one); returns what a test may drive, or undefined where there is none. */
export function createTray(deps: TrayDeps): TrayHandle | undefined {
  if (handle) return handle
  const { platform } = deps
  if (platform !== 'win32' && platform !== 'darwin') return undefined

  const guard = (what: string, run: () => unknown) => () => {
    const failed = (e: unknown) => void deps.log(`tray: ${what} failed: ${e instanceof Error ? e.message : String(e)}`)
    try {
      const result = run()
      if (result instanceof Promise) result.catch(failed)
    } catch (e) {
      failed(e)
    }
  }
  const open = guard('Open Command Center', deps.openWindow)
  const menuFor = (statusRow?: string) =>
    buildTrayMenu({ platform, onOpen: open, onQuit: guard('Quit', deps.quit), onQuitAndStop: guard('Quit and stop Claude', deps.requestQuitAndStop), statusRow })
  let template = menuFor()

  /** The image for a name; an empty one (the file is missing or unreadable) is logged and reported as undefined. */
  const load = (name: string, asTemplate: boolean) => {
    const image = deps.createImage(deps.imagePath(name))
    if (image.isEmpty()) {
      void deps.log(`tray: the image ${name} could not be read`)
      return undefined
    }
    if (platform === 'darwin') image.setTemplateImage(asTemplate)
    return image
  }
  const plainName = TRAY_IMAGE[platform]
  const plain = deps.createImage(deps.imagePath(plainName))
  if (platform === 'darwin') plain.setTemplateImage(true)
  if (plain.isEmpty()) void deps.log(`tray: the image ${plainName} could not be read`)
  const made = new deps.Tray(plain)
  made.setToolTip(TRAY_TOOLTIP)
  made.setContextMenu(deps.buildMenu(template))
  if (platform === 'win32') made.on('click', open)

  let shown: string = plainName
  let shownTooltip = TRAY_TOOLTIP
  let view: AttentionView | undefined
  /** Puts the image, tooltip and menu of `view` on the icon: the attention image when it is on and can be read, the plain one otherwise. */
  const apply = () => {
    if (made.isDestroyed()) return
    const want: string = view?.attention ? (platform === 'win32' ? TRAY_ATTENTION_IMAGE.win32 : TRAY_ATTENTION_IMAGE.darwin[deps.isDark() ? 'dark' : 'light']) : plainName
    const attentionImage = want === plainName ? undefined : load(want, false)
    const image = attentionImage ?? load(plainName, platform === 'darwin')
    if (image) {
      made.setImage(image)
      shown = attentionImage ? want : plainName
    }
    shownTooltip = view?.tooltip ?? TRAY_TOOLTIP
    made.setToolTip(shownTooltip)
    template = menuFor(view?.statusRow)
    made.setContextMenu(deps.buildMenu(template))
  }
  if (platform === 'darwin') stopWatchingTheme = deps.onThemeChange(() => view?.attention && deps.defer(apply))
  tray = made
  handle = {
    labels: () => template.map((item) => (item.type === 'separator' ? '-' : (item.label ?? ''))),
    click(label) {
      const item = template.find((entry) => entry.label === label)
      if (!item?.click) throw new Error(`No tray item "${label}"`)
      ;(item.click as () => void)()
    },
    isAlive: () => !made.isDestroyed(),
    image: () => shown,
    tooltip: () => shownTooltip,
    setAttention(next) {
      view = next
      deps.defer(apply)
    },
  }
  return handle
}

/** Removes the icon (the app is quitting). */
export function destroyTray() {
  stopWatchingTheme()
  stopWatchingTheme = () => {}
  tray?.destroy()
  tray = undefined
  handle = undefined
}
