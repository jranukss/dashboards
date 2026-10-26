import { useId } from 'react'
import { cx } from '../model'
import { Icon } from '../atoms/Icon'
import { IconButton } from '../atoms/IconButton'
import { Skeleton } from '../atoms/Skeleton'
import { MeetingRow, type MeetingRowProps } from '../molecules/MeetingRow'

export interface AgendaPanelProps {
  meetings: MeetingRowProps[]
  title?: string
  /** How fresh the list is: "Updated 14:02 · Google Calendar". */
  source?: string
  state?: 'ok' | 'stale' | 'unavailable' | 'disconnected'
  refreshing?: boolean
  onRefresh?: () => void
  loading?: boolean
  className?: string
}

const emptyText = {
  ok: 'No more meetings today.',
  stale: 'No more meetings today.',
  unavailable: 'Calendar unavailable right now.',
  disconnected: 'Connect Google Calendar to your claude.ai account to see meetings here.',
}

/** The rest of today's meetings: the next one as a callout, then the list. Never blocks the page while it refreshes. */
export function AgendaPanel({ meetings, title = 'Rest of today', source, state = 'ok', refreshing, onRefresh, loading, className }: AgendaPanelProps) {
  const headingId = useId()
  return (
    <section className={cx('cc-card', 'cc-panel', className)} aria-labelledby={headingId} aria-busy={loading || refreshing || undefined}>
      <div className="cc-panel__head">
        <span className="cc-panel__icon" aria-hidden="true">
          <Icon name="calendar" size={18} />
        </span>
        <h2 id={headingId} className="cc-panel__title heading">{title}</h2>
        <IconButton icon="refresh" label="Refresh calendar" variant="ghost" loading={refreshing} onClick={onRefresh} />
      </div>
      {loading ? <Skeleton lines={3} height={14} /> : meetings.length === 0 ? <p className="cc-panel__empty small">{emptyText[state]}</p> : null}
      <div>
        {meetings.map((m, i) => (
          <MeetingRow key={i} {...m} />
        ))}
      </div>
      {source ? (
        <div className={cx('cc-panel__foot', 'caption', state === 'stale' && 'cc-panel__foot--stale')} aria-live="polite">
          {state === 'stale' ? <Icon name="alert" size={12} /> : null}
          {source}
        </div>
      ) : null}
    </section>
  )
}
