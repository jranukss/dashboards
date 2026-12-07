/**
 * The app's main process (ADR-013 amended): one instance per user, one window, and the helper
 * (host/main.ts) that runs the v1 server. The window loads the helper's origin, so the page, the
 * API, SSE and the localhost guard behave as they did in the browser.
 *
 * T20.01: the helper is detached and outlives the app. Every launch adopts the one that runs, or starts one,
 * and quitting leaves it running (ADR-020).
 *
 * T20.02: while the app runs, a helper that dies is started again (electron/helper.ts `superviseHelper`). The watch
 * does not depend on a window; a new helper has a new port, so a window that exists is loaded on it.
 *
 * T20.03: a helper of another app version is replaced when idle and kept, with the update banner, when busy. The page asks main (shared/bridge.ts)
 * to restart the helper, since the helper cannot restart itself. `--stop-helper` stops the helper and exits with no window.
 *
 * T20.06: Quit and stop Claude (electron/quitAndStop.ts): the app menu and Settings ask for it, the page draws the confirm, and main stops every Claude
 * process and the helper, then quits with no fresh helper.
 *
 * T20.05: when the helper cannot start, keeps stopping or cannot be told apart from dead, the window shows the app's own helper page (a file, src/startup)
 * with Try again and Copy log path; its calls are answered in electron/ipc/startup.ts, for that file only.
 *
 * T20.08: a tray icon while the app runs (electron/tray.ts) and Orca's close behaviour (electron/windowLifecycle.ts): on Windows closing the window quits the app and the
 * helper keeps the sessions; on macOS the app stays with no window, the crash watch keeps running, and Open (tray, Dock, a second launch) makes a window on the last page.
 *
 * T20.09: the watch on the helper's pipe also subscribes: the tray shows when Claude waits for Juan or finished while he could not see it (electron/attention.ts), and the
 * Dock badge counts what waits (macOS).
 */
import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeImage, nativeTheme, Notification, shell, Tray } from 'electron'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { APP_VERSION } from '../host/version.ts'
import { HELPER_CHANNELS } from '../shared/bridge.ts'
import type { AppCommand, HelperUpdate, StartupInfo } from '../shared/bridge.ts'
import { helperEnv as dataEnv, loadConfig } from '../server/config.ts'
import { controlPath } from '../server/host/control.ts'
import { HOST_LOG_NAME } from '../server/host/hostLog.ts'
import { logTo } from '../server/host/log.ts'
import { helperEnv } from '../server/host/shellEnv.ts'
import { stopHelperCommand, wantsStop } from './cli.ts'
import { createAttention } from './attention.ts'
import { ensureHelper, HelperError, readActivity, stopAndWait, superviseHelper, watchOutdated } from './helper.ts'
import type { EnsureOptions, GiveUp, Helper, HelperPush, Supervisor } from './helper.ts'
import { registerHelperIpc } from './helperIpc.ts'
import { logApp } from './log.ts'
import { registerFocusWindow } from './ipc/focusWindow.ts'
import { registerPickFolder } from './ipc/pickFolder.ts'
import { registerStartupIpc, startupState } from './ipc/startup.ts'
import { menuTemplate } from './menu.ts'
import { createNotifier } from './notify.ts'
import type { NotificationTarget } from './notify.ts'
import { createQuitAndStop } from './quitAndStop.ts'
import type { QuitAndStop } from './quitAndStop.ts'
import { createTray, destroyTray, trayImagePath } from './tray.ts'
import type { TrayHandle } from './tray.ts'
import { restrictPermissions, focusWindow, keepOnOrigin, windowOptions } from './window.ts'
import { createOpenWindow, createRouteMemory, shouldQuitWhenAllWindowsClosed } from './windowLifecycle.ts'

// Built to out/main/index.js, next to host.js and out/preload/.
const here = path.dirname(fileURLToPath(import.meta.url))
const appRoot = path.resolve(here, '..', '..')
/** The whole-window helper page (T20.05): a file of the app, shown when the helper that serves the normal page is not there. */
const STARTUP_PAGE = path.join(here, '..', 'renderer', 'electron', 'startup', 'index.html')

let win: BrowserWindow | undefined
/** The helper the app is using now: a restart replaces it, and a window made later (macOS) loads it. */
let current: Helper | undefined
/** The update flag the page shows (C-HLP-16), and what the restart the page asked for stopped, told once to the page that loads after it (C-HLP-9). */
let update: HelperUpdate = { pending: false, sessions: 0 }
let restarted: { stopped: number } | null = null
/** Quit and stop Claude; set once the helper is up. Without it (the helper could not start) there is nothing to stop, and the menu item just quits. */
let quitStop: QuitAndStop | undefined

