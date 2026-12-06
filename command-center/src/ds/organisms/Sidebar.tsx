import { useId, useState } from 'react'
import type { IconName } from '../icons'
import { cx, type ProjectColor } from '../model'
import { LiveDot } from '../atoms/LiveDot'
import { NavItem } from '../molecules/NavItem'

export interface SidebarProject {
  id: string
  name: string
  color?: ProjectColor | (string & {})
  count?: number
  href?: string
}

export interface SidebarProps {
  /** The id of the current row: a nav id, a notebook id, a project id or `settings`. */
  active?: string
  /** Defaults to "Command Center". */
  title?: string
  /** The page rows; defaults to Home, Due dates and General tasks. */
  nav?: Array<{ id: string; label: string; icon: IconName; meta?: number | string; metaTone?: 'danger'; metaLabel?: string; href?: string }>
  /** Active projects, alphabetical. */
  projects?: SidebarProject[]
  /** Under the Archived projects disclosure. */
  archived?: SidebarProject[]
  /** Whether the disclosure starts open. */
  archivedOpen?: boolean
  notebooks?: Array<{ id: string; label: string; meta?: string; href?: string }>
  /** Connection lines at the bottom; each links to Settings, Machine. */
  status?: Array<{ label: string; ok?: boolean; href?: string; /** Something is going on now: a LiveDot instead of the connection dot. */ live?: boolean }>
  /** False hides Settings. */
  settings?: boolean
  settingsHref?: string
  /** The Due dates count when `nav` is not given; zero hides it. */
  dueMeta?: number | string
  generalCount?: number
  onNewProject?: () => void
  className?: string
}

const defaultNav = (dueMeta?: number | string, generalCount?: number): NonNullable<SidebarProps['nav']> => [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'due', label: 'Due dates', icon: 'calendar', meta: dueMeta },
  { id: 'general', label: 'General tasks', icon: 'list', meta: generalCount },
]

/**
 * The app's main navigation, a `nav` named "Main": pages, notebooks, active projects with open-task counts, the
 * Archived projects disclosure, Settings and the connection lines. Counts are read with their meaning (TR-005).
 */
export function Sidebar({ active = 'home', title, nav, projects = [], archived = [], archivedOpen, notebooks = [], status = [], settings, settingsHref, dueMeta, generalCount, onNewProject, className }: SidebarProps) {
  const [open, setOpen] = useState(!!archivedOpen)
  const archivedId = useId()
  return (
    <nav className={cx('cc-side', className)} aria-label="Main">
      <div className="cc-side__brand">
        <span className="cc-side__mark" aria-hidden="true">CC</span>
        <span className="cc-side__name">{title || 'Command Center'}</span>
      </div>
      {(nav ?? defaultNav(dueMeta, generalCount)).map((n) => {
        const hidden = n.id === 'due' && (n.meta === 0 || n.meta === '0')
        const metaLabel = n.metaLabel ?? (n.id === 'due' ? 'due today or overdue' : typeof n.meta === 'number' ? 'open tasks' : undefined)
        return <NavItem key={n.id} icon={n.icon} label={n.label} meta={hidden ? undefined : n.meta} metaTone={n.metaTone} metaLabel={metaLabel} href={n.href} active={active === n.id} />
      })}
      {notebooks.length ? (
        <>
          <div className="cc-side__group overline" role="heading" aria-level={2}>Notebooks</div>
          {notebooks.map((n) => <NavItem key={n.id} icon="book" label={n.label} meta={n.meta} href={n.href} active={active === n.id} />)}
        </>
      ) : null}
      <div className="cc-side__group overline" role="heading" aria-level={2}>Projects</div>
      {projects.map((p) => <NavItem key={p.id} color={p.color} label={p.name} title={p.name} meta={p.count} metaLabel="open tasks" href={p.href} active={active === p.id} />)}
      <NavItem icon="plus" label="New project" muted onClick={onNewProject} />
      {archived.length ? (
        <NavItem icon={open ? 'chevronDown' : 'chevron'} label="Archived projects" meta={archived.length} metaLabel="archived" muted expanded={open} controls={archivedId} onClick={() => setOpen(!open)} className="cc-side__archived" />
      ) : null}
      {open && archived.length ? (
        <div id={archivedId} className="cc-side__sub">
          {archived.map((p) => <NavItem key={p.id} color={p.color} faded label={p.name} title={p.name} href={p.href} active={active === p.id} />)}
        </div>
      ) : null}
      <div className="cc-side__spacer" />
      {settings !== false ? <NavItem icon="settings" label="Settings" href={settingsHref} active={active === 'settings'} /> : null}
      {status.length ? (
        <div className="cc-side__status caption">
          {status.map((s, i) => {
            const inner = (
              <>
                {s.live ? <LiveDot /> : <span className={s.ok === false ? 'cc-side__off' : 'cc-side__ok'} aria-hidden="true" />}
                {s.label}
              </>
            )
            return s.href ? (
              <a key={i} href={s.href} className="cc-side__statusline cc-focus" title="Open Settings, Machine">{inner}</a>
            ) : (
              <span key={i} className="cc-side__statusline">{inner}</span>
            )
          })}
        </div>
      ) : null}
    </nav>
  )
}
