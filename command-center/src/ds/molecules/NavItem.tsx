import type { IconName } from '../icons'
import { cx, type ProjectColor } from '../model'
import { ColorDot } from '../atoms/ColorDot'
import { Icon } from '../atoms/Icon'

export interface NavItemProps {
  label: string
  icon?: IconName
  /** A project dot instead of an icon. */
  color?: ProjectColor | (string & {})
  /** A count (mono) or a note. */
  meta?: number | string
  /** What the count means; read after the label: "Playground, 5 open tasks". */
  metaLabel?: string
  /** `danger` adds an alert icon to the red count, so it is not colour alone. */
  metaTone?: 'danger'
  active?: boolean
  href?: string
  onClick?: () => void
  /** Makes the row a disclosure button with `aria-expanded`. */
  expanded?: boolean
  controls?: string
  muted?: boolean
  /** For archived projects. */
  faded?: boolean
  /** The full name, when the label is cut with an ellipsis. */
  title?: string
  className?: string
}

/** One row of the sidebar: a link (`aria-current="page"` when active) or a button, 44 px tall. */
export function NavItem({ label, icon, color, meta, metaLabel, metaTone, active, href, onClick, expanded, controls, muted, faded, title, className }: NavItemProps) {
  const lead = color ? <ColorDot color={color} size={9} faded={faded} /> : icon ? <Icon name={icon} size={17} /> : null
  const hasMeta = meta != null && meta !== ''
  const content = (
    <>
      {lead}
      <span className="cc-nav__label">{label}</span>
      {hasMeta ? (
        <>
          {metaLabel ? null : ' '}
          <span className={cx('cc-nav__meta', typeof meta === 'number' ? 'mono-sm' : 'caption', metaTone === 'danger' && 'cc-nav__meta--danger')} aria-hidden={metaLabel ? 'true' : undefined}>
            {metaTone === 'danger' ? <Icon name="alert" size={12} /> : null}
            {meta}
          </span>
        </>
      ) : null}
      {hasMeta && metaLabel ? <span className="cc-sr">, {meta} {metaLabel}</span> : null}
    </>
  )
  const props = {
    title,
    className: cx('cc-nav', 'cc-focus', muted && 'cc-nav--muted', className),
    'aria-current': active ? ('page' as const) : undefined,
    'aria-expanded': expanded === undefined ? undefined : expanded ? ('true' as const) : ('false' as const),
    'aria-controls': controls,
    onClick,
  }
  return href ? (
    <a {...props} href={href}>{content}</a>
  ) : (
    <button {...props} type="button">{content}</button>
  )
}
