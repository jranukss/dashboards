import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Handler = (...args: unknown[]) => unknown

const menu = vi.hoisted(() => ({ buildFromTemplate: vi.fn((template: unknown) => ({ template })), setApplicationMenu: vi.fn() }))

const electron = vi.hoisted(() => {
  const handlers = new Map<string, Handler>()
  const windows: Array<Record<string, ReturnType<typeof vi.fn> | unknown>> = []
  const state = { lock: true }
  class FakeWindow {
    loadURL = vi.fn(() => Promise.resolve())
    destroyed = false
    isDestroyed = () => this.destroyed
    currentUrl = 'http://127.0.0.1:5555/'
    webContents = { session: { setPermissionRequestHandler: vi.fn() }, on: vi.fn(), setWindowOpenHandler: vi.fn(), getURL: () => this.currentUrl }
    loadFile = vi.fn(() => Promise.resolve())
    isMinimized = vi.fn(() => false)
    restore = vi.fn()
    show = vi.fn()
    focus = vi.fn()
    constructor() {
      windows.push(this as never)
    }
  }
  return {
    handlers,
    windows,
    state,
    module: {
      app: {
        requestSingleInstanceLock: vi.fn(() => state.lock),
        quit: vi.fn(),
        on: vi.fn((name: string, handler: Handler) => handlers.set(name, handler)),
        whenReady: vi.fn(() => Promise.resolve()),
        getPath: vi.fn(() => 'C:/Users/me/AppData/Roaming/Command Center'),
        isPackaged: false,
      },
      BrowserWindow: FakeWindow,
      shell: { openExternal: vi.fn() },
      Menu: menu,
    },
  }
})

const helper = vi.hoisted(() => ({ ensureHelper: vi.fn(), superviseHelper: vi.fn(), HelperError: class HelperError extends Error {} as new (message: string) => Error & { kind?: string } }))
const files = vi.hoisted(() => ({ mkdir: vi.fn(() => Promise.resolve()), writeFile: vi.fn(() => Promise.resolve()) }))

vi.mock('electron', () => electron.module)
vi.mock('./helper.ts', () => ({ ensureHelper: helper.ensureHelper, superviseHelper: helper.superviseHelper, HelperError: helper.HelperError }))
vi.mock('node:fs/promises', () => files)

const flush = () => new Promise((resolve) => setTimeout(resolve, 10))

beforeEach(() => {
  vi.resetModules()
  electron.handlers.clear()
  electron.windows.length = 0
  electron.state.lock = true
  helper.ensureHelper.mockReset()
  helper.superviseHelper.mockReset()
  helper.superviseHelper.mockReturnValue({ expectExit: vi.fn(), stop: vi.fn() })
  helper.ensureHelper.mockResolvedValue({ hello: { port: 5555 }, adopted: false })
  files.writeFile.mockClear()
  electron.module.app.quit.mockReset()
})

afterEach(() => vi.clearAllMocks())

