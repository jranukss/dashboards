/**
 * The machine report (R-OS-5, R-OS-6): what Command Center found on this computer, row by row, as
 * `GET /api/machine` and `POST /api/machine/check` return it. Settings → Machine and the sidebar
 * status lines read it.
 */

export type MachineRowId = 'claude-cli' | 'claude-version' | 'claude-home' | 'data' | 'calendar' | 'hooks'

/** `not-installed` is a row's normal "absent" state (the hooks after Remove hooks); `pending` marks rows a later feature fills. */
export type MachineState = 'found' | 'not-found' | 'cant-read' | 'not-installed' | 'pending'

export interface MachineRow {
  id: MachineRowId
  label: string
  state: MachineState
  /** The resolved path, or the place it was expected. Empty when there is none to show. */
  path: string
  /** Why: how it was found, or what is missing or unreadable, in words for Juan. */
  reason: string
  /** The environment variable that chose this location (R-OS-4). */
  setBy?: string
  /** The account a hooks row is for, when there is one row per Claude home (T21.04): `system` or an account id. */
  account?: string
  /** A fact about this location that is not its state, such as the one-time copy from v1 (C-SET-3, C-SET-4). */
  note?: string
}

export interface MachineReport {
  rows: MachineRow[]
  /** When the checks ran (ISO 8601). */
  checkedAt: string
}
