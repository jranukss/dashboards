import { useId } from 'react'
import { cx, type ProjectColor } from '../model'
import { ColorDot } from '../atoms/ColorDot'
import { LiveDot } from '../atoms/LiveDot'
import { Skeleton } from '../atoms/Skeleton'

export interface ClaudeWorkingItem {
  id?: string
  title: string
  /** Empty for a general task. */
  project?: string
  color?: ProjectColor | (string & {})
  /** "6 min": shown as "running 6 min" unless `activity` is given. */
  running?: string
  /** What Claude is doing now ("replying"). */
  activity?: string
  /** A link opens the task; without one the row is a button calling `onOpen`. */
  href?: string
  onOpen?: () => void
}

export interface ClaudeWorkingPanelProps {
  items: ClaudeWorkingItem[]
  /** Pulse the dot 3 times: only for a change seen while the page is open (Q-048). */
  pulse?: boolean
  title?: string
  limit?: number
  showAll?: boolean
  onShowAll?: () => void
  loading?: boolean
  className?: string
}

/** "Claude is working on": one row per task with a live session; each row opens that task. Data in, never fetches. */
export function ClaudeWorkingPanel({ items, pulse, title = 'Claude is working on', limit = 5, showAll, onShowAll, loading, className }: ClaudeWorkingPanelProps) {
  const headingId = useId()
  const more = Math.max(0, items.length - limit)
  const shown = showAll ? items : items.slice(0, limit)
  return (
    <section className={cx('cc-card', 'cc-panel', className)} aria-labelledby={headingId} aria-busy={loading || undefined}>
      <div className="cc-panel__head">
        {items.length ? <LiveDot tone="progress" pulse={pulse} /> : <span className="cc-panel__idle cc-panel__idle--pending" aria-hidden="true" />}
        <h2 id={headingId} className="cc-panel__title heading">{title}</h2>
        {items.length ? <span className="cc-panel__aside caption">{items.length} {items.length === 1 ? 'session' : 'sessions'}</span> : null}
      </div>
      {loading ? (
        <Skeleton lines={2} height={14} />
      ) : items.length === 0 ? (
        <p className="cc-attn__empty small">Claude isn't working on anything right now.</p>
      ) : null}
      {items.length ? (
        <ul className="cc-work__list">
          {shown.map((it, i) => {
            const line = `${it.project || 'General task'} · ${it.activity || `running ${it.running || 'now'}`}`
            const content = (
              <>
                <span className="cc-work__title body-strong">{it.title}</span>
                {' '}
                <span className="cc-work__meta caption">
                  {it.color ? <ColorDot color={it.color} size={8} /> : null}
                  {line}
                </span>
              </>
            )
            return (
              <li key={it.id ?? i}>
                {it.href ? (
                  <a href={it.href} onClick={it.onOpen} className="cc-work__row cc-focus" aria-label={`${it.title}, ${line}`}>{content}</a>
                ) : (
                  <button type="button" onClick={it.onOpen} className="cc-work__row cc-focus" aria-label={`${it.title}, ${line}`}>{content}</button>
                )}
              </li>
            )
          })}
        </ul>
      ) : null}
      {more && !showAll ? (
        <button type="button" className="cc-link small cc-focus" onClick={onShowAll}>
          Show {more} more
        </button>
      ) : null}
    </section>
  )
}