describe('main', () => {
  it('T20.01 opens one window on the helper origin and leaves the helper running when the app quits', async () => {
    await import('./main.ts')
    await flush()
    expect(helper.ensureHelper).toHaveBeenCalledTimes(1)
    expect(electron.windows).toHaveLength(1)
    expect((electron.windows[0].loadURL as ReturnType<typeof vi.fn>).mock.calls[0][0]).toBe('http://127.0.0.1:5555/')
    // Nothing in main stops the helper: it outlives the app (ADR-020).
    expect(electron.handlers.has('before-quit')).toBe(false)
  })

  it('T14.04 gives the helper the user-data folder as CC_DATA, and CC_DATA wins when it is set', async () => {
    const saved = process.env.CC_DATA
    delete process.env.CC_DATA
    try {
      await import('./main.ts')
      await flush()
      const given = helper.ensureHelper.mock.calls[0][0] as { env: NodeJS.ProcessEnv; pipe: string }
      expect(given.env.CC_DATA).toBe(path.join('C:/Users/me/AppData/Roaming/Command Center', 'data'))

      vi.resetModules()
      helper.ensureHelper.mockClear()
      process.env.CC_DATA = path.resolve('C:/somewhere/else')
      await import('./main.ts')
      await flush()
      expect((helper.ensureHelper.mock.calls[0][0] as { env: NodeJS.ProcessEnv }).env.CC_DATA).toBe(path.resolve('C:/somewhere/else'))
    } finally {
      if (saved === undefined) delete process.env.CC_DATA
      else process.env.CC_DATA = saved
    }
  })

  it('T14.08 installs the application menu with an Edit menu and starts the helper with the helper environment', async () => {
    await import('./main.ts')
    await flush()
    const template = menu.buildFromTemplate.mock.calls[0]![0] as Array<{ label?: string }>
    expect(template.map((item) => item.label)).toContain('Edit')
    expect(menu.setApplicationMenu).toHaveBeenCalledTimes(1)
    // Not packaged: the environment reaches the helper unchanged.
    expect(helper.ensureHelper.mock.calls[0]![0].env.PATH).toBe(process.env.PATH)
  })

  it('a second instance focuses the existing window and starts no helper', async () => {
    await import('./main.ts')
    await flush()
    const window = electron.windows[0]
    electron.handlers.get('second-instance')?.()
    expect(window.focus).toHaveBeenCalledTimes(1)
    expect(helper.ensureHelper).toHaveBeenCalledTimes(1)
    expect(electron.windows).toHaveLength(1)

    // The launch that does not get the lock quits at once and creates nothing.
    vi.resetModules()
    electron.windows.length = 0
    helper.ensureHelper.mockClear()
    electron.state.lock = false
    await import('./main.ts')
    await flush()
    expect(electron.module.app.quit).toHaveBeenCalled()
    expect(helper.ensureHelper).not.toHaveBeenCalled()
    expect(electron.windows).toHaveLength(0)
  })

  it('T20.01 shows C-HLP-12 with the reason and the log path as a local page when the helper does not start', async () => {
    helper.ensureHelper.mockRejectedValue(Object.assign(new helper.HelperError('it did not answer within 10 seconds (no answer)'), { kind: 'start-failed' }))
    await import('./main.ts')
    await flush()
    const window = electron.windows[0]
    expect(window.loadURL).not.toHaveBeenCalled()
    const [file, html] = files.writeFile.mock.calls[0] as unknown as [string, string]
    expect((window.loadFile as ReturnType<typeof vi.fn>).mock.calls[0][0]).toBe(file)
    expect(html).toContain('couldn’t start its background helper')
    expect(html).toContain('it did not answer within 10 seconds (no answer).')
    expect(html).toContain(path.join('C:/Users/me/AppData/Roaming/Command Center', 'data', 'logs', 'host.log'))
  })

  it('T20.01 shows C-HLP-14 when the helper cannot be told apart from a dead one', async () => {
    helper.ensureHelper.mockRejectedValue(Object.assign(new helper.HelperError('The helper did not answer in time'), { kind: 'cannot-tell' }))
    await import('./main.ts')
    await flush()
    const [, html] = files.writeFile.mock.calls[0] as unknown as [string, string]
    expect(html).toContain('can’t reach its background helper')
    expect(html).toContain('didn’t start a second one')
  })

  describe('T20.02 crash recovery', () => {
    type Supervision = { pipe: string; ensure: () => Promise<unknown>; onRestarted: (h: unknown) => void; onGiveUp: (kind: string, reason: string) => void }
    type FakeWin = { currentUrl: string; destroyed: boolean; loadURL: ReturnType<typeof vi.fn>; loadFile: ReturnType<typeof vi.fn> }
    const supervision = () => helper.superviseHelper.mock.calls[0][0] as Supervision
    const windowOne = () => electron.windows[0] as unknown as FakeWin

    it('watches the helper it started, and a restart asks ensureHelper the same question again', async () => {
      await import('./main.ts')
      await flush()
      expect(helper.superviseHelper).toHaveBeenCalledTimes(1)
      const given = helper.ensureHelper.mock.calls[0][0]
      expect(supervision().pipe).toBe(given.pipe)
      await supervision().ensure()
      expect(helper.ensureHelper).toHaveBeenCalledTimes(2)
      expect(helper.ensureHelper.mock.calls[1][0]).toEqual(given)
    })

    it('starts no watch when there is no helper to watch (negative)', async () => {
      helper.ensureHelper.mockRejectedValue(Object.assign(new helper.HelperError('no'), { kind: 'start-failed' }))
      await import('./main.ts')
      await flush()
      expect(helper.superviseHelper).not.toHaveBeenCalled()
    })

    it('loads the window on the new helper origin and keeps the page it was on (AC 1)', async () => {
      await import('./main.ts')
      await flush()
      windowOne().currentUrl = 'http://127.0.0.1:5555/projects/p1?tab=sessions#top'
      supervision().onRestarted({ hello: { port: 6666 }, adopted: false })
      await flush()
      expect(windowOne().loadURL).toHaveBeenLastCalledWith('http://127.0.0.1:6666/projects/p1?tab=sessions#top')
    })

    it('opens the start page when the window shows a notice, not the notice path', async () => {
      await import('./main.ts')
      await flush()
      windowOne().currentUrl = 'file:///C:/Users/me/helper-notice.html'
      supervision().onRestarted({ hello: { port: 6666 }, adopted: false })
      await flush()
      expect(windowOne().loadURL).toHaveBeenLastCalledWith('http://127.0.0.1:6666/')
    })

    it('restarts with no window at all: nothing is loaded and nothing throws (macOS windowless)', async () => {
      await import('./main.ts')
      await flush()
      windowOne().destroyed = true
      windowOne().loadURL.mockClear()
      expect(() => supervision().onRestarted({ hello: { port: 6666 }, adopted: false })).not.toThrow()
      await flush()
      expect(windowOne().loadURL).not.toHaveBeenCalled()
    })

    it('shows C-HLP-13 with the log path when the helper keeps stopping (AC 5)', async () => {
      await import('./main.ts')
      await flush()
      supervision().onGiveUp('keeps-stopping', 'It stopped 3 times in a minute, so Command Center stopped restarting it.')
      await flush()
      const [file, html] = files.writeFile.mock.calls.at(-1) as unknown as [string, string]
      expect(windowOne().loadFile).toHaveBeenLastCalledWith(file)
      expect(html).toContain('The background helper keeps stopping')
      expect(html).toContain(path.join('C:/Users/me/AppData/Roaming/Command Center', 'data', 'logs', 'host.log'))
    })
  })
})
