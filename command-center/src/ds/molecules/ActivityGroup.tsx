import { useId, useState, type ReactNode } from 'react'
import { cx } from '../model'
import { Icon } from '../atoms/Icon'
import { LiveDot } from '../atoms/LiveDot'
import type { IconName } from '../icons'

export interface ActivityItem {
  id?: string
  kind?: 'run' | 'edit' | 'read' | 'search' | 'web' | 'think' | 'other'
  /** v1's describeTool wording: "Editing calc.py", "Running npm test". */
  label: string
  state?: 'running' | 'done' | 'failed'
  /** Output or thinking text; makes the row expandable. */
  detail?: ReactNode
  open?: boolean
}

export interface ActivityGroupProps {
  items: ActivityItem[]
  summary?: string
  time?: string
  open?: boolean
  defaultOpen?: boolean
  onToggle?: (open: boolean) => void
  id?: string
  className?: string
}

const TOOL_ICON: Record<string, IconName> = { run: 'terminal', edit: 'pen', read: 'file', search: 'search', web: 'external', think: 'spark', other: 'chat' }

function ActivityRow({ item }: { item: ActivityItem }) {
  const [open, setOpen] = useState(!!item.open)
  const generated = useId()
  const id = item.id ?? generated
  const hasDetail = item.detail != null
  const state = item.state ?? 'done'
  const lead = (
    <span className="cc-act__icon" aria-hidden="true">
      <Icon name={TOOL_ICON[item.kind ?? 'other'] ?? 'chat'} size={12} />
    </span>
  )
  const label = <span className="cc-act__label">{item.label}</span>
  const tail =
    state === 'running' ? (
      <span className="cc-act__state caption"><LiveDot tone="progress" />Running</span>
    ) : state === 'failed' ? (
      <span className="cc-act__state cc-act__state--failed caption"><Icon name="alert" size={12} />Failed</span>
    ) : (
      <span className="cc-act__state caption"><Icon name="check" size={12} /><span className="cc-sr">Done</span></span>
    )
  return (
    <li className={cx('cc-act__row', `cc-act__row--${state}`)}>
      {hasDetail ? (
        <button type="button" className="cc-act__rowbtn cc-focus mono-sm" aria-expanded={open ? 'true' : 'false'} aria-controls={id} onClick={() => setOpen(!open)}>
          {lead}
          {label}
          {tail}
          <Icon name={open ? 'chevronDown' : 'chevron'} size={12} />
        </button>
      ) : (
        <div className="cc-act__rowline mono-sm">
          {lead}
          {label}
          {tail}
        </div>
      )}
      {hasDetail && open ? (
        <pre id={id} className="cc-act__detail mono-xs" tabIndex={0} role="region" aria-label={`Details of ${item.label}; use arrow keys to scroll`}>
          {item.detail}
        </pre>
      ) : null}
    </li>
  )
}

/** Claude's steps between two messages on one line: "Editing calc.py" while one runs, "4 steps" when done. Thinking is a row with kind "think". */
export function ActivityGroup(p: ActivityGroupProps) {
  const [inner, setInner] = useState(!!p.defaultOpen)
  const open = p.open !== undefined ? p.open : inner
  const generated = useId()
  const id = p.id ?? generated
  const items = p.items
  const running = items.filter((i) => i.state === 'running')
  const failed = items.filter((i) => i.state === 'failed').length
  const summary = p.summary || (running.length ? running[running.length - 1].label : `${items.length} ${items.length === 1 ? 'step' : 'steps'}${failed ? `, ${failed} failed` : ''}`)
  function toggle() {
    setInner(!open)
    p.onToggle?.(!open)
  }
  return (
    <div className={cx('cc-act', running.length > 0 && 'cc-act--running', failed > 0 && !running.length && 'cc-act--failed', p.className)}>
      <button type="button" className="cc-act__head cc-focus caption" aria-expanded={open ? 'true' : 'false'} aria-controls={id} onClick={toggle}>
        <Icon name={open ? 'chevronDown' : 'chevron'} size={12} />
        {running.length ? <LiveDot tone="progress" /> : failed ? <Icon name="alert" size={12} /> : <Icon name="check" size={12} />}
        <span className="cc-sr">Steps: </span>
        <span className="cc-act__summary">{summary}</span>
        {p.time ? <span className="cc-msg__time mono-xs">{p.time}</span> : null}
      </button>
      {open ? (
        <ul id={id} className="cc-act__list">
          {items.map((it, i) => (
            <ActivityRow key={it.id ?? i} item={it} />
          ))}
        </ul>
      ) : null}
    </div>
  )
}
