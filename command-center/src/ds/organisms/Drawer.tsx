import { useId, type ReactNode } from 'react'
import { cx } from '../model'
import { IconButton } from '../atoms/IconButton'
import { Skeleton } from '../atoms/Skeleton'
import { ModalLayer } from './ModalLayer'

export interface DrawerProps {
  title: string
  /** Next to the title: the Edit title pen. */
  titleAction?: ReactNode
  /** Above the title: the status, tags and project. */
  eyebrow?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  /** `false` renders nothing. */
  open?: boolean
  /** In the page flow, without the scrim or any focus handling. Docs and the gallery only. */
  inline?: boolean
  /** A skeleton replaces the body and it is `aria-busy`. */
  loading?: boolean
  onClose?: () => void
  id?: string
  className?: string
}

/**
 * A side panel over the page for one task. Focus moves to the title heading on open (unless a child
 * already took it, as the reply box does) and returns to the opener on close; Tab stays inside; Escape,
 * Close and a scrim click close. The body scrolls; the header and footer stay. A `div`, not the bundle's `aside`: axe forbids role dialog on an aside.
 */
export function Drawer({ title, titleAction, eyebrow, children, footer, open, inline, loading, onClose, id, className }: DrawerProps) {
  const generated = useId()
  const base = id ?? generated
  if (open === false) return null
  const panel = (
    <div className={cx('cc-drawer', inline && 'cc-drawer--inline', className)} role="dialog" aria-modal={inline ? undefined : 'true'} aria-labelledby={`${base}-title`} tabIndex={inline ? undefined : -1}>
      <div className="cc-drawer__head">
        <div className="cc-drawer__heading">
          {eyebrow ? <div className="cc-drawer__eyebrow">{eyebrow}</div> : null}
          <div className="cc-drawer__titlerow">
            <h2 id={`${base}-title`} className="cc-drawer__title title" tabIndex={-1}>{title}</h2>
            {titleAction ?? null}
          </div>
        </div>
        <IconButton icon="close" label="Close" variant="ghost" onClick={onClose} />
      </div>
      <div className="cc-drawer__body" aria-busy={loading ? 'true' : undefined}>
        {loading ? <Skeleton lines={6} height={14} /> : children}
      </div>
      {footer ? <div className="cc-drawer__foot">{footer}</div> : null}
    </div>
  )
  if (inline) return panel
  return (
    <ModalLayer scrimClassName="cc-drawer-scrim" initialFocus="title" keepTyped={false} onClose={onClose}>
      {panel}
    </ModalLayer>
  )
}
