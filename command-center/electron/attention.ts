/**
 * What the tray says about Juan's attention (T20.09, ADR-021, product/v2/flows/background-helper.md section 5). The helper's numbers (`waiting` = Home's header
 * count, `working` = the C-HLP-2 count) arrive over the control pipe; only main knows the window, so `unseenFinished` is main's: a turn finished while Juan
 * could not see it (no window on macOS, minimised, hidden, or visible but behind another app) sets it, and it clears only when the window is shown and focused.
 * Attention is on while something waits or a finish is unseen. Claude working alone never changes the icon. Pure: Electron's window is read through `window()`.
 */
export interface WindowState {
  exists: boolean
  visible: boolean
  focused: boolean
}

export interface AttentionNumbers {
  waiting: number
  working: number
}

/** What the tray and the Dock show: C-HLP-21 to C-HLP-24, and the Dock badge text (waiting only, never finished turns). */
export interface AttentionView {
  attention: boolean
  tooltip: string
  /** The disabled first menu row, or undefined for none. */
  statusRow: string | undefined
  badge: string
}

export const TOOLTIP_REST = 'Command Center'

/** The Dock badge: empty at 0, the count, then "99+". */
export const badgeText = (waiting: number): string => (waiting === 0 ? '' : waiting > 99 ? '99+' : String(waiting))

export function viewOf({ waiting, working, unseenFinished }: AttentionNumbers & { unseenFinished: boolean }): AttentionView {
  const statusRow = waiting > 0 ? `${waiting} waiting for you` : unseenFinished ? 'Claude finished' : working > 0 ? (working === 1 ? '1 Claude session working' : `${working} Claude sessions working`) : undefined
  const tooltip = waiting > 0 ? `${TOOLTIP_REST} · ${waiting} waiting for you` : unseenFinished ? `${TOOLTIP_REST} · Claude finished` : TOOLTIP_REST
  return { attention: waiting > 0 || unseenFinished, tooltip, statusRow, badge: badgeText(waiting) }
}

export interface AttentionTracker {
  /** The helper's numbers changed. */
  numbers(next: AttentionNumbers): void
  /** A turn of a session in an active project finished: it is unseen unless the window exists, is visible and is focused. */
  finished(): void
  /** The window showed, hid, minimised, restored, focused or blurred, or was made or closed: only visible and focused clears the unseen finish. */
  windowChanged(): void
  /** The pipe closed with no `exiting`: what the helper said is not known to be true any more, until the next helper's first snapshot. An unseen finish stays: Juan has not seen it. */
  disconnected(): void
  view(): AttentionView
}

/** Keeps the state and calls `onChange` with the new view whenever any part of it changes. */
export function createAttention({ window, onChange }: { window: () => WindowState; onChange: (view: AttentionView) => void }): AttentionTracker {
  let state = { waiting: 0, working: 0, unseenFinished: false }
  let shown = viewOf(state)
  const update = (next: typeof state) => {
    state = next
    const view = viewOf(state)
    if (view.attention === shown.attention && view.tooltip === shown.tooltip && view.statusRow === shown.statusRow && view.badge === shown.badge) return
    shown = view
    onChange(view)
  }
  const seen = () => {
    const { exists, visible, focused } = window()
    return exists && visible && focused
  }
  return {
    numbers: ({ waiting, working }) => update({ ...state, waiting, working }),
    finished: () => update({ ...state, unseenFinished: state.unseenFinished || !seen() }),
    windowChanged: () => update(seen() ? { ...state, unseenFinished: false } : state),
    disconnected: () => update({ ...state, waiting: 0, working: 0 }),
    view: () => shown,
  }
}