/** What the helper page shows (T20.05): the reason and the log path reach it through the preload, never the URL. */
let startup: StartupInfo = { reason: '', logPath: '' }
/** What `open()` works out once: the helper's options and where its log is; it is kept so Try again does not have to read the settings again. */
let prepared: { options: EnsureOptions; dataDir: string; logPath: string } | undefined
let supervisor: Supervisor | undefined
/** The page the last window showed: a window made later (macOS) opens on it. */
const route = createRouteMemory()

/** Shows the whole-window helper page for a failure: `kind` and `reason` are what main knows. */
async function showStartup(window: BrowserWindow, kind: GiveUp, reason: string) {
  startup = { reason, logPath: prepared?.logPath ?? fallbackLogPath() }
  await window.loadFile(STARTUP_PAGE, { query: { state: startupState(kind) } })
}

/** The helper's log, where `prepare` has not found it yet. */
const fallbackLogPath = () => path.join(app.getPath('userData'), 'data', 'logs', HOST_LOG_NAME)

const originOf = (helper: Helper) => `http://127.0.0.1:${helper.hello.port}`

/** Loads the window on a new helper's origin, on the page it was showing (the start page when it showed a notice). */
async function reload(window: BrowserWindow, helper: Helper) {
  let page = '/'
  try {
    const shown = new URL(window.webContents.getURL())
    if (shown.protocol === 'http:') page = `${shown.pathname}${shown.search}${shown.hash}`
  } catch {
    // Nothing shown yet: the start page.
  }
  await window.loadURL(`${originOf(helper)}${page}`)
}

const setUpdate = (state: HelperUpdate) => {
  update = state
  if (win && !win.isDestroyed()) win.webContents.send(HELPER_CHANNELS.updated, state)
}

/** Update banner and restart (T20.03): an old busy helper is watched until it is idle, and the page's restart goes through the supervisor so it is never counted as a crash. */
function wireUpdates(first: Helper, pipe: string, supervisor: ReturnType<typeof superviseHelper>, quit: QuitAndStop) {
  const replaceHelper = async () => void (await supervisor.replace(() => stopAndWait(pipe)))
  let watch: { stop(): void } | undefined
  const flag = (sessions: number) => {
    watch?.stop()
    watch = watchOutdated({ sessions, read: () => readActivity((current ?? first).hello), replace: replaceHelper, onChange: setUpdate })
  }
  if (first.outdated) flag(first.outdated.sessions)
  registerHelperIpc({
    ipc: ipcMain,
    origin: () => originOf(current ?? first),
    update: () => update,
    takeRestarted: () => {
      const told = restarted
      restarted = null
      return told
    },
    quitAndStop: quit.quitAndStop,
    cancelQuitAndStop: quit.cancel,
    async restart() {
      const stopped = (await readActivity((current ?? first).hello)) ?? 0
      watch?.stop()
      // Set before the swap: the window is loaded on the new helper from inside it, and the page asks for this as it opens.
      restarted = { stopped }
      try {
        await replaceHelper()
      } catch (e) {
        restarted = null
        throw e
      }
      setUpdate({ pending: false, sessions: 0 })
    },
  })
}

function newWindow(): BrowserWindow {
  const window = new BrowserWindow(windowOptions(path.join(here, '..', 'preload', 'preload.cjs'), APP_VERSION))
  restrictPermissions(window.webContents.session)
  // Every window, whatever it shows first: the helper's origin, or the helper page when there is no helper (T20.16). `current` is set before a window loads a helper.
  keepOnOrigin(window.webContents, () => (current ? originOf(current) : ''), (url) => shell.openExternal(url), STARTUP_PAGE)
  route.watch(window.webContents)
  // What Juan can see decides whether a finished turn is unseen (T20.09): any change of the window is looked at again.
  const changed = () => attention.windowChanged()
  window.on('show', changed)
  window.on('hide', changed)
  window.on('minimize', changed)
  window.on('restore', changed)
  window.on('focus', changed)
  window.on('blur', changed)
  window.on('closed', changed)
  return window
}

/** Asks the open window to do something, when it shows the helper's own page: a command is never sent to a notice or to another origin. */
function tell(command: AppCommand) {
  if (!win || win.isDestroyed() || !current) return
  let ours = false
  try {
    ours = new URL(win.webContents.getURL()).origin === originOf(current)
  } catch {
    // No page yet.
  }
  if (ours) win.webContents.send(HELPER_CHANNELS.command, command)
}

/** The window, unless Juan closed it (macOS keeps the app running with none). */
const liveWindow = () => (win && !win.isDestroyed() ? win : undefined)

