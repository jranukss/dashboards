/**
 * Browse inside the app (architecture §2.3): the native folder dialog is main's, because the server runs
 * in the helper, which has no Electron APIs. The page calls `window.cc.pickFolder()` and passes the chosen
 * path on to `POST /api/folders/check`. Only a page from the helper's origin may ask.
 */
import type { BrowserWindow, Dialog, IpcMain } from 'electron'
import { WINDOW_CHANNELS } from '../../shared/bridge.ts'
import type { PickFolderAnswer } from '../../shared/bridge.ts'
import { fromOrigin } from './sender.ts'

export const PICK_FOLDER_CHANNEL = WINDOW_CHANNELS.pickFolder

export interface PickFolderDeps {
  ipc: Pick<IpcMain, 'handle'>
  dialog: Pick<Dialog, 'showOpenDialog'>
  window: () => BrowserWindow | undefined
  /** The helper's origin; undefined until the helper is known, and then every call is refused. */
  origin: () => string | undefined
  /** `CC_FOLDER_PICK_RESULT` stands in for the dialog in tests, as it does for `POST /api/folders/pick` (`cancel`, `error` or a path). */
  env: NodeJS.ProcessEnv
}

const FAILED = 'The folder picker failed.'

export function registerPickFolder({ ipc, dialog, window, origin, env }: PickFolderDeps) {
  let open: Promise<PickFolderAnswer> | undefined

  const show = async (): Promise<PickFolderAnswer> => {
    const stub = env.CC_FOLDER_PICK_RESULT
    if (stub === 'error') throw new Error(FAILED)
    if (stub) return stub === 'cancel' ? { cancelled: true } : { path: stub }
    try {
      const win = window()
      const options = { properties: ['openDirectory' as const] }
      const { canceled, filePaths } = await (win ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options))
      return canceled || !filePaths[0] ? { cancelled: true } : { path: filePaths[0] }
    } catch {
      throw new Error(FAILED)
    }
  }

  ipc.handle(PICK_FOLDER_CHANNEL, async (event) => {
    if (!fromOrigin(event, origin())) throw new Error('refused: this page may not open the folder dialog')
    // A second call while the dialog is open (a double click) gets the same answer instead of a second dialog.
    open ??= show().finally(() => {
      open = undefined
    })
    return open
  })
}
