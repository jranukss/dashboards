import { cx } from '../model'

export interface LiveDotProps {
  tone?: 'progress' | 'waiting'
  /** Pulse 3 times (4.8 s). Only for a state change seen while the page is open (Q-048, Q-051). Remount (new key) to replay. */
  pulse?: boolean
  className?: string
}

/** Says something is live now: steady with a ring; `pulse` adds three pulses; reduced motion never pulses (cc.css). */
export function LiveDot({ tone = 'progress', pulse, className }: LiveDotProps) {
  return <span className={cx('cc-live', `cc-live--${tone}`, pulse && 'cc-live--pulse', className)} aria-hidden="true" />
}
