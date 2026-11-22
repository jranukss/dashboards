import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Handler = (...args: unknown[]) => unknown

const menu = vi.hoisted(() => ({ buildFromTemplate: vi.fn((template: unknown) => ({ template })), setApplicationMenu: vi.fn() }))

const electron = vi.hoisted(() => {
  const handlers = new Map<string, Handler>()
  const ipcHandlers = new Map<string, Handler>()
  const windows: Array<Record<string, ReturnType<typeof vi.fn> | unknown>> = []
  const state = { lock: true }
  class FakeWindow {
    webContents = { session: { setPermissionRequestHandler: vi.fn() }, on: vi.fn(), setWindowOpenHandler: vi.fn() }
    loadURL = vi.fn(() => Promise.resolve())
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
    ipcHandlers,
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
      ipcMain: { handle: vi.fn((name: string, handler: Handler) => ipcHandlers.set(name, handler)) },
      dialog: { showOpenDialog: vi.fn(() => Promise.resolve({ canceled: false, filePaths: ['C:\\Picked'] })) },
      Menu: menu,
    },
  }
})

const helper = vi.hoisted(() => ({ ensureHelper: vi.fn(), HelperError: class HelperError extends Error {} as new (message: string) => Error & { kind?: string } }))
const files = vi.hoisted(() => ({ mkdir: vi.fn(() => Promise.resolve()), writeFile: vi.fn(() => Promise.resolve()) }))

vi.mock('electron', () => electron.module)
vi.mock('./helper.ts', () => ({ ensureHelper: helper.ensureHelper, HelperError: helper.HelperError }))
vi.mock('node:fs/promises', () => files)

const flush = () => new Promise((resolve) => setTimeout(resolve, 10))

beforeEach(() => {
  vi.resetModules()
  electron.handlers.clear()
  electron.ipcHandlers.clear()
  electron.windows.length = 0
  electron.state.lock = true
  helper.ensureHelper.mockReset()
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

  it('T14.05 answers cc:pick-folder from the helper origin with the window as the dialog owner, and refuses another origin', async () => {
    await import('./main.ts')
    await flush()
    const pick = electron.ipcHandlers.get('cc:pick-folder')!
    expect(await pick({ senderFrame: { url: 'http://127.0.0.1:5555/projects' } })).toEqual({ path: 'C:\\Picked' })
    expect(electron.module.dialog.showOpenDialog).toHaveBeenCalledWith(electron.windows[0], { properties: ['openDirectory'] })
    await expect(pick({ senderFrame: { url: 'http://127.0.0.1:9999/' } })).rejects.toThrow('refused')
  })

  it('T14.05 refuses cc:pick-folder when the helper did not start (the notice page is a file)', async () => {
    helper.ensureHelper.mockRejectedValue(new Error('no helper'))
    await import('./main.ts')
    await flush()
    await expect(electron.ipcHandlers.get('cc:pick-folder')!({ senderFrame: { url: 'http://127.0.0.1:5555/' } })).rejects.toThrow('refused')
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
})
