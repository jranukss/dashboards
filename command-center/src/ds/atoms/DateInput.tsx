import { useRef, type InputHTMLAttributes } from 'react'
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
 * work, plus Clear ("Clear due date"), which is disabled while there is no date. Clear hands focus to the
 * date field, since the button disables itself and focus would otherwise drop to the page.
 */
export function DateInput({ className, onClear, clearLabel, invalid, ...rest }: DateInputProps) {
  const hasValue = rest.value != null ? !!rest.value : !!rest.defaultValue
  const inputRef = useRef<HTMLInputElement>(null)
  const clearText = clearLabel || 'Clear'
  return (
    <div className={cx('cc-date', className)}>
      <input {...rest} ref={inputRef} type="date" className="cc-input cc-date__input cc-focus" aria-invalid={invalid ? 'true' : rest['aria-invalid']} />
      {onClear || hasValue ? (
        <Button variant="ghost" onClick={() => {
            onClear?.()
            inputRef.current?.focus()
          }} disabled={rest.disabled || !hasValue} aria-label={`${clearText} ${rest['aria-label'] ?? 'due date'}`}>
          {clearText}
        </Button>
      ) : null}
    </div>
  )
}
