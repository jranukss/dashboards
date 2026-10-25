import type { SelectHTMLAttributes } from 'react'
import { cx } from '../model'

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  /** A string is both the value and the label. Over 12 options, use Combobox. */
  options: Array<string | { value: string; label: string }>
  /** Danger border and `aria-invalid`; the error text comes from the Field. */
  invalid?: boolean
  /**
   * For archived views that show a value Juan cannot change: readable and focusable, no arrow, and every
   * mouse and key change is blocked here, because a native select ignores `readonly`. Use `disabled`
   * instead when an action is blocked for a reason shown beside it.
   */
  readOnly?: boolean
}

/** A native select styled like the inputs. */
export function Select({ className, options, invalid, readOnly, ...rest }: SelectProps) {
  const guard = readOnly
    ? {
        'aria-readonly': 'true' as const,
        // Anything that still gets through (a screen reader or a touch picker) is put back: a controlled
        // select is reset by React, an uncontrolled one goes back to its default option.
        onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
          const initial = Array.from(e.target.options).find((o) => o.defaultSelected) ?? e.target.options[0]
          e.target.value = initial.value
        },
        // Block the picker but keep focus on the select, since preventing mousedown also stops the focus.
        onMouseDown: (e: React.MouseEvent<HTMLSelectElement>) => {
          e.preventDefault()
          e.currentTarget.focus()
        },
        onKeyDown: (e: React.KeyboardEvent<HTMLSelectElement>) => {
          if (e.key !== 'Tab' && e.key !== 'Shift') e.preventDefault()
        },
      }
    : null
  return (
    <select
      {...rest}
      {...guard}
      className={cx('cc-select', 'cc-focus', readOnly && 'cc-select--readonly', className)}
      aria-invalid={invalid ? 'true' : rest['aria-invalid']}
    >
      {options.map((opt) => {
        const o = typeof opt === 'string' ? { value: opt, label: opt } : opt
        return (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        )
      })}
    </select>
  )
}
