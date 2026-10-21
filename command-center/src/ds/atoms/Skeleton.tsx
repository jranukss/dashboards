import { cx } from '../model'

export interface SkeletonProps {
  /** Bars stacked; with more than one, the last is 60% wide. */
  lines?: number
  width?: number | string
  height?: number | string
  className?: string
}

/**
 * A neutral placeholder while data first loads; never zeros or sample text. Hidden from assistive
 * tech: the region around it sets `aria-busy="true"`. Shimmers 3 times, not at all under reduced motion.
 */
export function Skeleton({ lines: given, width, height, className }: SkeletonProps) {
  // `||` as in bundle.js: 0 or an empty string falls back too (at least one bar, 100% wide, 12 px tall).
  const lines = given || 1
  return (
    <span className={cx('cc-skel', className)} aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className="cc-skel__bar" style={{ width: i === lines - 1 && lines > 1 ? '60%' : (width || '100%'), height: height || 12 }} />
      ))}
    </span>
  )
}
