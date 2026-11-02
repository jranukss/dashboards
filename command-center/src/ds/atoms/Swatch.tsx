import type { KeyboardEventHandler } from 'react'
import { cx, projectColor, type ProjectColor } from '../model'
import { Icon } from './Icon'

export interface SwatchProps {
  /** A project colour name, or any CSS colour. */
  color: ProjectColor | (string & {})
  selected?: boolean
  /** The accessible name and tooltip; defaults to the colour name ("Teal"). */
  label?: string
  /** Hover text only, when it should say something other than the name (a disabled swatch's reason, TR-019). The accessible name stays the colour. */
  title?: string
  onClick?: () => void
  onKeyDown?: KeyboardEventHandler
  /** The group gives the selected swatch 0 and the others -1 (one Tab stop). */
  tabIndex?: number
  /** For archived projects. */
  disabled?: boolean
  className?: string
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/**
 * One project-colour choice: `role="radio"` named by its colour. The selected one shows a ring and a
 * check, so the choice is not shown by colour alone. The group (SwatchGroup) supplies the radiogroup and arrow keys.
 */
export function Swatch({ color, selected, label, title, onClick, onKeyDown, tabIndex, disabled, className }: SwatchProps) {
  const name = label || capitalize(color)
  return (
    <button
      type="button"
      role="radio"
      className={cx('cc-swatch', 'cc-focus', className)}
      aria-label={name}
      title={title ?? name}
      aria-checked={selected ? 'true' : 'false'}
      tabIndex={tabIndex}
      disabled={disabled}
      onClick={onClick}
      onKeyDown={onKeyDown}
      style={{ background: projectColor(color) }}
    >
      {selected ? <Icon name="check" size={16} strokeWidth={2.5} /> : null}
    </button>
  )
}
