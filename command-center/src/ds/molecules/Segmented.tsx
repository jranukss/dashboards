import { useState } from 'react'
import { cx } from '../model'
import { Icon } from '../atoms/Icon'
import { moveRadio } from './roving'

export interface SegmentedProps {
  /** A `disabled` option stays in the group, is skipped by the arrows, and says why in its `title`. */
  options: Array<{ value: string; label: string; disabled?: boolean; title?: string }>
  value?: string
  defaultValue?: string
  onChange?: (value: string) => void
  /** The group's accessible name. */
  label?: string
  disabled?: boolean
  className?: string
}

/**
 * A one-of-few choice as joined buttons (up to four; more use Select). A `radiogroup` with a roving
 * tabindex: one Tab stop (the selected option, or the first when none is), arrows move and select.
 */
export function Segmented({ options, value, defaultValue, onChange, label, disabled, className }: SegmentedProps) {
  const [own, setOwn] = useState(defaultValue ?? options[0]?.value)
  const current = value !== undefined ? value : own
  const stop = Math.max(0, options.findIndex((o) => o.value === current))
  const select = (v: string) => {
    setOwn(v)
    onChange?.(v)
  }
  return (
    <div className={cx('cc-seg', className)} role="radiogroup" aria-label={label} aria-disabled={disabled ? 'true' : undefined}>
      {options.map((o, i) => {
        const on = o.value === current
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            className="cc-seg__opt cc-focus"
            aria-checked={on ? 'true' : 'false'}
            tabIndex={i === stop ? 0 : -1}
            title={o.title}
            disabled={disabled || o.disabled}
            onClick={() => select(o.value)}
            onKeyDown={(e) => moveRadio(e, i, options.length, (n) => select(options[n].value), (n) => !!options[n].disabled)}
          >
            {on ? <Icon name="check" size={12} strokeWidth={3} className="cc-seg__check" /> : null}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
