/**
 * The app's main process (ADR-013 amended): one instance per user, one window, and the helper
 * (host/main.ts) that runs the v1 server. The window loads the helper's origin, so the page, the
 * API, SSE and the localhost guard behave as they did in the browser.
 *
 * T14.02: the helper is a plain child that stops when the app quits. T20.01 makes it outlive the app.
 */
import { app, BrowserWindow, Menu, shell } from 'electron'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { APP_VERSION } from '../host/version.ts'
import { helperEnv as dataEnv, loadConfig } from '../server/config.ts'
import { controlPath } from '../server/host/control.ts'
import { helperEnv } from '../server/host/shellEnv.ts'
import { startHelper } from './helper.ts'
import type { Helper } from './helper.ts'
import { menuTemplate } from './menu.ts'
import { allowOnlyNotifications, errorPage, focusWindow, keepOnOrigin, windowOptions } from './window.ts'

// Built to out/main/index.js, next to host.js and out/preload/.
const here = path.dirname(fileURLToPath(import.meta.url))

let win: BrowserWindow | undefined
let helper: Helper | undefined

async function open() {
  Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate({ platform: process.platform, dev: !app.isPackaged })))
  win = new BrowserWindow(windowOptions(path.join(here, '..', 'preload', 'preload.cjs'), APP_VERSION))
  allowOnlyNotifications(win.webContents.session)
  try {
    // The data folder is main's to choose (ADR-020): the helper only reads CC_DATA and never calls Electron.
    const appRoot = path.resolve(here, '..', '..')
    const dataFolderEnv = dataEnv(app.getPath('userData'), appRoot)
    const { dataDir } = loadConfig(appRoot, dataFolderEnv)
    const env = await helperEnv(dataFolderEnv, { packaged: app.isPackaged })
    helper = await startHelper({ execPath: process.execPath, hostEntry: path.join(here, 'host.js'), pipe: controlPath(dataDir), env })
  } catch (e) {
    await win.loadURL(errorPage((e as Error).message))
    return
  }
  const origin = `http://127.0.0.1:${helper.hello.port}`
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
  app.on('before-quit', () => helper?.stop())
  app.on('window-all-closed', () => app.quit())
  void app.whenReady().then(open)
}
