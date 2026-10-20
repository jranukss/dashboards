import type { ButtonHTMLAttributes } from 'react'
import type { IconName } from '../icons'
import { cx } from '../model'
import { Icon } from './Icon'

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName
  /** Required: the accessible name and the tooltip. */
  label: string
  variant?: 'secondary' | 'ghost'
  /** `sm` (32 px) only inside rows and cards. */
  size?: 'sm' | 'md'
  /** Spins the icon, aria-busy, not clickable. */
  loading?: boolean
}

/** A square icon-only button, named and titled by `label`. */
export function IconButton({ icon, label, variant = 'secondary', size = 'md', loading, className, onClick, ...rest }: IconButtonProps) {
  return (
    <button
      {...rest}
      type="button"
      aria-label={label}
      title={label}
      aria-busy={loading || undefined}
      aria-disabled={loading || rest['aria-disabled']}
      onClick={loading ? undefined : onClick}
      className={cx('cc-btn', 'cc-focus', 'cc-btn--icon', `cc-btn--${variant}`, size !== 'md' && `cc-btn--${size}`, loading && 'cc-btn--spinning', className)}
    >
      <Icon name={icon} size={size === 'sm' ? 14 : 16} />
    </button>
  )
}
