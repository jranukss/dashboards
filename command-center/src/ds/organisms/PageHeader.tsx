import type { ReactNode } from 'react'
import { cx, projectColor, type ProjectColor } from '../model'
import { Icon } from '../atoms/Icon'

export interface PageHeaderProps {
  title: ReactNode
  /** The project mark before the title. */
  color?: ProjectColor | (string & {})
  /** Archived projects. */
  faded?: boolean
  crumbs?: Array<{ label: string; href?: string }>
  eyebrow?: ReactNode
  meta?: ReactNode
  /** No more than three, and one primary. */
  actions?: ReactNode
  /** Home uses `xl`. */
  size?: 'md' | 'xl'
  className?: string
}

/**
 * The top of a page: breadcrumb, the one `h1` with the project mark, a meta line and the page's actions.
 * `actions` come before `meta` in the DOM so Tab reaches them first; the grid in cc.css keeps the look (TR-013).
 */
export function PageHeader({ title, color, faded, crumbs = [], eyebrow, meta, actions, size, className }: PageHeaderProps) {
  return (
    <header className={cx('cc-head', className)}>
      {crumbs.length ? (
        <nav className="cc-head__crumb small" aria-label="Breadcrumb">
          <ol className="cc-head__crumbs">
            {crumbs.map((c, i) => {
              const last = i === crumbs.length - 1
              return (
                <li key={i}>
                  {i ? <Icon name="chevron" size={12} /> : null}
                  {c.href && !last ? <a href={c.href}>{c.label}</a> : <span aria-current={last ? 'page' : undefined}>{c.label}</span>}
                </li>
              )
            })}
          </ol>
        </nav>
      ) : null}
      {eyebrow ? <div className="cc-head__eyebrow small">{eyebrow}</div> : null}
      <h1 className={cx('cc-head__title', size === 'xl' ? 'display-xl' : 'display', faded && 'cc-head__title--faded')}>
        {color ? <span className="cc-head__mark" aria-hidden="true" style={{ background: projectColor(color), opacity: faded ? 0.45 : 1 }} /> : null}
        {title}
      </h1>
      {actions ? <div className="cc-head__actions">{actions}</div> : null}
      {meta ? <div className="cc-head__meta small">{meta}</div> : null}
    </header>
  )
}