/** The tray's icon, tooltip and status row, and macOS's Dock badge, from the helper's numbers and the window (T20.09). */
let trayHandle: TrayHandle | undefined
const attention = createAttention({
  window() {
    const window = liveWindow()
    return { exists: !!window, visible: !!window && window.isVisible() && !window.isMinimized(), focused: !!window && window.isFocused() }
  },
  onChange(view) {
    trayHandle?.setAttention(view)
    if (process.platform === 'darwin') app.dock?.setBadge(view.badge)
  },
})

/**
 * The OS notifications for a macOS app with no window (T20.10). `CC_TEST=1` records what would be posted in `globalThis.__ccNotifications` instead of showing it, and
 * `CC_NOTIFY_PLATFORM` stands in for the platform, so a Windows run can prove the rule that a window's existence silences main.
 */
const notifier = createNotifier({
  platform: process.env.CC_TEST === '1' ? ((process.env.CC_NOTIFY_PLATFORM as NodeJS.Platform | undefined) ?? process.platform) : process.platform,
  create(options) {
    if (process.env.CC_TEST !== '1') return new Notification(options)
    const log = ((globalThis as { __ccNotifications?: unknown[] }).__ccNotifications ??= [])
    log.push(options)
    return { on: () => undefined, show: () => undefined }
  },
  windowExists: () => !!liveWindow(),
  open: (target) => void openSession(target),
})

/** A notification was clicked: the window opens (or comes forward) and shows the session, on its oldest card for a waiting prompt. */
async function openSession({ sessionId, focus }: NotificationTarget) {
  await showWindow()
  tell({ type: 'open-session', sessionId, ...(focus && { focus }) })
}

/** What the helper pushes on the subscription: the numbers (and the Notifications switch), and a question or a finished turn of an active project. */
function onPush(push: HelperPush) {
  if (push.cmd === 'attention') {
    attention.numbers(push)
    notifier.setEnabled(push.notify)
  } else if (push.cmd === 'notify') {
    if (push.kind === 'finished' && !push.archived) attention.finished()
    notifier.notify(push)
  }
}

/** Main's own log; a folder that cannot be worked out leaves the console line only. */
function log(message: string) {
  try {
    void logApp(loadConfig(appRoot, dataEnv(app.getPath('userData'), appRoot)).dataDir, message)
  } catch {
    console.warn(message)
  }
}

/** The helper, adopted or started, for a window made while the app runs with none (macOS): the helper may have exited when idle. */
async function ensureCurrent(): Promise<Helper> {
  prepared ??= await prepare()
  if (supervisor) return supervisor.retry()
  const helper = await ensureHelper(prepared.options)
  watchHelper(helper, prepared)
  return helper
}

/**
 * Open Command Center: the tray's Open and left click, a second launch and the Dock icon. A window comes forward; with none (macOS) the helper is ensured and a window loads the last
 * page. When the helper cannot be had, the window shows the helper page instead.
 */
const openWindow = createOpenWindow<BrowserWindow>({
  existing: liveWindow,
  focus: focusWindow,
  ensure: ensureCurrent,
  route: route.get,
  async create(helper, page) {
    const window = (win = newWindow())
    await window.loadURL(`${originOf(helper)}${page}`)
    return window
  },
})

/** Opens the window, and shows why not on the helper page when the helper could not start. */
async function showWindow() {
  try {
    await openWindow()
  } catch (e) {
    const window = liveWindow() ?? (win = newWindow())
    await showStartup(window, e instanceof HelperError ? e.kind : 'start-failed', (e as Error).message)
  }
}

/** Works out where the helper's data and log are and how it is started. The data folder is main's to choose (ADR-020): the helper only reads CC_DATA and never calls Electron. */
async function prepare() {
  const dataFolderEnv = dataEnv(app.getPath('userData'), appRoot)
  const { dataDir } = loadConfig(appRoot, dataFolderEnv)
  const env = await helperEnv(dataFolderEnv, { packaged: app.isPackaged })
  const options: EnsureOptions = { execPath: process.execPath, hostEntry: path.join(here, 'host.js'), pipe: controlPath(dataDir), env, version: APP_VERSION, log: (message) => void logTo(dataDir, HOST_LOG_NAME, 'app', message) }
  return { options, dataDir, logPath: path.join(dataDir, 'logs', HOST_LOG_NAME) }
}

