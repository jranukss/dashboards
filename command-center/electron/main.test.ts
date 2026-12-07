import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Handler = (...args: unknown[]) => unknown

const menu = vi.hoisted(() => ({ buildFromTemplate: vi.fn((template: unknown) => ({ template })), setApplicationMenu: vi.fn() }))

const electron = vi.hoisted(() => {
  const handlers = new Map<string, Handler>()
  const ipc = new Map<string, Handler>()
  const windows: Array<Record<string, ReturnType<typeof vi.fn> | unknown>> = []
  const trays: FakeTray[] = []
  const state = { lock: true }
  const notifications: Array<{ options: { title: string; body: string }; show: ReturnType<typeof vi.fn>; click(): void }> = []
  class FakeNotification {
    show = vi.fn()
    private clicked: () => void = () => undefined
    options: { title: string; body: string }
    constructor(options: { title: string; body: string }) {
      this.options = options
      notifications.push(this)
    }
    on(event: string, listener: () => void) {
      if (event === 'click') this.clicked = listener
    }
    click() {
      this.clicked()
    }
  }
  class FakeTray {
    destroyed = false
    setToolTip = vi.fn()
    setContextMenu = vi.fn()
    setImage = vi.fn()
    on = vi.fn()
    destroy = vi.fn(() => void (this.destroyed = true))
    isDestroyed = () => this.destroyed
    image: unknown
    constructor(image: unknown) {
      this.image = image
      trays.push(this)
    }
  }
  class FakeWindow {
    loadURL = vi.fn(() => Promise.resolve())
    destroyed = false
    isDestroyed = () => this.destroyed
    currentUrl = 'http://127.0.0.1:5555/'
    webContents = { session: { setPermissionRequestHandler: vi.fn() }, on: vi.fn(), setWindowOpenHandler: vi.fn(), send: vi.fn(), getURL: () => this.currentUrl }
    loadFile = vi.fn((_file: string, _options?: { query: Record<string, string> }) => Promise.resolve())
    isMinimized = vi.fn(() => false)
    isVisible = vi.fn(() => true)
    isFocused = vi.fn(() => true)
    on = vi.fn()
    restore = vi.fn()
    show = vi.fn()
    focus = vi.fn()
    constructor() {
      windows.push(this as never)
    }
  }
  return {
    handlers,
    ipc,
    windows,
    trays,
    state,
    notifications,
    module: {
      app: {
        requestSingleInstanceLock: vi.fn(() => state.lock),
        quit: vi.fn(),
        exit: vi.fn(),
        on: vi.fn((name: string, handler: Handler) => handlers.set(name, handler)),
        whenReady: vi.fn(() => Promise.resolve()),
        getPath: vi.fn(() => 'C:/Users/me/AppData/Roaming/Command Center'),
        isPackaged: false,
        dock: { setBadge: vi.fn() },
      },
      nativeTheme: { shouldUseDarkColors: false, on: vi.fn(), off: vi.fn() },
      BrowserWindow: FakeWindow,
      Tray: FakeTray,
      Notification: FakeNotification,
      nativeImage: { createFromPath: vi.fn((file: string) => ({ file, setTemplateImage: vi.fn(), isEmpty: () => false })) },
      shell: { openExternal: vi.fn() },
      clipboard: { writeText: vi.fn() },
      dialog: { showOpenDialog: vi.fn(() => Promise.resolve({ canceled: false, filePaths: ['C:\\Picked'] })) },
      ipcMain: { handle: vi.fn((channel: string, handler: Handler) => ipc.set(channel, handler)) },
      Menu: menu,
    },
  }
})

const helper = vi.hoisted(() => ({
  ensureHelper: vi.fn(),
  superviseHelper: vi.fn(),
  stopAndWait: vi.fn(),
  readActivity: vi.fn(),
  watchOutdated: vi.fn(),
  HelperError: class HelperError extends Error {} as new (message: string) => Error & { kind?: string },
}))
const cli = vi.hoisted(() => ({ stopHelperCommand: vi.fn(() => Promise.resolve(true)), wantsStop: (argv: string[]) => argv.includes('--stop-helper') }))

