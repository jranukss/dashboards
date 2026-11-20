import { useId } from 'react'
import { cx, type ProjectColor } from '../model'
import { Button } from '../atoms/Button'
import { ColorDot } from '../atoms/ColorDot'
import { LiveDot } from '../atoms/LiveDot'
import { Skeleton } from '../atoms/Skeleton'
import { Tag } from '../atoms/Tag'

export interface AttentionItem {
  id?: string
  title: string
  /** Tags the row Permission, Question or Stopped (C-HOME-3) so a permission request is not read as a question. */
  kind?: 'permission' | 'question' | 'stopped'
  project?: { name: string; color?: ProjectColor | (string & {}) }
  /** What Claude asked. */
  question?: string
  /** When: "asked 12 min ago". */
  asked?: string
  /** The question is long: it is cut to four lines with Show all. */
  long?: boolean
  expanded?: boolean
  onToggle?: () => void
  /** The title opens the task drawer. */
  onOpen?: () => void
  onRespond?: () => void
}

export interface AttentionPanelProps {
  items: AttentionItem[]
  /** Replaces "N questions" (v2: "N waiting", C-HOME-2). */
  countLabel?: string
  /** Pulse the dot 3 times: only for a new question seen while the page is open (Q-048). */
  pulse?: boolean
  limit?: number
  showAll?: boolean
  onShowAll?: () => void
  loading?: boolean
  className?: string
}

const kinds = {
  permission: { icon: 'lock', label: 'Permission' },
  question: { icon: 'question', label: 'Question' },
  stopped: { icon: 'stop', label: 'Stopped' },
} as const

/** Waiting for you: every Claude session that stopped to ask, each with one Respond button (Q-003). */
export function AttentionPanel({ items, countLabel, pulse, limit = 5, showAll, onShowAll, loading, className }: AttentionPanelProps) {
  const headingId = useId()
  const more = Math.max(0, items.length - limit)
  const shown = showAll ? items : items.slice(0, limit)
  return (
    <section className={cx('cc-card', 'cc-panel', className)} aria-labelledby={headingId} aria-busy={loading || undefined}>
      <div className="cc-panel__head">
        {items.length ? <LiveDot tone="waiting" pulse={pulse} /> : <span className="cc-panel__idle cc-panel__idle--waiting" aria-hidden="true" />}
        <h2 id={headingId} className="cc-panel__title heading">Waiting for you</h2>
        <span className="cc-panel__aside caption">{loading ? '' : items.length ? countLabel || `${items.length} ${items.length === 1 ? 'question' : 'questions'}` : 'Nothing needs you'}</span>
      </div>
      {loading ? (
        <Skeleton lines={2} height={14} />
      ) : items.length === 0 ? (
        <p className="cc-attn__empty small">When a Claude session stops to ask you something, it shows up here and you get a notification.</p>
      ) : null}
      {items.length ? (
        <ul className="cc-attn__list">
          {shown.map((it, i) => (
            <li key={it.id ?? i} className="cc-attn__item">
              <div className="cc-attn__top">
                <h3 className="cc-attn__title body-strong">
                  <button type="button" className="cc-attn__open cc-focus" onClick={it.onOpen}>{it.title}</button>
                </h3>
                {it.kind ? <Tag tone="outline" icon={kinds[it.kind].icon}>{kinds[it.kind].label}</Tag> : null}
                {it.project ? (
                  <span className="cc-attn__project caption">
                    <ColorDot color={it.project.color} size={8} />
                    {it.project.name}
                  </span>
                ) : null}
              </div>
              {it.question ? <p className={cx('cc-attn__q', 'small', !it.expanded && 'cc-attn__q--clamp')}>{it.question}</p> : null}
              {it.question && it.long ? (
                <button type="button" className="cc-link caption cc-focus" aria-expanded={it.expanded ? 'true' : 'false'} onClick={it.onToggle}>
                  {it.expanded ? 'Show less' : 'Show all'}
                </button>
              ) : null}
              <div className="cc-attn__foot">
                <Button size="sm" variant="primary" icon="chat" onClick={it.onRespond} aria-label={`Respond to ${it.title}`}>
                  Respond
                </Button>
                {it.asked ? <span className="cc-attn__asked caption">{it.asked}</span> : null}
              </div>
            </li>
          ))}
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
