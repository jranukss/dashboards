import { iconPaths, type IconName } from '../icons'
import { cx } from '../model'

export interface IconProps {
  name: IconName
  size?: number
  strokeWidth?: number
  /** Only when the icon carries meaning on its own: it becomes `role="img"` with this name. */
  label?: string
  className?: string
}

/** A 24-grid stroke icon in currentColor. Decorative (`aria-hidden`) unless it has a `label`. */
export function Icon({ name, size = 16, strokeWidth = 2, label, className }: IconProps) {
  return (
    <svg
      className={cx('cc-icon', className)}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={label ? undefined : 'true'}
      role={label ? 'img' : undefined}
      aria-label={label}
    >
      <path d={iconPaths[name] ?? iconPaths.dots} />
    </svg>
  )
}
