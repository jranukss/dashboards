import type { ReactNode } from 'react'
import { cx } from '../model'
import { Icon } from '../atoms/Icon'
import type { IconName } from '../icons'

export interface SessionNoteProps {
  kind?: 'result' | 'divider' | 'stopped' | 'error' | 'info'
  title?: string
  hint?: string
  icon?: IconName
  action?: ReactNode
  children?: ReactNode
  className?: string
}

const ICON: Record<string, IconName> = { result: 'check', stopped: 'stop', error: 'alert', info: 'clock' }

/** One-line system rows in a session log: the result line, the divider before resumed history, Stopped, an error, a note. Only an error is announced. */
export function SessionNote({ kind = 'info', title, hint, icon, action, children, className }: SessionNoteProps) {
  if (kind === 'divider') {
    return (
      <div className={cx('cc-note', 'cc-note--divider', 'caption', className)}>
        <span className="cc-note__rule" aria-hidden="true" />
        <span className="cc-note__dtext">{children}</span>
        <span className="cc-note__rule" aria-hidden="true" />
      </div>
    )
  }
  return (
    <div className={cx('cc-note', `cc-note--${kind}`, className)} {...(kind === 'error' ? { role: 'alert' } : {})}>
      <span className="cc-note__icon" aria-hidden="true">
        <Icon name={icon ?? ICON[kind] ?? 'clock'} size={kind === 'result' ? 12 : 14} />
      </span>
      <div className="cc-note__body">
        {title ? <span className="cc-note__title small">{title}</span> : null}
        {children ? <span className={cx('cc-note__text', kind === 'result' ? 'caption' : 'small')}>{children}</span> : null}
        {hint ? <span className="cc-note__hint caption">{hint}</span> : null}
      </div>
      {action ?? null}
    </div>
  )
}
