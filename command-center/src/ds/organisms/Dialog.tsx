import { useId, type ReactNode } from 'react'
import { cx } from '../model'
import { Icon } from '../atoms/Icon'
import { IconButton } from '../atoms/IconButton'
import { ModalLayer } from './ModalLayer'

export interface DialogProps {
  title: string
  description?: string
  children?: ReactNode
  /** Actions, primary last; Cancel (ghost) first. */
  footer?: ReactNode
  /** `false` renders nothing. */
  open?: boolean
  /** In the page flow, without the scrim or any focus handling. Docs and the gallery only. */
  inline?: boolean
  /** `confirm` 480, `form` 560, `command` 760 px. */
  size?: 'confirm' | 'form' | 'command'
  /** Overrides `size`, in px. */
  width?: number
  /** `alertdialog` for destructive confirmations: focus starts on Cancel. */
  role?: 'dialog' | 'alertdialog'
  /** No header or Close: the command bar. `title` becomes its accessible name. */
  bare?: boolean
  /** The server refused: shown at the top, the fields are kept. */
  error?: ReactNode
  /** Why Close does nothing right now: it stays focusable, described by this and inert. */
  closeReason?: string
  onClose?: () => void
  id?: string
  className?: string
}

const widths = { confirm: 480, form: 560, command: 760 }

/**
 * A modal for a decision or a short form. Focus starts on the first field (Cancel for an
 * `alertdialog`, the primary button when there are no fields), Tab stays inside, Escape and Close cancel,
 * a scrim click closes only while nothing has been typed, and focus returns to the opener.
 */
export function Dialog({ title, description, children, footer, open, inline, size, width, role = 'dialog', bare, error, closeReason, onClose, id, className }: DialogProps) {
  const generated = useId()
  const base = id ?? generated
  if (open === false) return null
  const panel = (
    <div
      className={cx('cc-dialog', className)}
      role={role}
      aria-modal={inline ? undefined : 'true'}
      aria-labelledby={bare ? undefined : `${base}-title`}
      aria-label={bare ? title : undefined}
      aria-describedby={description ? `${base}-desc` : undefined}
      tabIndex={inline ? undefined : -1}
      style={{ maxWidth: width || (size && widths[size]) || 520 }}
    >
      {bare ? null : (
        <div className="cc-dialog__head">
          <div className="cc-dialog__heading">
            <h2 id={`${base}-title`} className="cc-dialog__title title">{title}</h2>
            {description ? <p id={`${base}-desc`} className="cc-dialog__desc small">{description}</p> : null}
          </div>
          <IconButton icon="close" label="Close" variant="ghost" disabledReason={closeReason} onClick={onClose} />
        </div>
      )}
      {error ? (
        <div className="cc-dialog__error small" role="alert">
          <Icon name="alert" size={14} />
          {error}
        </div>
      ) : null}
      {children ? <div className="cc-dialog__body">{children}</div> : null}
      {footer ? <div className="cc-dialog__foot">{footer}</div> : null}
    </div>
  )
  if (inline) return panel
  return (
    <ModalLayer scrimClassName="cc-dialog-scrim" initialFocus={role === 'alertdialog' ? 'cancel' : 'field'} keepTyped onClose={onClose}>
      {panel}
    </ModalLayer>
  )
}
