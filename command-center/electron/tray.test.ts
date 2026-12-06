import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildTrayMenu, createTray, destroyTray, trayImagePath } from './tray.ts'
import type { TrayDeps } from './tray.ts'

class FakeTray {
  static made: FakeTray[] = []
  destroyed = false
  tooltip = ''
  menu: unknown
  handlers = new Map<string, () => void>()
  image: unknown
  constructor(image: unknown) {
    this.image = image
    FakeTray.made.push(this)
  }
  setToolTip(text: string) {
    this.tooltip = text
  }
  setContextMenu(menu: unknown) {
    this.menu = menu
  }
  on(name: string, handler: () => void) {
    this.handlers.set(name, handler)
  }
  destroy() {
    this.destroyed = true
  }
  isDestroyed() {
    return this.destroyed
  }
  setImage(image: unknown) {
    this.image = image
  }
}

type Row = { label?: string; type?: string; toolTip?: string; click?: () => void }

function fakes(platform: NodeJS.Platform, extra: Partial<TrayDeps> = {}) {
  const image = { file: '', template: false, setTemplateImage: vi.fn((on: boolean) => void (image.template = on)), isEmpty: () => false }
  const calls = { open: vi.fn(), quit: vi.fn(), quitAndStop: vi.fn(), log: vi.fn() }
  const deps: TrayDeps = {
    platform,
    Tray: FakeTray as never,
    createImage: (file) => Object.assign(image, { file }) as never,
    buildMenu: (template) => ({ template }) as never,
    imagePath: (name) => `/resources/tray/${name}`,
    openWindow: calls.open,
    quit: calls.quit,
    requestQuitAndStop: calls.quitAndStop,
    log: calls.log,
    isDark: () => false,
    onThemeChange: () => () => undefined,
    defer: (run) => run(),
    ...extra,
  }
  const rows = () => (FakeTray.made.at(-1)!.menu as { template: Row[] }).template
  return { deps, calls, image, rows }
}

afterEach(() => {
  destroyTray()
  FakeTray.made = []
})

