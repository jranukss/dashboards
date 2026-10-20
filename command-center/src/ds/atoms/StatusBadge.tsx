import type { ReactNode } from 'react'
import { cx, isStatus, STATUS_LABEL, type Status } from '../model'

export interface StatusBadgeProps {
  status: Status
  /** Shortens the word where space is tight; never renames a status. */
  children?: ReactNode
  className?: string
}

/** The status word with its dot. The word is always visible text; the dot is hidden. */
export function StatusBadge({ status, children, className }: StatusBadgeProps) {
  const s = isStatus(status) ? status : 'pending'
  return (
    <span className={cx('cc-badge', 'caption', `cc-badge--${s}`, className)}>
      <span className="cc-badge__dot" aria-hidden="true" />
      {children || STATUS_LABEL[s]}
    </span>
  )
}
