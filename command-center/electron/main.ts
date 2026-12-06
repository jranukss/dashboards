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
 */
import { app, BrowserWindow, ipcMain, Menu, shell } from 'electron'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { APP_VERSION } from '../host/version.ts'
import { HELPER_CHANNELS } from '../shared/bridge.ts'
import type { AppCommand, HelperUpdate } from '../shared/bridge.ts'
import { helperEnv as dataEnv, loadConfig } from '../server/config.ts'
import { controlPath } from '../server/host/control.ts'
import { HOST_LOG_NAME } from '../server/host/hostLog.ts'
import { helperEnv } from '../server/host/shellEnv.ts'
import { stopHelperCommand, wantsStop } from './cli.ts'
import { ensureHelper, HelperError, readActivity, stopAndWait, superviseHelper, watchOutdated } from './helper.ts'
import type { EnsureOptions, Helper } from './helper.ts'
import { registerHelperIpc } from './helperIpc.ts'
import { menuTemplate } from './menu.ts'
import { createQuitAndStop } from './quitAndStop.ts'
import type { QuitAndStop } from './quitAndStop.ts'
import { restrictPermissions, focusWindow, keepOnOrigin, noticePage, windowOptions } from './window.ts'

// Built to out/main/index.js, next to host.js and out/preload/.
const here = path.dirname(fileURLToPath(import.meta.url))
const appRoot = path.resolve(here, '..', '..')

let win: BrowserWindow | undefined
/** The helper the app is using now: a restart replaces it, and a window made later (macOS) loads it. */
let current: Helper | undefined
/** The update flag the page shows (C-HLP-16), and what the restart the page asked for stopped, told once to the page that loads after it (C-HLP-9). */
let update: HelperUpdate = { pending: false, sessions: 0 }
let restarted: { stopped: number } | null = null
/** Quit and stop Claude; set once the helper is up. Without it (the helper could not start) there is nothing to stop, and the menu item just quits. */
let quitStop: QuitAndStop | undefined

/** Shows the minimal helper notice in the window, as a local file in the user-data folder. */
async function showNotice(window: BrowserWindow, kind: Parameters<typeof noticePage>[0], reason: string, logPath: string) {
  const dir = app.getPath('userData')
  const file = path.join(dir, 'helper-notice.html')
  await mkdir(dir, { recursive: true })
  await writeFile(file, noticePage(kind, reason, logPath))
  await window.loadFile(file)
}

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

/** Brings the window forward; when there is none (macOS, T20.08) a new one loads the helper's page first. */
async function showWindow() {
  if (!win || win.isDestroyed()) {
    if (!current) return
    const helper = current
    win = newWindow()
    keepOnOrigin(win.webContents, () => originOf(current ?? helper), (url) => shell.openExternal(url))
    await win.loadURL(`${originOf(helper)}/`)
  }
  focusWindow(win)
}

async function open() {
  Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate({ platform: process.platform, dev: !app.isPackaged, onQuitAndStop: () => void (quitStop ? quitStop.requestQuitAndStop().catch((e: Error) => {
    // The window could not be brought forward: the confirm is still asked of the window that exists.
    console.warn(`Quit and stop Claude could not show the window: ${e.message}`)
    tell('confirm-quit-and-stop')
  }) : app.quit()) })))
  win = newWindow()
  // Where the helper's log is, in case the settings below cannot even be read.
  let logPath = path.join(app.getPath('userData'), 'data', 'logs', HOST_LOG_NAME)
  let helper: Helper
  try {
    // The data folder is main's to choose (ADR-020): the helper only reads CC_DATA and never calls Electron.
    const dataFolderEnv = dataEnv(app.getPath('userData'), appRoot)
    const { dataDir } = loadConfig(appRoot, dataFolderEnv)
    logPath = path.join(dataDir, 'logs', HOST_LOG_NAME)
    const env = await helperEnv(dataFolderEnv, { packaged: app.isPackaged })
    const options: EnsureOptions = { execPath: process.execPath, hostEntry: path.join(here, 'host.js'), pipe: controlPath(dataDir), env, version: APP_VERSION }
    helper = await ensureHelper(options)
    current = helper
    const supervisor = superviseHelper({
      pipe: options.pipe,
      ensure: () => ensureHelper(options),
      onRestarted: (restarted) => {
        current = restarted
        if (win && !win.isDestroyed()) void reload(win, restarted)
      },
      onGiveUp: (kind, reason) => {
        if (win && !win.isDestroyed()) void showNotice(win, kind, reason, logPath)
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
  } catch (e) {
    const kind = e instanceof HelperError ? e.kind : 'start-failed'
    return showNotice(win, kind, (e as Error).message, logPath)
  }
  keepOnOrigin(win.webContents, () => originOf(current ?? helper), (url) => shell.openExternal(url))
  await win.loadURL(`${originOf(helper)}/`)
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
  app.on('second-instance', () => {
    if (win) focusWindow(win)
  })
  app.on('window-all-closed', () => app.quit())
  void app.whenReady().then(open)
}
