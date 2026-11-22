/**
 * The app's main process (ADR-013 amended): one instance per user, one window, and the helper
 * (host/main.ts) that runs the v1 server. The window loads the helper's origin, so the page, the
 * API, SSE and the localhost guard behave as they did in the browser.
 *
 * T20.01: the helper is detached and outlives the app. Every launch adopts the one that runs, or starts one,
 * and quitting leaves it running (ADR-020).
 */
import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { APP_VERSION } from '../host/version.ts'
import { helperEnv as dataEnv, loadConfig } from '../server/config.ts'
import { controlPath } from '../server/host/control.ts'
import { HOST_LOG_NAME } from '../server/host/hostLog.ts'
import { helperEnv } from '../server/host/shellEnv.ts'
import { ensureHelper, HelperError } from './helper.ts'
import type { Helper } from './helper.ts'
import { registerFocusWindow } from './ipc/focusWindow.ts'
import { registerPickFolder } from './ipc/pickFolder.ts'
import { menuTemplate } from './menu.ts'
import { allowOnlyNotifications, focusWindow, keepOnOrigin, noticePage, windowOptions } from './window.ts'

// Built to out/main/index.js, next to host.js and out/preload/.
const here = path.dirname(fileURLToPath(import.meta.url))

let win: BrowserWindow | undefined
/** The helper's origin once it is known; the page's calls to main are refused until then (architecture §2.3). */
let helperOrigin: string | undefined

/** Shows the minimal helper notice in the window, as a local file in the user-data folder. */
async function showNotice(window: BrowserWindow, kind: Parameters<typeof noticePage>[0], reason: string, logPath: string) {
  const dir = app.getPath('userData')
  const file = path.join(dir, 'helper-notice.html')
  await mkdir(dir, { recursive: true })
  await writeFile(file, noticePage(kind, reason, logPath))
  await window.loadFile(file)
}

async function open() {
  Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate({ platform: process.platform, dev: !app.isPackaged })))
  win = new BrowserWindow(windowOptions(path.join(here, '..', 'preload', 'preload.cjs'), APP_VERSION))
  allowOnlyNotifications(win.webContents.session)
  registerPickFolder({ ipc: ipcMain, dialog, window: () => win, origin: () => helperOrigin, env: process.env })
  registerFocusWindow({ ipc: ipcMain, window: () => win, origin: () => helperOrigin })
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
    helper = await ensureHelper({ execPath: process.execPath, hostEntry: path.join(here, 'host.js'), pipe: controlPath(dataDir), env })
  } catch (e) {
    const kind = e instanceof HelperError ? e.kind : 'start-failed'
    return showNotice(win, kind, (e as Error).message, logPath)
  }
  const origin = `http://127.0.0.1:${helper.hello.port}`
  helperOrigin = origin
  keepOnOrigin(win.webContents, origin, (url) => shell.openExternal(url))
  await win.loadURL(`${origin}/`)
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
