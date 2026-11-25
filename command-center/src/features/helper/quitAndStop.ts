/**
 * Quit and stop Claude on the page (T20.06): whether its confirm is open, busy or failed. The state lives in the module so the Settings button and the
 * commands main sends (the app menu, the tray) open the same one confirm, which `QuitAndStopHost` draws.
 */
import { useEffect, useSyncExternalStore } from 'react'
import type { AppCommand } from '../../../shared/bridge.ts'
import { fetchHost } from '../../data/api.ts'
import { ccBridge, helperBridge } from './bridge.ts'

/** The sessions the confirm named when Stop and quit was pressed. */
export interface Counts {
  active: number
  waiting: number
}

export interface QuitAndStopState {
  /** The confirm shows. */
  open: boolean
  /** Main is stopping everything: the confirm's button shows `loading`, or, with no confirm, the Settings button does. */
  busy: boolean
  /** Something would not stop (C-HLP-29). */
  failed: boolean
  /** What the body said when Stop and quit was pressed: it keeps saying it while the sessions stop and after a failure, instead of counting down to none. */
  frozen?: Counts
}

const CLOSED: QuitAndStopState = { open: false, busy: false, failed: false }
let state = CLOSED
const listeners = new Set<() => void>()

function set(next: QuitAndStopState) {
  state = next
  listeners.forEach((listener) => listener())
}

export const quitAndStopStore = {
  getState: () => state,
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  },
  /** Closes everything. For tests. */
  reset: () => set(CLOSED),
}

export const useQuitAndStop = (): QuitAndStopState => useSyncExternalStore(quitAndStopStore.subscribe, quitAndStopStore.getState)

/** Shows the confirm; one that is open stays as it is (the dialog never closes or resets on its own). */
export function openQuitAndStop() {
  if (!state.open) set({ open: true, busy: false, failed: false })
}

/** Something would not stop: the confirm shows the error with its button back. */
export function quitAndStopFailed() {
  set({ open: true, busy: false, failed: true, frozen: state.frozen })
}

/** Stop and quit: main stops every session and the helper, then quits, so only a failure comes back (as a command). */
export function confirmQuitAndStop(counts: Counts) {
  const bridge = helperBridge()
  if (!bridge || state.busy) return
  set({ open: true, busy: true, failed: false, frozen: counts })
  void bridge.quitAndStop().catch(quitAndStopFailed)
}

/** Cancel or Escape. After a failed attempt main is told, so the crash watcher's normal rules resume. */
export function cancelQuitAndStop() {
  if (state.busy) return
  const failed = state.failed
  set(CLOSED)
  if (failed) void helperBridge()?.cancelQuitAndStop().catch(() => {})
}

/**
 * The Settings button. With sessions working or waiting, or a count it could not read, the confirm opens; with none there is nothing to confirm
 * (DQ-015 A), so main stops the helper and quits, and the button shows busy until the window goes.
 */
export async function askQuitAndStop() {
  if (!helperBridge() || state.busy) return
  const info = await fetchHost().catch(() => undefined)
  if (info && info.activeSessions === 0) {
    set({ open: false, busy: true, failed: false })
    void helperBridge()?.quitAndStop().catch(quitAndStopFailed)
    return
  }
  openQuitAndStop()
}

/** Follows what main asks of the window: the confirm from the tray or the app menu, and the failure of an attempt. */
export function useQuitAndStopCommands() {
  useEffect(() => {
    return ccBridge()?.onCommand?.((command: AppCommand) => (command === 'confirm-quit-and-stop' ? openQuitAndStop() : quitAndStopFailed()))
  }, [])
}
