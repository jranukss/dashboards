import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Handler = (...args: unknown[]) => unknown

const menu = vi.hoisted(() => ({ buildFromTemplate: vi.fn((template: unknown) => ({ template })), setApplicationMenu: vi.fn() }))

const electron = vi.hoisted(() => {
  const handlers = new Map<string, Handler>()
  const windows: Array<Record<string, ReturnType<typeof vi.fn> | unknown>> = []
  const state = { lock: true }
  class FakeWindow {
    webContents = { session: { setPermissionRequestHandler: vi.fn() }, on: vi.fn(), setWindowOpenHandler: vi.fn() }
    loadURL = vi.fn(() => Promise.resolve())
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

const helper = vi.hoisted(() => ({ startHelper: vi.fn(), stop: vi.fn() }))

vi.mock('electron', () => electron.module)
vi.mock('./helper.ts', () => ({ startHelper: helper.startHelper }))

const flush = () => new Promise((resolve) => setTimeout(resolve, 10))

beforeEach(() => {
  vi.resetModules()
  electron.handlers.clear()
  electron.windows.length = 0
  electron.state.lock = true
  helper.startHelper.mockReset()
  helper.startHelper.mockResolvedValue({ hello: { port: 5555 }, stop: helper.stop })
  helper.stop.mockReset()
  electron.module.app.quit.mockReset()
})

afterEach(() => vi.clearAllMocks())

describe('main', () => {
  it('opens one window on the helper origin and stops the helper when the app quits', async () => {
    await import('./main.ts')
    await flush()
    expect(helper.startHelper).toHaveBeenCalledTimes(1)
    expect(electron.windows).toHaveLength(1)
    expect((electron.windows[0].loadURL as ReturnType<typeof vi.fn>).mock.calls[0][0]).toBe('http://127.0.0.1:5555/')
    electron.handlers.get('before-quit')?.()
    expect(helper.stop).toHaveBeenCalledTimes(1)
  })

  it('T14.04 gives the helper the user-data folder as CC_DATA, and CC_DATA wins when it is set', async () => {
    const saved = process.env.CC_DATA
    delete process.env.CC_DATA
    try {
      await import('./main.ts')
      await flush()
      const given = helper.startHelper.mock.calls[0][0] as { env: NodeJS.ProcessEnv; pipe: string }
      expect(given.env.CC_DATA).toBe(path.join('C:/Users/me/AppData/Roaming/Command Center', 'data'))

      vi.resetModules()
      helper.startHelper.mockClear()
      process.env.CC_DATA = path.resolve('C:/somewhere/else')
      await import('./main.ts')
      await flush()
      expect((helper.startHelper.mock.calls[0][0] as { env: NodeJS.ProcessEnv }).env.CC_DATA).toBe(path.resolve('C:/somewhere/else'))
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
    expect(helper.startHelper.mock.calls[0]![0].env.PATH).toBe(process.env.PATH)
  })

  it('a second instance focuses the existing window and starts no helper', async () => {
    await import('./main.ts')
    await flush()
    const window = electron.windows[0]
    electron.handlers.get('second-instance')?.()
    expect(window.focus).toHaveBeenCalledTimes(1)
    expect(helper.startHelper).toHaveBeenCalledTimes(1)
    expect(electron.windows).toHaveLength(1)

    // The launch that does not get the lock quits at once and creates nothing.
    vi.resetModules()
    electron.windows.length = 0
    helper.startHelper.mockClear()
    electron.state.lock = false
    await import('./main.ts')
    await flush()
    expect(electron.module.app.quit).toHaveBeenCalled()
    expect(helper.startHelper).not.toHaveBeenCalled()
    expect(electron.windows).toHaveLength(0)
  })

  it('shows the reason instead of a blank page when the helper does not start', async () => {
    helper.startHelper.mockRejectedValue(new Error('it did not answer within 10 seconds (no answer)'))
    await import('./main.ts')
    await flush()
    const url = (electron.windows[0].loadURL as ReturnType<typeof vi.fn>).mock.calls[0][0] as string
    expect(url.startsWith('data:text/html')).toBe(true)
    expect(decodeURIComponent(url)).toContain('Couldn’t start the background helper: it did not answer within 10 seconds')
  })
})
