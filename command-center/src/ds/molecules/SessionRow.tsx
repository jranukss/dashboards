import { cx, type ProjectColor } from '../model'
import { ColorDot } from '../atoms/ColorDot'
import { Icon } from '../atoms/Icon'
import { SessionBadge, type SessionState } from '../atoms/SessionBadge'

export interface SessionRowProps {
  title: string
  state: SessionState
  /** The view it last used, shown as an icon and a word. */
  view?: 'chat' | 'terminal'
  owner?: { label: string; color?: ProjectColor | (string & {}) }
  /** Activity, the question, or the last text. */
  line?: string
  time?: string
  href?: string
  onOpen?: () => void
  className?: string
}

const KNOWN: Record<SessionState, true> = { working: true, waiting: true, idle: true, stopped: true }

/** One session in a list. One link or button. It has no aria-label: its name is built from the visible content in visible order, which is what WCAG 2.5.3 and axe label-content-name-mismatch need. */
export function SessionRow(p: SessionRowProps) {
  const s: SessionState = KNOWN[p.state] ? p.state : 'idle'
  const viewLabel = p.view === 'terminal' ? 'Terminal' : p.view === 'chat' ? 'Chat' : null
  const body = (
    <>
      <span className="cc-srow__main">
        <span className="cc-srow__title body-strong">{p.title}</span>
        {p.owner ? (
          <span className="cc-srow__owner caption">
            {p.owner.color ? <ColorDot color={p.owner.color} size={8} /> : null}
            {p.owner.label}
          </span>
        ) : null}
        {p.line ? <span className="cc-srow__line small">{p.line}</span> : null}
      </span>
      <span className="cc-srow__side">
        <SessionBadge state={s} />
        {p.time ? <span className="cc-srow__time mono-xs">{p.time}</span> : null}
        {viewLabel ? (
          <span className="cc-srow__view caption">
            <Icon name={p.view === 'terminal' ? 'terminal' : 'chat'} size={12} />
            {viewLabel}
          </span>
        ) : null}
      </span>
    </>
  )
  const className = cx('cc-srow', 'cc-focus', p.className)
  return p.href ? (
    <a href={p.href} onClick={p.onOpen} className={className}>{body}</a>
  ) : (
    <button type="button" onClick={p.onOpen} className={className}>{body}</button>
  )
}
