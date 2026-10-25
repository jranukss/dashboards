import { cx, isStatus, statusColor, STATUS_LABEL, type Status } from '../model'
import { LiveDot } from '../atoms/LiveDot'
import { Skeleton } from '../atoms/Skeleton'

export interface StatTileProps {
  status: Status
  count: number
  /** Pulse the Waiting dot 3 times; only when the count rose while the page is open (Q-048). */
  pulse?: boolean
  /** The visible label; defaults to the status word ("Done · 7 days" for the Done tile, CR-009). */
  label?: string
  /** What screen readers hear instead of `label`, e.g. "Done in the last 7 days". */
  srLabel?: string
  /** A skeleton instead of the number, never `00`. */
  loading?: boolean
  className?: string
}

const pad2 = (n: number) => String(n).padStart(2, '0')

/** A big two-digit count for one status with a colour rail. Read as "Waiting for you, 1": the leading zero is not read. */
export function StatTile({ status, count, pulse, label: given, srLabel, loading, className }: StatTileProps) {
  const s = isStatus(status) ? status : 'pending'
  const n = count || 0
  const label = given || STATUS_LABEL[s]
  if (loading) {
    return (
      <div className={cx('cc-stat', className)} aria-busy="true">
        <span className="cc-stat__label caption">
          <span className="cc-badge__dot" style={{ background: statusColor(s) }} />
          {label}
        </span>
        <Skeleton width={56} height={32} />
      </div>
    )
  }
  return (
    <div className={cx('cc-stat', className)}>
      <span className="cc-stat__label caption" aria-hidden="true">
        {s === 'waiting' && n > 0 ? <LiveDot tone="waiting" pulse={pulse} /> : <span className="cc-badge__dot" style={{ background: statusColor(s) }} />}
        {label}
      </span>
      <span className={cx('cc-stat__value', 'stat', n === 0 && 'cc-stat__value--zero')} aria-hidden="true">{pad2(n)}</span>
      <span className="cc-sr">{srLabel || label}, {n}</span>
      <span className="cc-stat__rail" aria-hidden="true" style={{ background: statusColor(s), opacity: n === 0 ? 0.25 : 1 }} />
    </div>
  )
}
