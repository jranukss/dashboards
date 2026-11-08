import { useId } from 'react'
import type { ButtonHTMLAttributes, MouseEvent } from 'react'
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
  /** Unavailable with a reason (TR-024): stays focusable, ignores activation, and the reason is its title and description. */
  disabledReason?: string
}

/** A square icon-only button, named and titled by `label`. */
export function IconButton({ icon, label, variant = 'secondary', size = 'md', loading, disabledReason, className, onClick, ...rest }: IconButtonProps) {
  const reasonId = useId()
  const reason = disabledReason || undefined
  const button = (
    <button
      {...rest}
      type="button"
      aria-label={label}
      title={reason ?? label}
      aria-busy={loading || undefined}
      aria-disabled={loading || reason ? true : rest['aria-disabled']}
      aria-describedby={reason ? [rest['aria-describedby'], reasonId].filter(Boolean).join(' ') : rest['aria-describedby']}
      onClick={loading ? undefined : reason ? (e: MouseEvent<HTMLElement>) => e.preventDefault() : onClick}
      className={cx('cc-btn', 'cc-focus', 'cc-btn--icon', `cc-btn--${variant}`, size !== 'md' && `cc-btn--${size}`, loading && 'cc-btn--spinning', className)}
    >
      <Icon name={icon} size={size === 'sm' ? 14 : 16} />
    </button>
  )
  return reason ? (
    <>
      {button}
      <span id={reasonId} className="cc-sr">{reason}</span>
    </>
  ) : (
    button
  )
}
