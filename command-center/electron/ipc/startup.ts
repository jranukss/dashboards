/**
 * What main answers the whole-window helper page (T20.05, shared/bridge.ts). The page is a file of the app, loaded when the helper is not there to serve
 * the normal one; only that file may ask. A call from any other frame, the helper's page included, is refused.
 */
import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { STARTUP_CHANNELS } from '../../shared/bridge.ts'
import type { StartupInfo, StartupRetry, StartupState } from '../../shared/bridge.ts'
import { HelperError } from '../helper.ts'
import type { GiveUp } from '../helper.ts'

/** The page's state for what main knows about the failure. */
export function startupState(kind: GiveUp): StartupState {
  return kind === 'start-failed' ? 'cant-start' : kind === 'cannot-tell' ? 'cant-tell' : 'keeps-stopping'
}

const samePath = (a: string, b: string) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b)

/** True when `url` is the file `page` (its query and hash do not matter: the state is in the query). */
export function isStartupPage(url: string, page: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'file:' && parsed.host === '' && samePath(path.resolve(fileURLToPath(parsed)), path.resolve(page))
  } catch {
    return false
  }
}

export interface StartupIpcDeps {
  ipc: Pick<IpcMain, 'handle'>
  /** The startup page's file. */
  page: string
  info: () => StartupInfo
  /** Brings the helper up again and loads the window on it. Rejects with a HelperError whose message is the new reason. */
  retry: () => Promise<void>
  /** Writes `text` to the clipboard. */
  copy: (text: string) => void
}

export function registerStartupIpc({ ipc, page, info, retry, copy }: StartupIpcDeps) {
  const guarded =
    <T>(answer: () => T | Promise<T>) =>
    (event: Pick<IpcMainInvokeEvent, 'senderFrame'>) => {
      if (!event.senderFrame || !isStartupPage(event.senderFrame.url, page)) throw new Error('Not the startup page')
      return answer()
    }
  // Try again pressed again while it runs joins the first: one attempt starts at most one helper.
  let inFlight: Promise<StartupRetry> | undefined
  ipc.handle(STARTUP_CHANNELS.info, guarded(info))
  ipc.handle(
    STARTUP_CHANNELS.retry,
    guarded(() => {
      inFlight ??= retry()
        .then((): StartupRetry => ({ ok: true }), (e: Error): StartupRetry => ({ ok: false, state: startupState(e instanceof HelperError ? e.kind : 'start-failed'), reason: e.message }))
        .finally(() => {
          inFlight = undefined
        })
      return inFlight
    }),
  )
  ipc.handle(
    STARTUP_CHANNELS.copyLogPath,
    guarded(() => {
      copy(info().logPath)
      return { ok: true as const }
    }),
  )
}
