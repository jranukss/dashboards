import type { AnchorHTMLAttributes, ButtonHTMLAttributes, MouseEvent } from 'react'
import type { IconName } from '../icons'
import { cx } from '../model'
import { Icon } from './Icon'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  icon?: IconName
  iconAfter?: IconName
  /** Renders a link (navigation) instead of a button. */
  href?: string
  target?: string
  rel?: string
  /** Spinner replaces the icon, aria-busy, clicks ignored. */
  loading?: boolean
}

/** The action control: a native `<button>`, or an `<a>` when it has `href`. Its name is its label. */
export function Button({ variant = 'secondary', size = 'md', icon, iconAfter, className, children, type, loading, onClick, ...rest }: ButtonProps) {
  const iconSize = size === 'sm' ? 14 : 16
  const props = {
    ...rest,
    className: cx('cc-btn', 'cc-focus', `cc-btn--${variant}`, size !== 'md' && `cc-btn--${size}`, loading && 'cc-btn--loading', className),
    'aria-busy': loading || undefined,
    'aria-disabled': loading || rest['aria-disabled'],
    onClick: loading ? (e: MouseEvent<HTMLElement>) => e.preventDefault() : onClick,
  }
  const content = (
    <>
      {loading ? (
        <span className="cc-spin" aria-hidden="true" style={{ width: iconSize, height: iconSize }} />
      ) : icon ? (
        <Icon name={icon} size={iconSize} />
      ) : null}
      {children}
      {iconAfter ? <Icon name={iconAfter} size={iconSize} /> : null}
    </>
  )
  if (rest.href) {
    // The same attributes go on the link; the button-only ones (type, form…) mean nothing there.
    return <a {...(props as AnchorHTMLAttributes<HTMLAnchorElement>)}>{content}</a>
  }
  return (
    <button {...props} type={type ?? 'button'}>
      {content}
    </button>
  )
}
