import type { MenuItem } from '../../ds/molecules/Menu'

/** What the menu depends on: the session's state, `archived` for a project that is archived (the page decides which applies). */
export type HeaderMenuState = 'working' | 'waiting' | 'idle' | 'stopped' | 'error' | 'archived'

export interface HeaderMenuHandlers {
  onStop(): void
  onOpenFolder(): void
  onClose(): void
  /** Given only for a project or general session that can go (never a task's, never an archived project's): Delete session closes the menu's list. */
  onDelete?(): void
}

/**
 * The session header's menu (C-SES-3). Stop is there only while Claude works; Close only leaves the page, so it never calls Stop
 * (sessions.md rule 12). Delete session (T16.13) is there only when the page can delete the session. `SessionHeader` shows whatever it is given, so this is the one place the rule lives (CR16.09-02).
 */
export function headerMenuItems(state: HeaderMenuState, { onStop, onOpenFolder, onClose, onDelete }: HeaderMenuHandlers): MenuItem[] {
  return [
    ...(state === 'working' ? [{ label: 'Stop', icon: 'stop' as const, onSelect: onStop }] : []),
    { label: 'Open folder', icon: 'folder' as const, onSelect: onOpenFolder },
    { label: 'Close', icon: 'close' as const, onSelect: onClose },
    ...(onDelete ? [{ separator: true as const }, { label: 'Delete session', icon: 'trash' as const, danger: true, onSelect: onDelete }] : []),
  ]
}