vi.mock('electron', () => electron.module)
vi.mock('./helper.ts', () => ({ ensureHelper: helper.ensureHelper, superviseHelper: helper.superviseHelper, stopAndWait: helper.stopAndWait, readActivity: helper.readActivity, watchOutdated: helper.watchOutdated, HelperError: helper.HelperError }))
vi.mock('./cli.ts', () => cli)

const flush = () => new Promise((resolve) => setTimeout(resolve, 10))

beforeEach(() => {
  vi.resetModules()
  electron.handlers.clear()
  electron.ipc.clear()
  electron.windows.length = 0
  electron.trays.length = 0
  electron.notifications.length = 0
  electron.state.lock = true
  helper.ensureHelper.mockReset()
  helper.superviseHelper.mockReset()
  helper.superviseHelper.mockReturnValue({ expectExit: vi.fn(), stop: vi.fn(), replace: vi.fn(async () => ({ hello: { port: 6666 }, adopted: false })) })
  helper.watchOutdated.mockReset()
  helper.watchOutdated.mockReturnValue({ stop: vi.fn() })
  helper.readActivity.mockReset()
  helper.stopAndWait.mockReset()
  cli.stopHelperCommand.mockClear()
  helper.ensureHelper.mockResolvedValue({ hello: { port: 5555 }, adopted: false })
  electron.module.clipboard.writeText.mockClear()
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
    const pick = electron.ipc.get('cc:pick-folder')!
    expect(await pick({ senderFrame: { url: 'http://127.0.0.1:5555/projects' } })).toEqual({ path: 'C:\\Picked' })
    expect(electron.module.dialog.showOpenDialog).toHaveBeenCalledWith(electron.windows[0], { properties: ['openDirectory'] })
    await expect(pick({ senderFrame: { url: 'http://127.0.0.1:9999/' } })).rejects.toThrow('refused')
  })

  it('T14.05 refuses cc:pick-folder when the helper did not start (the notice page is a file)', async () => {
    helper.ensureHelper.mockRejectedValue(new Error('no helper'))
    await import('./main.ts')
    await flush()
    await expect(electron.ipc.get('cc:pick-folder')!({ senderFrame: { url: 'http://127.0.0.1:5555/' } })).rejects.toThrow('refused')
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

  describe('T20.08 the tray and closing the window', () => {
    const onPlatform = async (platform: NodeJS.Platform, run: () => Promise<void>) => {
      const real = Object.getOwnPropertyDescriptor(process, 'platform')!
      Object.defineProperty(process, 'platform', { value: platform })
      try {
        await run()
      } finally {
        Object.defineProperty(process, 'platform', real)
      }
    }

    it('window-all-closed quits on Windows and leaves the app running on macOS (AC 2, AC 3)', async () => {
      await onPlatform('win32', async () => {
        await import('./main.ts')
        await flush()
        electron.handlers.get('window-all-closed')!()
        expect(electron.module.app.quit).toHaveBeenCalledTimes(1)
      })
      vi.resetModules()
      electron.module.app.quit.mockReset()
      await onPlatform('darwin', async () => {
        await import('./main.ts')
        await flush()
        electron.handlers.get('window-all-closed')!()
        expect(electron.module.app.quit).not.toHaveBeenCalled()
      })
    })

    it('makes one tray with the image and tooltip, and removes it when the app quits (AC 1, AC 6)', async () => {
      await import('./main.ts')
      await flush()
      expect(electron.trays).toHaveLength(1)
      expect(electron.trays[0].setToolTip).toHaveBeenCalledWith('Command Center')
      expect(electron.module.nativeImage.createFromPath).toHaveBeenCalledWith(expect.stringContaining(path.join('build', 'tray', 'tray.ico')))
      electron.handlers.get('will-quit')!()
      expect(electron.trays[0].destroy).toHaveBeenCalledTimes(1)
    })

    it('makes no tray on linux and quits when the window closes (AC 10, negative)', async () => {
      await onPlatform('linux', async () => {
        await import('./main.ts')
        await flush()
        expect(electron.trays).toHaveLength(0)
        electron.handlers.get('window-all-closed')!()
        expect(electron.module.app.quit).toHaveBeenCalledTimes(1)
      })
    })

    it('the test seam is there only when CC_TEST is 1', async () => {
      const seam = () => (globalThis as { __ccTray?: { labels(): string[] } }).__ccTray
      delete (globalThis as { __ccTray?: unknown }).__ccTray
      await import('./main.ts')
      await flush()
      expect(seam()).toBeUndefined()
      vi.resetModules()
      process.env.CC_TEST = '1'
      try {
        await import('./main.ts')
        await flush()
        expect(seam()!.labels()).toEqual(['Open Command Center', '-', 'Quit and stop Claude…', 'Quit'])
      } finally {
        delete process.env.CC_TEST
        delete (globalThis as { __ccTray?: unknown }).__ccTray
      }
    })

    it('Quit and stop Claude… in the tray asks for the confirm; with no helper it just quits (AC 7)', async () => {
      process.env.CC_TEST = '1'
      try {
        await import('./main.ts')
        await flush()
        ;(globalThis as { __ccTray?: { click(label: string): void } }).__ccTray!.click('Quit and stop Claude…')
        await flush()
        expect((electron.windows[0] as unknown as { webContents: { send: ReturnType<typeof vi.fn> } }).webContents.send).toHaveBeenCalledWith('cc:command', 'confirm-quit-and-stop')
        expect(electron.module.app.quit).not.toHaveBeenCalled()
      } finally {
        delete process.env.CC_TEST
        delete (globalThis as { __ccTray?: unknown }).__ccTray
      }
    })

    it('macOS Dock click with no window ensures the helper through the supervisor, then loads the last page (AC 5)', async () => {
      await onPlatform('darwin', async () => {
        await import('./main.ts')
        await flush()
        const first = electron.windows[0] as unknown as { destroyed: boolean; webContents: { on: ReturnType<typeof vi.fn> } }
        const navigated = first.webContents.on.mock.calls.find((call) => call[0] === 'did-navigate-in-page')![1] as (event: unknown, url: string) => void
        navigated({}, 'http://127.0.0.1:5555/settings?tab=machine')
        first.destroyed = true
        const retry = vi.fn(async () => ({ hello: { port: 6666 }, adopted: false }))
        ;(helper.superviseHelper.mock.results[0]!.value as { retry: typeof retry }).retry = retry
        electron.handlers.get('activate')!()
        await flush()
        expect(retry).toHaveBeenCalledTimes(1)
        expect(electron.windows).toHaveLength(2)
        const second = electron.windows[1] as unknown as { loadURL: ReturnType<typeof vi.fn>; focus: ReturnType<typeof vi.fn> }
        expect(second.loadURL).toHaveBeenCalledExactlyOnceWith('http://127.0.0.1:6666/settings?tab=machine')
        expect(second.focus).toHaveBeenCalled()
      })
    })

    it('a second launch brings the window forward; a closed window with no helper shows the helper page (negative)', async () => {
      await onPlatform('darwin', async () => {
        await import('./main.ts')
        await flush()
        ;(electron.windows[0] as unknown as { destroyed: boolean }).destroyed = true
        const retry = vi.fn(async () => {
          throw Object.assign(new helper.HelperError('it did not answer'), { kind: 'start-failed' })
        })
        ;(helper.superviseHelper.mock.results[0]!.value as { retry: typeof retry }).retry = retry
        electron.handlers.get('second-instance')!()
        await flush()
        expect(electron.windows).toHaveLength(2)
        expect((electron.windows[1] as unknown as { loadFile: ReturnType<typeof vi.fn> }).loadFile).toHaveBeenCalledWith(expect.any(String), { query: { state: 'cant-start' } })
      })
    })

    describe('T20.09 attention', () => {
      type Pushes = { onPush(push: unknown): void; onDisconnect(): void }
      type Win = { isFocused: ReturnType<typeof vi.fn>; isVisible: ReturnType<typeof vi.fn>; on: ReturnType<typeof vi.fn> }
      const pushes = () => helper.superviseHelper.mock.calls[0][0] as Pushes
      const windowEvent = (name: string) => (electron.windows[0] as unknown as Win).on.mock.calls.find((call) => call[0] === name)![1] as () => void
      const tooltip = () => electron.trays[0].setToolTip.mock.lastCall![0]
      const waiting = (waitingCount: number, working = waitingCount) => ({ cmd: 'attention', waiting: waitingCount, working, notify: false })
      const finished = (archived = false) => ({ cmd: 'notify', kind: 'finished', sessionId: 's', title: 't', archived })

      it("the helper's numbers reach the tray: image, tooltip and the Dock badge on macOS only (AC 1, AC 1a, AC 4b)", async () => {
        await onPlatform('darwin', async () => {
          await import('./main.ts')
          await flush()
          pushes().onPush(waiting(1))
          await flush()
          expect(tooltip()).toBe('Command Center · 1 waiting for you')
          expect(electron.trays[0].setImage).toHaveBeenCalled()
          expect(electron.module.app.dock.setBadge).toHaveBeenLastCalledWith('1')
          pushes().onPush(waiting(120))
          expect(electron.module.app.dock.setBadge).toHaveBeenLastCalledWith('99+')
          pushes().onPush(waiting(0, 1))
          expect(electron.module.app.dock.setBadge).toHaveBeenLastCalledWith('')
          await flush()
          expect(tooltip()).toBe('Command Center')
        })
        electron.module.app.dock.setBadge.mockClear()
        await onPlatform('win32', async () => {
          vi.resetModules()
          helper.superviseHelper.mockClear()
          electron.trays.length = 0
          electron.windows.length = 0
          await import('./main.ts')
          await flush()
          pushes().onPush(waiting(2))
          await flush()
          expect(tooltip()).toBe('Command Center · 2 waiting for you')
          expect(electron.module.app.dock.setBadge).not.toHaveBeenCalled()
        })
      })

      it('a finished turn shows attention unless the window is visible and focused; focus clears it; an archived one is ignored (AC 3, AC 3a, AC 4)', async () => {
        await import('./main.ts')
        await flush()
        const win = electron.windows[0] as unknown as Win
        // Focused: nothing to tell.
        pushes().onPush(finished())
        await flush()
        expect(electron.trays[0].setToolTip).not.toHaveBeenCalledWith('Command Center · Claude finished')
        // Behind another app.
        win.isFocused.mockReturnValue(false)
        pushes().onPush(finished(true))
        await flush()
        expect(electron.trays[0].setToolTip).not.toHaveBeenCalledWith('Command Center · Claude finished')
        pushes().onPush(finished())
        await flush()
        expect(tooltip()).toBe('Command Center · Claude finished')
        windowEvent('show')()
        await flush()
        expect(tooltip()).toBe('Command Center · Claude finished')
        win.isFocused.mockReturnValue(true)
        windowEvent('focus')()
        await flush()
        expect(tooltip()).toBe('Command Center')
        // A waiting push alone changes nothing: only the numbers do.
        pushes().onPush({ cmd: 'notify', kind: 'waiting', sessionId: 's', title: 't', archived: false })
        await flush()
        expect(tooltip()).toBe('Command Center')
      })

      describe('T20.10 notifications with no window', () => {
        const onDarwin = async (run: () => Promise<void>) => {
          const real = Object.getOwnPropertyDescriptor(process, 'platform')!
          Object.defineProperty(process, 'platform', { value: 'darwin' })
          try {
            await run()
          } finally {
            Object.defineProperty(process, 'platform', real)
          }
        }
        const waitingPush = { cmd: 'notify', kind: 'waiting', sessionId: 's 1', title: 'Write checklist', project: 'Playground', line: 'Run `ls`?', archived: false }
        const switchOn = (on: boolean) => pushes().onPush({ cmd: 'attention', waiting: 0, working: 0, notify: on })
        const closeWindow = () => void ((electron.windows[0] as unknown as { destroyed: boolean }).destroyed = true)

        it('posts with the window closed and the switch on, and a click opens the window on that session with the card focus (AC 1, AC 3)', async () => {
          await onDarwin(async () => {
            await import('./main.ts')
            await flush()
            switchOn(true)
            closeWindow()
            ;(helper.superviseHelper.mock.results[0]!.value as { retry: unknown }).retry = vi.fn(async () => ({ hello: { port: 6666 }, adopted: false }))
            pushes().onPush(waitingPush)
            expect(electron.notifications).toHaveLength(1)
            expect(electron.notifications[0]!.options).toEqual({ title: 'Claude needs an answer', body: 'Write checklist · Playground — Run `ls`?' })
            expect(electron.notifications[0]!.show).toHaveBeenCalledTimes(1)
            electron.notifications[0]!.click()
            await flush()
            expect(electron.windows).toHaveLength(2)
            expect((electron.windows[1] as unknown as { webContents: { send: ReturnType<typeof vi.fn> } }).webContents.send).toHaveBeenCalledWith('cc:command', { type: 'open-session', sessionId: 's 1', focus: 'card' })
          })
        })

        it('posts nothing while a window exists, with the switch off, or for an archived project (AC 4, AC 5, negative)', async () => {
          await onDarwin(async () => {
            await import('./main.ts')
            await flush()
            switchOn(true)
            pushes().onPush(waitingPush)
            expect(electron.notifications).toHaveLength(0)
            closeWindow()
            switchOn(false)
            pushes().onPush(waitingPush)
            switchOn(true)
            pushes().onPush({ ...waitingPush, archived: true })
            expect(electron.notifications).toHaveLength(0)
          })
        })

        it('posts nothing on Windows even with no window and the switch on (AC 6, negative)', async () => {
          await import('./main.ts')
          await flush()
          switchOn(true)
          closeWindow()
          pushes().onPush(waitingPush)
          expect(electron.notifications).toHaveLength(0)
        })

        it('CC_TEST records what would be posted instead of showing it, and CC_NOTIFY_PLATFORM stands in for the platform', async () => {
          process.env.CC_TEST = '1'
          process.env.CC_NOTIFY_PLATFORM = 'darwin'
          delete (globalThis as { __ccNotifications?: unknown }).__ccNotifications
          try {
            await import('./main.ts')
            await flush()
            switchOn(true)
            closeWindow()
            pushes().onPush(waitingPush)
            expect(electron.notifications).toHaveLength(0)
            expect((globalThis as { __ccNotifications?: unknown[] }).__ccNotifications).toEqual([{ title: 'Claude needs an answer', body: 'Write checklist · Playground — Run `ls`?' }])
          } finally {
            delete process.env.CC_TEST
            delete process.env.CC_NOTIFY_PLATFORM
            delete (globalThis as { __ccNotifications?: unknown }).__ccNotifications
            delete (globalThis as { __ccTray?: unknown }).__ccTray
          }
        })
      })

      it('a watch that closed with no exiting turns the numbers off (AC 5)', async () => {
        await import('./main.ts')
        await flush()
        pushes().onPush(waiting(1))
        await flush()
        expect(tooltip()).toBe('Command Center · 1 waiting for you')
        pushes().onDisconnect()
        await flush()
        expect(tooltip()).toBe('Command Center')
      })
    })
  })

  describe('T20.05 the whole-window helper page', () => {
    const startupPage = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'renderer', 'electron', 'startup', 'index.html')
    const logPath = path.join('C:/Users/me/AppData/Roaming/Command Center', 'data', 'logs', 'host.log')
    const onStartup = (channel: string, url = pathToFileURL(startupPage).href) => electron.ipc.get(channel)!({ senderFrame: { url } } as never)
    const failStart = (kind: string, message: string) => helper.ensureHelper.mockRejectedValueOnce(Object.assign(new helper.HelperError(message), { kind }))

    it('shows C-HLP-12 as the startup file with its state in the query, and the reason and log path only through the preload (AC 1)', async () => {
      failStart('start-failed', 'it did not answer within 10 seconds (no answer)')
      await import('./main.ts')
      await flush()
      const window = electron.windows[0]
      expect(window.loadURL).not.toHaveBeenCalled()
      expect(window.loadFile).toHaveBeenCalledExactlyOnceWith(path.resolve(startupPage), { query: { state: 'cant-start' } })
      expect(await onStartup('cc:startup-info')).toEqual({ reason: 'it did not answer within 10 seconds (no answer)', logPath })
    })

    it('shows C-HLP-14 when the helper cannot be told apart from a dead one, and starts nothing (AC 4)', async () => {
      failStart('cannot-tell', 'The helper did not answer in time')
      await import('./main.ts')
      await flush()
      expect(electron.windows[0].loadFile).toHaveBeenCalledExactlyOnceWith(expect.any(String), { query: { state: 'cant-tell' } })
      expect(helper.ensureHelper).toHaveBeenCalledTimes(1)
    })

    it('refuses its calls from the helper origin and from other files (AC 6, negative)', async () => {
      failStart('start-failed', 'no')
      await import('./main.ts')
      await flush()
      for (const url of ['http://127.0.0.1:5555/', pathToFileURL(path.join(path.dirname(startupPage), 'other.html')).href]) {
        expect(() => onStartup('cc:startup-retry', url)).toThrow('Not the startup page')
        expect(() => onStartup('cc:startup-copy-log-path', url)).toThrow('Not the startup page')
      }
      expect(helper.ensureHelper).toHaveBeenCalledTimes(1)
      expect(electron.module.clipboard.writeText).not.toHaveBeenCalled()
    })

    it('Try again after a first failure starts the helper, watches it and loads its origin (AC 2)', async () => {
      failStart('start-failed', 'it exited with code 1')
      await import('./main.ts')
      await flush()
      expect(helper.superviseHelper).not.toHaveBeenCalled()
      expect(await onStartup('cc:startup-retry')).toEqual({ ok: true })
      expect(helper.ensureHelper).toHaveBeenCalledTimes(2)
      expect(helper.superviseHelper).toHaveBeenCalledTimes(1)
      expect(electron.windows[0].loadURL).toHaveBeenCalledExactlyOnceWith('http://127.0.0.1:5555/')
    })

    it('Try again that fails answers the new reason, shows it again on a reload, and starts no watch (AC 3, negative)', async () => {
      failStart('start-failed', 'it exited with code 1')
      failStart('cannot-tell', 'access denied')
      await import('./main.ts')
      await flush()
      expect(await onStartup('cc:startup-retry')).toEqual({ ok: false, state: 'cant-tell', reason: 'access denied' })
      expect(await onStartup('cc:startup-info')).toEqual({ reason: 'access denied', logPath })
      expect(helper.superviseHelper).not.toHaveBeenCalled()
      expect(electron.windows[0].loadURL).not.toHaveBeenCalled()
    })

    it('after a give-up the supervisor retries, and the window loads on the new helper through it (AC 4)', async () => {
      await import('./main.ts')
      await flush()
      const retry = vi.fn(async () => ({ hello: { port: 6666 }, adopted: false }))
      ;(helper.superviseHelper.mock.results[0]!.value as { retry: typeof retry }).retry = retry
      ;(helper.superviseHelper.mock.calls[0][0] as { onGiveUp: (kind: string, reason: string) => void }).onGiveUp('keeps-stopping', 'It stopped 3 times in a minute, so Command Center stopped restarting it.')
      await flush()
      expect(electron.windows[0].loadFile).toHaveBeenLastCalledWith(expect.any(String), { query: { state: 'keeps-stopping' } })
      expect(await onStartup('cc:startup-info')).toEqual({ reason: 'It stopped 3 times in a minute, so Command Center stopped restarting it.', logPath })
      expect(await onStartup('cc:startup-retry')).toEqual({ ok: true })
      expect(retry).toHaveBeenCalledTimes(1)
      expect(helper.ensureHelper).toHaveBeenCalledTimes(1)
    })

    it('Copy log path writes the log path to the clipboard (AC 5)', async () => {
      failStart('start-failed', 'no')
      await import('./main.ts')
      await flush()
      expect(await onStartup('cc:startup-copy-log-path')).toEqual({ ok: true })
      expect(electron.module.clipboard.writeText).toHaveBeenCalledExactlyOnceWith(logPath)
    })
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
  })

  describe('T20.03 stopping and replacing the helper', () => {
    type Replacing = { replace: ReturnType<typeof vi.fn> }
    type Watching = { sessions: number; read: () => Promise<number | undefined>; replace: () => Promise<void>; onChange: (state: unknown) => void }
    const ourPage = { senderFrame: { url: 'http://127.0.0.1:5555/settings' } }
    const call = (channel: string, event: unknown = ourPage) => electron.ipc.get(channel)!(event as never)
    const supervisor = () => helper.superviseHelper.mock.results[0]!.value as Replacing
    const windowOne = () => electron.windows[0] as unknown as { webContents: { send: ReturnType<typeof vi.fn> } }

    it('gives the helper the app version to compare with', async () => {
      await import('./main.ts')
      await flush()
      expect(helper.ensureHelper.mock.calls[0][0].version).toEqual(expect.any(String))
    })

    it('--stop-helper stops the helper on its pipe, opens no window and takes no instance lock, then exits 0 (AC 5)', async () => {
      const argv = process.argv
      process.argv = [...argv, '--stop-helper']
      try {
        await import('./main.ts')
        await flush()
        expect(cli.stopHelperCommand).toHaveBeenCalledTimes(1)
        expect(cli.stopHelperCommand).toHaveBeenCalledWith(expect.stringMatching(/command-center-host-|host\.sock$/))
        expect(electron.module.app.exit).toHaveBeenCalledWith(0)
        expect(electron.module.app.requestSingleInstanceLock).not.toHaveBeenCalled()
        expect(helper.ensureHelper).not.toHaveBeenCalled()
        expect(electron.windows).toHaveLength(0)
      } finally {
        process.argv = argv
      }
    })

    it('exits 0 even when the stop could not be done (negative: the installer must not be held up)', async () => {
      cli.stopHelperCommand.mockResolvedValueOnce(false)
      const argv = process.argv
      process.argv = [...argv, '--stop-helper']
      try {
        await import('./main.ts')
        await flush()
        expect(electron.module.app.exit).toHaveBeenCalledWith(0)
      } finally {
        process.argv = argv
      }
    })

    it('a normal launch starts no stop command (negative)', async () => {
      await import('./main.ts')
      await flush()
      expect(cli.stopHelperCommand).not.toHaveBeenCalled()
      expect(electron.module.app.exit).not.toHaveBeenCalled()
    })

    it('adopting a busy old helper raises the update flag, watches it, and tells the window when it changes (AC 4)', async () => {
      helper.ensureHelper.mockResolvedValue({ hello: { port: 5555 }, adopted: true, outdated: { sessions: 2 } })
      await import('./main.ts')
      await flush()
      expect(helper.watchOutdated).toHaveBeenCalledTimes(1)
      const watching = helper.watchOutdated.mock.calls[0][0] as Watching
      expect(watching.sessions).toBe(2)
      watching.onChange({ pending: true, sessions: 1 })
      expect(windowOne().webContents.send).toHaveBeenCalledWith('cc:helper:updated', { pending: true, sessions: 1 })
      expect(await call('cc:helper:update')).toEqual({ pending: true, sessions: 1 })
      // Its idle moment: the helper is replaced through the supervisor, with the stop that waits for the pipe.
      helper.stopAndWait.mockResolvedValue(undefined)
      await watching.replace()
      expect(supervisor().replace).toHaveBeenCalledTimes(1)
      await supervisor().replace.mock.calls[0][0]()
      expect(helper.stopAndWait).toHaveBeenCalledWith(helper.ensureHelper.mock.calls[0][0].pipe)
    })

    it('a helper of this version raises no flag and starts no watch (negative)', async () => {
      await import('./main.ts')
      await flush()
      expect(helper.watchOutdated).not.toHaveBeenCalled()
      expect(await call('cc:helper:update')).toEqual({ pending: false, sessions: 0 })
    })

    it('the page\'s restart counts what was working, stops the watch, replaces the helper, and leaves the notice for the page that loads (AC 1)', async () => {
      helper.ensureHelper.mockResolvedValue({ hello: { port: 5555 }, adopted: true, outdated: { sessions: 2 } })
      const stopWatch = vi.fn()
      helper.watchOutdated.mockReturnValue({ stop: stopWatch })
      helper.readActivity.mockResolvedValue(2)
      await import('./main.ts')
      await flush()
      expect(await call('cc:helper:restart')).toBeUndefined()
      expect(helper.readActivity).toHaveBeenCalledWith({ port: 5555 })
      expect(stopWatch).toHaveBeenCalled()
      expect(supervisor().replace).toHaveBeenCalledTimes(1)
      expect(windowOne().webContents.send).toHaveBeenLastCalledWith('cc:helper:updated', { pending: false, sessions: 0 })
      expect(await call('cc:helper:restarted')).toEqual({ stopped: 2 })
      // Told once: the next page has nothing to announce (negative).
      expect(await call('cc:helper:restarted')).toBeNull()
    })

    it('a restart that fails answers with the reason and leaves no notice (negative)', async () => {
      helper.readActivity.mockResolvedValue(1)
      await import('./main.ts')
      await flush()
      supervisor().replace.mockRejectedValueOnce(new Error('the helper did not stop'))
      expect(await call('cc:helper:restart')).toEqual({ ok: false, error: 'the helper did not stop' })
      expect(await call('cc:helper:restarted')).toBeNull()
    })

    it('a helper it cannot read counts as no sessions stopped', async () => {
      helper.readActivity.mockResolvedValue(undefined)
      await import('./main.ts')
      await flush()
      await call('cc:helper:restart')
      expect(await call('cc:helper:restarted')).toEqual({ stopped: 0 })
    })

    it('answers nobody but the app\'s own page (negative)', async () => {
      await import('./main.ts')
      await flush()
      expect(() => call('cc:helper:restart', { senderFrame: { url: 'https://example.com/' } })).toThrow('Not the app')
      expect(supervisor().replace).not.toHaveBeenCalled()
    })
  })

  describe('T20.06 quit and stop Claude', () => {
    type Item = { label?: string; click?: () => void; submenu?: Item[] }
    const menuItem = (label: string): Item => {
      const template = menu.buildFromTemplate.mock.calls[0]![0] as Item[]
      return template.flatMap((top) => top.submenu ?? []).find((item) => item.label === label)!
    }
    const ours = { senderFrame: { url: 'http://127.0.0.1:5555/settings' } }

    it('the menu item brings the window forward and asks it for the confirm when sessions work or wait (AC 7)', async () => {
      helper.readActivity.mockResolvedValue(2)
      await import('./main.ts')
      await flush()
      menuItem('Quit and stop Claude…').click!()
      await flush()
      const window = electron.windows[0] as unknown as { webContents: { send: ReturnType<typeof vi.fn> }; focus: ReturnType<typeof vi.fn> }
      expect(window.webContents.send).toHaveBeenCalledWith('cc:command', 'confirm-quit-and-stop')
      expect(window.focus).toHaveBeenCalled()
      expect(electron.module.app.quit).not.toHaveBeenCalled()
    })

    it('a command is never sent to a page that is not the helper origin (negative)', async () => {
      helper.readActivity.mockResolvedValue(2)
      await import('./main.ts')
      await flush()
      ;(electron.windows[0] as unknown as { currentUrl: string }).currentUrl = 'file:///C:/notice.html'
      menuItem('Quit and stop Claude…').click!()
      await flush()
      expect((electron.windows[0] as unknown as { webContents: { send: ReturnType<typeof vi.fn> } }).webContents.send).not.toHaveBeenCalled()
    })

    it('with no helper the menu item just quits (negative)', async () => {
      helper.ensureHelper.mockRejectedValue(Object.assign(new helper.HelperError('no'), { kind: 'start-failed' }))
      await import('./main.ts')
      await flush()
      menuItem('Quit and stop Claude…').click!()
      expect(electron.module.app.quit).toHaveBeenCalledTimes(1)
    })

    it('registers the page calls, for the app own page only (negative)', async () => {
      await import('./main.ts')
      await flush()
      expect(electron.ipc.has('cc:helper:quit-and-stop')).toBe(true)
      expect(electron.ipc.has('cc:helper:cancel-quit-and-stop')).toBe(true)
      expect(() => electron.ipc.get('cc:helper:quit-and-stop')!({ senderFrame: { url: 'https://example.com/' } })).toThrow('Not the app')
      expect(() => electron.ipc.get('cc:helper:cancel-quit-and-stop')!(ours)).not.toThrow()
    })
  })
})
