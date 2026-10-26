import type { ReactNode } from 'react'
import type { IconName } from '../icons'
import { cx } from '../model'
import { Icon } from '../atoms/Icon'
import { IconButton } from '../atoms/IconButton'

export interface BannerProps {
  title?: string
  children?: ReactNode
  tone?: 'neutral' | 'warning' | 'accent'
  /** Defaults to the alert icon for a warning and the archive icon otherwise. */
  icon?: IconName
  /** At most one action: a Button or a link. */
  action?: ReactNode
  /** Announce it at once (`role="alert"`); defaults to true for a warning. */
  urgent?: boolean
  /** Only one-time notices get a Close. */
  onClose?: () => void
  closeLabel?: string
  className?: string
}

/** A page-level notice with an icon and at most one action. A status, or an alert when something broke. */
export function Banner({ title, children, tone = 'neutral', icon, action, urgent, onClose, closeLabel, className }: BannerProps) {
  const alert = urgent !== undefined ? urgent : tone === 'warning'
  return (
    <div className={cx('cc-banner', `cc-banner--${tone}`, className)} role={alert ? 'alert' : 'status'}>
      <span className="cc-banner__icon" aria-hidden="true">
        <Icon name={icon ?? (tone === 'warning' ? 'alert' : 'archive')} size={16} />
      </span>
      <span className="cc-banner__text small">
        {title ? <b>{title} </b> : null}
        {children}
      </span>
      {action ?? null}
      {onClose ? <IconButton icon="close" label={closeLabel ?? 'Close'} variant="ghost" onClick={onClose} /> : null}
    </div>
  )
}
