import type { ReactNode } from 'react'
import type { IconName } from '../icons'
import { cx } from '../model'
import { Button } from '../atoms/Button'
import { Icon } from '../atoms/Icon'
import { IconButton } from '../atoms/IconButton'
import { Kbd } from '../atoms/Kbd'

export interface ToastProps {
  tone?: 'success' | 'info' | 'warning'
  children?: ReactNode
  /** The one action's label (Undo, View, Open). With the warning tone it is the primary button. */
  action?: string
  onAction?: () => void
  /** Disables the action, e.g. an Undo that saves while the server is unreachable. The toast itself stays as it is. */
  actionDisabled?: boolean
  /** The action's tooltip; with `actionDisabled`, the reason it is disabled. */
  actionTitle?: string
  /** Shown as a Kbd beside the action, e.g. 'Ctrl Z' for Undo (Q-047). */
  shortcut?: string
  /** null hides the Close button. */
  onClose?: (() => void) | null
  icon?: IconName
  className?: string
}

const TONE_ICON: Record<NonNullable<ToastProps['tone']>, IconName> = { success: 'check', info: 'refresh', warning: 'alert' }

/**
 * A short confirmation or notice with at most one action and a Close. Warning is `role="alert"`, the others
 * `role="status"`; it never takes focus. The persistent region and the one-at-a-time rule are the caller's.
 */
export function Toast({ tone = 'success', children, action, onAction, actionDisabled, actionTitle, shortcut, onClose, icon, className }: ToastProps) {
  return (
    <div className={cx('cc-toast', `cc-toast--${tone}`, className)} role={tone === 'warning' ? 'alert' : 'status'}>
      <span className="cc-toast__icon" aria-hidden="true">
        <Icon name={icon ?? TONE_ICON[tone]} size={13} strokeWidth={2.5} />
      </span>
      <span className="cc-toast__text small">{children}</span>
      {action ? (
        <Button size="sm" variant={tone === 'warning' ? 'primary' : 'ghost'} onClick={onAction} disabled={actionDisabled && !actionTitle} disabledReason={actionDisabled ? actionTitle : undefined} title={actionDisabled ? undefined : actionTitle} aria-keyshortcuts={shortcut?.replace('Ctrl', 'Control').replace(' ', '+')}>
          {action}
        </Button>
      ) : null}
      {shortcut ? <Kbd>{shortcut}</Kbd> : null}
      {onClose !== null ? <IconButton icon="close" label="Close" size="sm" variant="ghost" onClick={onClose} /> : null}
    </div>
  )
}