/** The helper is up: watch it and wire the page's requests to it. */
function watchHelper(helper: Helper, { options, dataDir }: NonNullable<typeof prepared>) {
  current = helper
  supervisor = superviseHelper({
    pipe: options.pipe,
    ensure: () => ensureHelper(options),
    onPush,
    onDisconnect: attention.disconnected,
    onRestarted: (restarted) => {
      current = restarted
      if (win && !win.isDestroyed()) void reload(win, restarted)
    },
    onGiveUp: (kind: GiveUp, reason) => {
      if (win && !win.isDestroyed()) void showStartup(win, kind, reason)
    },
  })
  quitStop = createQuitAndStop({
    helper: () => (current ?? helper).hello,
    pipe: options.pipe,
    dataDir,
    supervisor,
    quit: () => app.quit(),
    tell,
    showWindow,
  })
  wireUpdates(helper, options.pipe, supervisor, quitStop)
}

/** The first helper is up: watch it and load the window on its origin. */
async function begin(window: BrowserWindow, helper: Helper, ready: NonNullable<typeof prepared>) {
  watchHelper(helper, ready)
  await window.loadURL(`${originOf(helper)}/`)
}

/**
 * Brings the helper up and loads the window on it: the first launch and Try again on the helper page. After a give-up the supervisor is there
 * and adopts or starts the helper itself (it loads the window); before the first helper there is none, so it is made now.
 */
async function startHelper(window: BrowserWindow) {
  prepared ??= await prepare()
  if (supervisor) {
    await supervisor.retry()
    return
  }
  await begin(window, await ensureHelper(prepared.options), prepared)
}

/** The app menu's and the tray's Quit and stop Claude…: the confirm in the window, always (DQ-015). Without a helper there is nothing to stop, and it just quits. */
async function requestQuitAndStop() {
  if (!quitStop) return app.quit()
  try {
    await quitStop.requestQuitAndStop()
  } catch (e) {
    // The window could not be brought forward: the confirm is still asked of the window that exists.
    console.warn(`Quit and stop Claude could not show the window: ${(e as Error).message}`)
    tell('confirm-quit-and-stop')
  }
}

async function open() {
  Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate({ platform: process.platform, dev: !app.isPackaged, onQuitAndStop: () => void requestQuitAndStop() })))
  const shown = createTray({
    platform: process.platform,
    Tray,
    createImage: (file) => nativeImage.createFromPath(file),
    buildMenu: (template) => Menu.buildFromTemplate(template),
    imagePath: (name) => trayImagePath(name, { packaged: app.isPackaged, resourcesPath: process.resourcesPath, appRoot }),
    openWindow: showWindow,
    quit: () => app.quit(),
    requestQuitAndStop,
    log,
    isDark: () => nativeTheme.shouldUseDarkColors,
    onThemeChange(listener) {
      nativeTheme.on('updated', listener)
      return () => void nativeTheme.off('updated', listener)
    },
    defer: setImmediate,
  })
  trayHandle = shown
  // The tray's own test seam (T20.08, T20.09 reads the image and tooltip too): Playwright drives the menu through it, since a real tray click is the OS's.
  if (shown && process.env.CC_TEST === '1') (globalThis as { __ccTray?: unknown }).__ccTray = shown
  const window = (win = newWindow())
  registerStartupIpc({
    ipc: ipcMain,
    page: STARTUP_PAGE,
    info: () => startup,
    copy: (text) => clipboard.writeText(text),
    async retry() {
      try {
        await startHelper(liveWindow() ?? window)
      } catch (e) {
        // The page that asked shows the new reason; a reload of it shows the same.
        startup = { reason: (e as Error).message, logPath: startup.logPath }
        throw e
      }
    },
  })
  // The helper's origin follows a restart (`current`); until a helper is known the page's calls are refused (architecture 2.3).
  const pageOrigin = () => (current ? originOf(current) : undefined)
  registerPickFolder({ ipc: ipcMain, dialog, window: liveWindow, origin: pageOrigin, env: process.env })
  registerFocusWindow({ ipc: ipcMain, window: liveWindow, origin: pageOrigin })
  try {
    await startHelper(window)
  } catch (e) {
    await showStartup(window, e instanceof HelperError ? e.kind : 'start-failed', (e as Error).message)
  }
}

if (wantsStop(process.argv)) {
  // A command, not a launch (T20.03): no instance lock, no window. The exit code is 0 whether or not a helper was there.
  void Promise.resolve()
    .then(() => stopHelperCommand(controlPath(loadConfig(appRoot, dataEnv(app.getPath('userData'), appRoot)).dataDir)))
    .catch(() => false)
    .finally(() => app.exit(0))
} else if (!app.requestSingleInstanceLock()) {
  // A second launch: the first window comes forward, and this one starts nothing.
  app.quit()
} else {
  app.on('second-instance', () => void showWindow())
  app.on('activate', () => void showWindow())
  app.on('window-all-closed', () => {
    if (shouldQuitWhenAllWindowsClosed(process.platform)) app.quit()
  })
  app.on('will-quit', destroyTray)
  void app.whenReady().then(open)
}
