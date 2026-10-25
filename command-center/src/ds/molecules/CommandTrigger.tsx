import { useId } from 'react'
import { cx } from '../model'
import { Icon } from '../atoms/Icon'
import { Kbd } from '../atoms/Kbd'

export interface CommandTriggerProps {
  /** A real example with one of Juan's projects. */
  placeholder?: string
  /** The key text, default "Ctrl K". */
  shortcut?: string
  onClick?: () => void
  disabled?: boolean
  /** Why it is disabled ("Claude CLI not found"); linked with `aria-describedby`. */
  disabledReason?: string
  className?: string
}

/** The wide button that opens the command bar. Named "Tell Claude what to do (Ctrl+K)". Once per screen. */
export function CommandTrigger({ placeholder, shortcut = 'Ctrl K', onClick, disabled, disabledReason, className }: CommandTriggerProps) {
  const why = useId()
  const showReason = disabled && disabledReason
  return (
    <div className="cc-cmd-wrap">
      <button
        type="button"
        className={cx('cc-cmd', 'cc-focus', className)}
        onClick={onClick}
        disabled={disabled}
        aria-label={`Tell Claude what to do (${shortcut.replace(' ', '+')})`}
        aria-keyshortcuts={shortcut.replace('Ctrl', 'Control').replace(' ', '+')}
        aria-describedby={showReason ? why : undefined}
      >
        <span className="cc-cmd__spark" aria-hidden="true">
          <Icon name="spark" size={18} />
        </span>
        <span className="cc-cmd__text" aria-hidden="true">{placeholder || 'Tell Claude what to do'}</span>
        <Kbd>{shortcut}</Kbd>
      </button>
      {showReason ? (
        <span id={why} className="cc-cmd__why caption">
          <Icon name="alert" size={12} />
          {disabledReason}
        </span>
      ) : null}
    </div>
  )
}
