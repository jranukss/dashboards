import type { ReactNode } from 'react'
import type { IconName } from '../icons'
import { cx } from '../model'
import { Button } from '../atoms/Button'
import { Icon } from '../atoms/Icon'

export interface EmptyStateProps {
  title: string
  /** One sentence. */
  children?: ReactNode
  icon?: IconName
  /** The first action's label; leave out for a read-only area (archived). */
  action?: string
  actionIcon?: IconName
  actionVariant?: 'primary' | 'secondary'
  onAction?: () => void
  /** The heading level that fits the section it sits in. */
  headingLevel?: 2 | 3 | 4
  /** Inside a lane. */
  compact?: boolean
  className?: string
}

/** What an empty area will hold, and the first action to fill it. The title is a heading; the action is a Button. */
export function EmptyState({ title, children, icon = 'list', action, actionIcon = 'plus', actionVariant = 'primary', onAction, headingLevel = 3, compact, className }: EmptyStateProps) {
  const Heading = `h${headingLevel}` as 'h2' | 'h3' | 'h4'
  return (
    <div className={cx('cc-empty', compact && 'cc-empty--compact', className)}>
      <span className="cc-empty__icon" aria-hidden="true">
        <Icon name={icon} size={20} />
      </span>
      <Heading className="cc-empty__title heading">{title}</Heading>
      {children ? <p className="cc-empty__text small">{children}</p> : null}
      {action ? (
        <Button variant={actionVariant} icon={actionIcon} onClick={onAction}>
          {action}
        </Button>
      ) : null}
    </div>
  )
}