describe('T20.08 tray', () => {
  it('menu order, separators and labels; macOS toolTip on Quit and stop Claude (AC 1)', () => {
    for (const platform of ['win32', 'darwin'] as const) {
      destroyTray()
      const { deps, rows } = fakes(platform)
      createTray(deps)
      expect(FakeTray.made.at(-1)!.tooltip).toBe('Command Center')
      expect(rows().map((row) => row.type ?? row.label)).toEqual(['Open Command Center', 'separator', 'Quit and stop Claude…', 'Quit'])
      const quitStop = rows()[2]
      if (platform === 'darwin') expect(quitStop.toolTip).toBe('Also stops every Claude session. Quit alone leaves them working.')
      else expect(quitStop).not.toHaveProperty('toolTip')
    }
  })

  it('buildTrayMenu is the one place the menu is made, with no status row while nothing is reported', () => {
    const none = () => undefined
    const items = buildTrayMenu({ platform: 'win32', onOpen: none, onQuit: none, onQuitAndStop: none })
    expect(items.map((item) => item.label ?? item.type)).toEqual(['Open Command Center', 'separator', 'Quit and stop Claude…', 'Quit'])
  })

  it('image paths resolve to resources/tray when packaged and build/tray in dev; template flag on darwin (AC 1)', () => {
    const where = { resourcesPath: path.join('C:', 'Program Files', 'Command Center', 'resources'), appRoot: path.join('C:', 'src', 'command-center') }
    expect(trayImagePath('tray.ico', { ...where, packaged: true })).toBe(path.join(where.resourcesPath, 'tray', 'tray.ico'))
    expect(trayImagePath('tray.ico', { ...where, packaged: false })).toBe(path.join(where.appRoot, 'build', 'tray', 'tray.ico'))

    const win = fakes('win32')
    createTray(win.deps)
    expect(win.image.file).toBe('/resources/tray/tray.ico')
    expect(win.image.setTemplateImage).not.toHaveBeenCalled()

    destroyTray()
    const mac = fakes('darwin')
    createTray(mac.deps)
    expect(mac.image.file).toBe('/resources/tray/trayTemplate.png')
    expect(mac.image.setTemplateImage).toHaveBeenCalledWith(true)
  })

  it('Open, Quit, Quit and stop call their handlers; Windows left click opens, macOS has no click handler (AC 4, AC 6, AC 7)', () => {
    const win = fakes('win32')
    createTray(win.deps)
    win.rows()[0].click!()
    expect(win.calls.open).toHaveBeenCalledTimes(1)
    win.rows()[3].click!()
    expect(win.calls.quit).toHaveBeenCalledTimes(1)
    win.rows()[2].click!()
    expect(win.calls.quitAndStop).toHaveBeenCalledTimes(1)
    expect(win.calls.quit).toHaveBeenCalledTimes(1)
    FakeTray.made[0].handlers.get('click')!()
    expect(win.calls.open).toHaveBeenCalledTimes(2)

    destroyTray()
    const mac = fakes('darwin')
    createTray(mac.deps)
    expect(FakeTray.made.at(-1)!.handlers.has('click')).toBe(false)
  })

  it('one tray, kept referenced; destroyTray removes it and a new one can be made (AC 4)', () => {
    const { deps } = fakes('win32')
    const first = createTray(deps)
    expect(createTray(deps)).toBe(first)
    expect(FakeTray.made).toHaveLength(1)
    expect(first!.isAlive()).toBe(true)
    destroyTray()
    expect(FakeTray.made[0].destroyed).toBe(true)
    expect(first!.isAlive()).toBe(false)
    createTray(deps)
    expect(FakeTray.made).toHaveLength(2)
  })

  it('the test seam lists the labels and clicks the same wrapped handlers', () => {
    const { deps, calls } = fakes('win32')
    const handle = createTray(deps)!
    expect(handle.labels()).toEqual(['Open Command Center', '-', 'Quit and stop Claude…', 'Quit'])
    handle.click('Quit and stop Claude…')
    expect(calls.quitAndStop).toHaveBeenCalledTimes(1)
    expect(() => handle.click('Nothing')).toThrow('No tray item')
  })

  it('a throwing handler is logged and not thrown, also when it rejects (AC 9, negative)', async () => {
    const { deps, calls } = fakes('win32', {
      openWindow: () => {
        throw new Error('no window')
      },
      requestQuitAndStop: () => Promise.reject(new Error('no confirm')),
    })
    const handle = createTray(deps)!
    expect(() => handle.click('Open Command Center')).not.toThrow()
    expect(calls.log).toHaveBeenCalledWith('tray: Open Command Center failed: no window')
    expect(() => handle.click('Quit and stop Claude…')).not.toThrow()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(calls.log).toHaveBeenCalledWith('tray: Quit and stop Claude failed: no confirm')
    expect(FakeTray.made).toHaveLength(1)
  })

  it('logs an image that could not be read, and still makes the tray', () => {
    const { deps, calls } = fakes('win32', { createImage: () => ({ isEmpty: () => true, setTemplateImage: vi.fn() }) as never })
    expect(createTray(deps)).toBeDefined()
    expect(calls.log).toHaveBeenCalledWith('tray: the image tray.ico could not be read')
  })

  it('no tray on linux (AC 10, negative)', () => {
    const { deps } = fakes('linux')
    expect(createTray(deps)).toBeUndefined()
    expect(FakeTray.made).toHaveLength(0)
  })
})

type Img = { file: string; template: boolean; setTemplateImage(on: boolean): void; isEmpty(): boolean }

/** Fakes whose images are one object per file, so a test can see which file the icon shows and whether it is a template. */
function withImages(platform: NodeJS.Platform, missing: string[] = []) {
  let dark = false
  const themeListeners = new Set<() => void>()
  const deferred: Array<() => void> = []
  const made = fakes(platform, {
    createImage: (file) => {
      const img: Img = { file, template: false, setTemplateImage: (on) => void (img.template = on), isEmpty: () => missing.some((name) => file.endsWith(name)) }
      return img as never
    },
    isDark: () => dark,
    onThemeChange: (listener) => (themeListeners.add(listener), () => void themeListeners.delete(listener)),
    defer: (run) => deferred.push(run),
  })
  const flush = () => deferred.splice(0).forEach((run) => run())
  const shownImage = () => FakeTray.made.at(-1)!.image as Img
  return { ...made, flush, shownImage, setDark: (on: boolean) => (dark = on), changeTheme: () => themeListeners.forEach((listener) => listener()), themeListeners }
}

const on = (tooltip: string, statusRow?: string) => ({ attention: true, tooltip, statusRow, badge: '' })
const off = { attention: false, tooltip: 'Command Center', statusRow: undefined, badge: '' }

