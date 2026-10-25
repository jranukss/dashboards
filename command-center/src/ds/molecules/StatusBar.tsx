import { cx, statusColor, STATUSES, STATUS_LABEL, type Status } from '../model'

export interface StatusBarProps {
  /** Tasks per status; Done counts the last 7 days only. */
  counts: Partial<Record<Status, number>>
  size?: 'md' | 'lg'
  /** Replaces the label built from the counts. */
  label?: string
  className?: string
}

/** A segmented bar of a project's tasks by status, in status order. Not a progress bar. `role="img"` with a text label. */
export function StatusBar({ counts, size, label, className }: StatusBarProps) {
  const present = STATUSES.filter((s) => counts[s])
  const total = present.reduce((sum, s) => sum + (counts[s] ?? 0), 0)
  const text = label || present.map((s) => `${counts[s]} ${STATUS_LABEL[s].toLowerCase()}`).join(', ') || 'No tasks'
  return (
    <div className={cx('cc-bar', size === 'lg' && 'cc-bar--lg', className)} role="img" aria-label={text}>
      {present.map((s) => (
        <span key={s} className="cc-bar__seg" style={{ width: `${((counts[s] ?? 0) / total) * 100}%`, background: statusColor(s) }} />
      ))}
    </div>
  )
}
