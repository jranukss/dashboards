import type { SelectHTMLAttributes } from 'react'
import { cx } from '../model'

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  /** A string is both the value and the label. Over 12 options, use Combobox. */
  options: Array<string | { value: string; label: string }>
  /** Danger border and `aria-invalid`; the error text comes from the Field. */
  invalid?: boolean
}

/** A native select styled like the inputs. */
export function Select({ className, options, invalid, ...rest }: SelectProps) {
  return (
    <select {...rest} className={cx('cc-select', 'cc-focus', className)} aria-invalid={invalid ? 'true' : rest['aria-invalid']}>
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