describe('T20.09 tray attention', () => {
  it('menu gains the disabled status row and a separator, and loses them again (AC 1, AC 4a)', () => {
    const { deps, rows, flush } = withImages('win32')
    const handle = createTray(deps)!
    handle.setAttention(on('Command Center · 1 waiting for you', '1 waiting for you'))
    flush()
    expect(rows().map((row) => row.type ?? row.label)).toEqual(['1 waiting for you', 'separator', 'Open Command Center', 'separator', 'Quit and stop Claude…', 'Quit'])
    expect(rows()[0]).toMatchObject({ label: '1 waiting for you', enabled: false })
    expect(handle.labels()).toEqual(['1 waiting for you', '-', 'Open Command Center', '-', 'Quit and stop Claude…', 'Quit'])
    expect(FakeTray.made[0].tooltip).toBe('Command Center · 1 waiting for you')
    handle.click('Open Command Center')
    handle.setAttention(off)
    flush()
    expect(handle.labels()).toEqual(['Open Command Center', '-', 'Quit and stop Claude…', 'Quit'])
    expect(FakeTray.made[0].tooltip).toBe('Command Center')
  })

  it('buildTrayMenu puts the status row first only when it has text', () => {
    const none = () => undefined
    const base = { platform: 'win32' as const, onOpen: none, onQuit: none, onQuitAndStop: none }
    expect(buildTrayMenu({ ...base, statusRow: '' }).map((item) => item.label ?? item.type)).toEqual(['Open Command Center', 'separator', 'Quit and stop Claude…', 'Quit'])
    expect(buildTrayMenu({ ...base, statusRow: 'Claude finished' }).slice(0, 3).map((item) => item.label ?? item.type)).toEqual(['Claude finished', 'separator', 'Open Command Center'])
  })

  it('Windows swaps tray.ico and tray-attention.ico, changing nothing until the deferred update runs (AC 1, AC 2)', () => {
    const { deps, flush, shownImage } = withImages('win32')
    const handle = createTray(deps)!
    expect(handle.image()).toBe('tray.ico')
    handle.setAttention(on('Command Center · Claude finished', 'Claude finished'))
    expect(handle.image()).toBe('tray.ico')
    flush()
    expect(handle.image()).toBe('tray-attention.ico')
    expect(handle.tooltip()).toBe('Command Center · Claude finished')
    expect(shownImage().file).toBe('/resources/tray/tray-attention.ico')
    handle.setAttention(off)
    flush()
    expect(shownImage().file).toBe('/resources/tray/tray.ico')
    expect(handle.image()).toBe('tray.ico')
  })

  it('darwin chooses the light or dark attention image, not a template, and re-chooses on theme change (AC 6)', () => {
    const { deps, flush, shownImage, setDark, changeTheme } = withImages('darwin')
    const handle = createTray(deps)!
    expect(shownImage().template).toBe(true)
    handle.setAttention(on('Command Center · 1 waiting for you', '1 waiting for you'))
    flush()
    expect(shownImage()).toMatchObject({ file: '/resources/tray/tray-attention-light.png', template: false })
    setDark(true)
    changeTheme()
    flush()
    expect(shownImage()).toMatchObject({ file: '/resources/tray/tray-attention-dark.png', template: false })
    handle.setAttention(off)
    flush()
    expect(shownImage()).toMatchObject({ file: '/resources/tray/trayTemplate.png', template: true })
    // With attention off a theme change leaves the template image alone.
    setDark(false)
    changeTheme()
    flush()
    expect(shownImage().file).toBe('/resources/tray/trayTemplate.png')
  })

  it('destroyTray stops listening to the theme', () => {
    const { deps, themeListeners } = withImages('darwin')
    createTray(deps)
    expect(themeListeners.size).toBe(1)
    destroyTray()
    expect(themeListeners.size).toBe(0)
  })

  it('a missing attention image falls back to the plain icon and logs, on both platforms (AC 7, negative)', () => {
    for (const [platform, missing, plain] of [
      ['win32', 'tray-attention.ico', 'tray.ico'],
      ['darwin', 'tray-attention-light.png', 'trayTemplate.png'],
    ] as const) {
      destroyTray()
      const { deps, calls, flush, shownImage } = withImages(platform, [missing])
      const handle = createTray(deps)!
      handle.setAttention(on('Command Center · 1 waiting for you', '1 waiting for you'))
      expect(() => flush()).not.toThrow()
      expect(calls.log).toHaveBeenCalledWith(`tray: the image ${missing} could not be read`)
      expect(handle.image()).toBe(plain)
      expect(shownImage().file).toBe(`/resources/tray/${plain}`)
      // The tooltip and the row still say what is going on.
      expect(handle.tooltip()).toBe('Command Center · 1 waiting for you')
      expect(handle.labels()[0]).toBe('1 waiting for you')
    }
  })

  it('an update that arrives after the tray was destroyed does nothing', () => {
    const { deps, flush } = withImages('win32')
    const handle = createTray(deps)!
    handle.setAttention(on('Command Center · Claude finished', 'Claude finished'))
    destroyTray()
    expect(() => flush()).not.toThrow()
  })
})
