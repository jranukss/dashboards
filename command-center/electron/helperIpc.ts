/**
 * What main answers the page about the background helper (T20.03, shared/bridge.ts). Only the app's own page may ask: the window loads
 * the helper's origin, and the page that is there is the one the preload was made for.
 */
import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import { HELPER_CHANNELS } from '../shared/bridge.ts'
import type { HelperUpdate } from '../shared/bridge.ts'

export interface HelperIpcDeps {
  ipc: Pick<IpcMain, 'handle'>
  /** The helper's origin now; it changes with every new helper. */
  origin: () => string
  /** Stops the helper and starts another. Rejects with the reason when it could not. */
  restart: () => Promise<void>
  update: () => HelperUpdate
  /** What the last restart the page asked for stopped, once. */
  takeRestarted: () => { stopped: number } | null
  /** Quit and stop Claude (T20.06): one attempt at a time; it does not settle when the app quits. */
  quitAndStop: () => Promise<void>
  /** The confirm was cancelled. */
  cancelQuitAndStop: () => void
}

export function registerHelperIpc({ ipc, origin, restart, update, takeRestarted, quitAndStop, cancelQuitAndStop }: HelperIpcDeps) {
  const guarded =
    <T>(answer: () => T | Promise<T>) =>
    (event: Pick<IpcMainInvokeEvent, 'senderFrame'>) => {
      let ours = false
      try {
        ours = event.senderFrame !== null && new URL(event.senderFrame.url).origin === origin()
      } catch {
        // Not a URL: refused.
      }
      if (!ours) throw new Error('Not the app')
      return answer()
    }
  // A second request while one runs would stop the new helper as it starts (two helpers racing for the pipe): it joins the first.
  let inFlight: Promise<undefined | { ok: false; error: string }> | undefined
  ipc.handle(HELPER_CHANNELS.update, guarded(update))
  ipc.handle(HELPER_CHANNELS.restarted, guarded(takeRestarted))
  ipc.handle(HELPER_CHANNELS.quitAndStop, guarded(quitAndStop))
  ipc.handle(HELPER_CHANNELS.cancelQuitAndStop, guarded(cancelQuitAndStop))
  ipc.handle(
    HELPER_CHANNELS.restart,
    guarded(() => {
      inFlight ??= restart()
        .then(() => undefined, (e: Error) => ({ ok: false as const, error: e.message }))
        .finally(() => {
          inFlight = undefined
        })
      return inFlight
    }),
  )
}
