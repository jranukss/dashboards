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
 */
import { app, BrowserWindow, Menu, shell } from 'electron'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { APP_VERSION } from '../host/version.ts'
import { helperEnv as dataEnv, loadConfig } from '../server/config.ts'
import { controlPath } from '../server/host/control.ts'
import { HOST_LOG_NAME } from '../server/host/hostLog.ts'
import { helperEnv } from '../server/host/shellEnv.ts'
import { ensureHelper, HelperError, superviseHelper } from './helper.ts'
import type { EnsureOptions, Helper } from './helper.ts'
import { menuTemplate } from './menu.ts'
import { allowOnlyNotifications, focusWindow, keepOnOrigin, noticePage, windowOptions } from './window.ts'

// Built to out/main/index.js, next to host.js and out/preload/.
const here = path.dirname(fileURLToPath(import.meta.url))

let win: BrowserWindow | undefined
/** The helper the app is using now: a restart replaces it, and a window made later (macOS) loads it. */
let current: Helper | undefined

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

async function open() {
  Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate({ platform: process.platform, dev: !app.isPackaged })))
  win = new BrowserWindow(windowOptions(path.join(here, '..', 'preload', 'preload.cjs'), APP_VERSION))
  allowOnlyNotifications(win.webContents.session)
  // Where the helper's log is, in case the settings below cannot even be read.
  let logPath = path.join(app.getPath('userData'), 'data', 'logs', HOST_LOG_NAME)
  let helper: Helper
  try {
    // The data folder is main's to choose (ADR-020): the helper only reads CC_DATA and never calls Electron.
    const appRoot = path.resolve(here, '..', '..')
    const dataFolderEnv = dataEnv(app.getPath('userData'), appRoot)
    const { dataDir } = loadConfig(appRoot, dataFolderEnv)
    logPath = path.join(dataDir, 'logs', HOST_LOG_NAME)
    const env = await helperEnv(dataFolderEnv, { packaged: app.isPackaged })
    const options: EnsureOptions = { execPath: process.execPath, hostEntry: path.join(here, 'host.js'), pipe: controlPath(dataDir), env }
    helper = await ensureHelper(options)
    current = helper
    superviseHelper({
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
  } catch (e) {
    const kind = e instanceof HelperError ? e.kind : 'start-failed'
    return showNotice(win, kind, (e as Error).message, logPath)
  }
  keepOnOrigin(win.webContents, () => originOf(current ?? helper), (url) => shell.openExternal(url))
  await win.loadURL(`${originOf(helper)}/`)
}

if (!app.requestSingleInstanceLock()) {
  // A second launch: the first window comes forward, and this one starts nothing.
  app.quit()
} else {
  app.on('second-instance', () => {
    if (win) focusWindow(win)
  })
  app.on('window-all-closed', () => app.quit())
  void app.whenReady().then(open)
}
