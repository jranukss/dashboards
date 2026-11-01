import { useConnection } from './cache.ts'

/** Why a saving button is disabled while the server is down; use it as the button's `title`. */
export const CANNOT_SAVE_REASON = "Can't save: Command Center's server isn't reachable."

/**
 * False while the server is unreachable (T04.03): a command could not be saved, so the buttons that send one are disabled
 * with `CANNOT_SAVE_REASON`. True while connecting, so the first load does not flash disabled buttons.
 */
export function useCanSave(): boolean {
  return useConnection() !== 'unreachable'
}
