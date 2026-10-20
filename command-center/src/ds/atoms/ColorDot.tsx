import { cx, projectColor, type ProjectColor } from '../model'

export interface ColorDotProps {
  /** A project colour name, or any CSS colour. */
  color?: ProjectColor | (string & {})
  size?: number
  /** For archived projects. */
  faded?: boolean
  className?: string
}

/** A project's colour mark. Hidden from assistive tech: the project name beside it carries the meaning. */
export function ColorDot({ color, size = 10, faded, className }: ColorDotProps) {
  return (
    <span
      className={cx('cc-dot', className)}
      aria-hidden="true"
      style={{ width: size, height: size, background: projectColor(color), opacity: faded ? 0.45 : 1 }}
    />
  )
}
