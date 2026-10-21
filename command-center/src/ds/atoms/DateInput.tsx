import type { InputHTMLAttributes } from 'react'
import { cx } from '../model'
import { Button } from './Button'

export interface DateInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  /** YYYY-MM-DD */
  value?: string
  onClear?: () => void
  /** The Clear button's text; its name adds the input's aria-label, or "due date". */
  clearLabel?: string
  /** Danger border and `aria-invalid`; the error text comes from the Field. */
  invalid?: boolean
}

/**
 * The due-date control (Q-034): a native date input, so the OS picker, typing and screen readers all
 * work, plus Clear ("Clear due date"), which is disabled while there is no date.
 */
export function DateInput({ className, onClear, clearLabel, invalid, ...rest }: DateInputProps) {
  const hasValue = rest.value != null ? !!rest.value : !!rest.defaultValue
  const clearText = clearLabel || 'Clear'
  return (
    <div className={cx('cc-date', className)}>
      <input {...rest} type="date" className="cc-input cc-date__input cc-focus" aria-invalid={invalid ? 'true' : rest['aria-invalid']} />
      {onClear || hasValue ? (
        <Button variant="ghost" onClick={onClear} disabled={rest.disabled || !hasValue} aria-label={`${clearText} ${rest['aria-label'] ?? 'due date'}`}>
          {clearText}
        </Button>
      ) : null}
    </div>
  )
}
