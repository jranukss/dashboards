import { useEffect, useId, useRef, type ChangeEventHandler, type KeyboardEvent } from 'react'
import { cx, type ProjectColor } from '../model'
import { ColorDot } from '../atoms/ColorDot'
import { Icon } from '../atoms/Icon'
import { IconButton } from '../atoms/IconButton'
import { SessionBadge, type SessionState } from '../atoms/SessionBadge'
import { TextInput } from '../atoms/TextInput'
import { Menu, type MenuItem } from '../molecules/Menu'
import { Segmented } from '../molecules/Segmented'

export interface SessionHeaderProps {
  title: string
  crumbs?: Array<{ label: string; href?: string; color?: ProjectColor | (string & {}) }>
  state?: SessionState
  pulse?: boolean
  activity?: string
  folder?: string
  fullFolder?: string
  view?: 'chat' | 'terminal'
  onViewChange?: (view: 'chat' | 'terminal') => void
  viewDisabled?: boolean
  /** No View switch at all (an archived project's session, which can only be read). */
  hideView?: boolean
  /** Views that cannot be chosen yet, each with the reason shown as its title (the page passes Terminal until it exists). */
  disabledViews?: Partial<Record<'chat' | 'terminal', string>>
  menu?: MenuItem[]
  editing?: boolean
  draft?: string
  onDraftChange?: ChangeEventHandler<HTMLInputElement>
  /** Blur saves; the page decides what an empty draft means (it reverts). */
  onCommit?: () => void
  onRename?: () => void
  /** Escape in the title field: put the old title back. */
  onCancel?: () => void
  readOnly?: boolean
  id?: string
  className?: string
}

const VIEWS = [
  { value: 'chat', label: 'Chat' },
  { value: 'terminal', label: 'Terminal' },
]

/**
 * The top of a session page: where it belongs, the title (an h1 that takes focus when the page opens), the Chat | Terminal switch,
 * a menu, then state, activity and folder. DOM order is location, title, actions, meta, as PageHeader (TR-013).
 */
export function SessionHeader(p: SessionHeaderProps) {
  const generated = useId()
  const tid = p.id ?? generated
  const crumbs = p.crumbs ?? []
  const root = useRef<HTMLElement>(null)
  // Escape leaves the field without a save: the blur that follows must not commit, and focus goes back to the pen.
  const cancelled = useRef(false)
  // A header that mounts already editing (a gallery state) does not steal focus; only opening the field moves it.
  const wasEditing = useRef(p.editing)
  useEffect(() => {
    const opened = p.editing && !wasEditing.current
    wasEditing.current = p.editing
    if (opened) {
      const field = root.current?.querySelector<HTMLInputElement>('.cc-shead__edit')
      field?.focus()
      field?.select()
    } else if (cancelled.current) {
      cancelled.current = false
      root.current?.querySelector<HTMLElement>('.cc-shead__titlerow button')?.focus()
    }
  }, [p.editing])
  const onEditKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    cancelled.current = true
    p.onCancel?.()
  }
  const onEditBlur = () => {
    if (!cancelled.current) p.onCommit?.()
  }
  return (
    <header ref={root} className={cx('cc-shead', p.className)}>
      {crumbs.length ? (
        <nav className="cc-head__crumb small" aria-label="Session location">
          <ol className="cc-head__crumbs">
            {crumbs.map((c, i) => {
              const last = i === crumbs.length - 1
              return (
                <li key={i}>
                  {i ? <Icon name="chevron" size={12} /> : null}
                  {c.color ? <ColorDot color={c.color} size={8} /> : null}
                  {c.href && !last ? <a href={c.href}>{c.label}</a> : <span aria-current={last ? 'page' : undefined}>{c.label}</span>}
                </li>
              )
            })}
          </ol>
        </nav>
      ) : null}
      <div className="cc-shead__titlerow">
        {p.editing ? (
          <TextInput id={`${tid}-edit`} className="cc-shead__edit" aria-label="Session title" value={p.draft} onChange={p.onDraftChange} onBlur={onEditBlur} onKeyDown={onEditKey} />
        ) : (
          <h1 id={`${tid}-title`} className="cc-shead__title title" tabIndex={-1}>
            {p.title}
          </h1>
        )}
        {p.editing || p.readOnly || !p.onRename ? null : <IconButton icon="pen" label="Edit title" variant="ghost" onClick={p.onRename} />}
      </div>
      <div className="cc-shead__actions">
        {p.hideView ? null : (
          <Segmented
            label="View"
            options={VIEWS.map((v) => {
              const reason = p.disabledViews?.[v.value as 'chat' | 'terminal']
              return reason === undefined ? v : { ...v, disabled: true, title: reason }
            })}
            value={p.view ?? 'chat'}
            onChange={(v) => p.onViewChange?.(v as 'chat' | 'terminal')}
            disabled={p.viewDisabled || p.readOnly}
          />
        )}
        {p.menu?.length ? <Menu icon="dots" label="Session options" variant="ghost" align="end" items={p.menu} /> : null}
      </div>
      <div className="cc-shead__meta small">
        {p.state ? <SessionBadge state={p.state} pulse={p.pulse} /> : null}
        {p.activity ? <span className="cc-shead__act">{p.activity}</span> : null}
        {p.folder ? (
          <span className="cc-shead__folder mono-sm" title={p.fullFolder ?? p.folder}>
            <Icon name="folder" size={12} />
            {p.folder}
          </span>
        ) : null}
      </div>
    </header>
  )
}
