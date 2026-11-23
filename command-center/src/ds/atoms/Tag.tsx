import type { ReactNode } from 'react'
import type { IconName } from '../icons'
import { cx } from '../model'
import { Icon } from './Icon'

export interface TagProps {
  tone?: 'neutral' | 'claude' | 'outline' | 'accent' | 'warning'
  /** Mono text, for file names such as CLAUDE.md. */
  mono?: boolean
  icon?: IconName
  /** Tooltip with the full text when it is cut. */
  title?: string
  children?: ReactNode
  className?: string
}

/** A small, non-interactive label. The claude tone shows the spark icon unless another is given. */
export function Tag({ tone = 'neutral', mono, icon, title, children, className }: TagProps) {
  const shown = icon ?? (tone === 'claude' ? 'spark' : undefined)
  return (
    <span className={cx('cc-tag', 'caption', `cc-tag--${tone}`, mono && 'cc-tag--mono', className)} title={title}>
      {shown ? <Icon name={shown} size={12} /> : null}
      <span className="cc-tag__text">{children}</span>
    </span>
  )
}
