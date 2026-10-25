import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { cx } from '../model'
import { Icon } from '../atoms/Icon'

export interface FieldProps {
  label: string
  /** The control's id: the label points at it and the hint and error ids derive from it. */
  htmlFor: string
  hint?: string
  /** Error text; also sets `aria-invalid`, `invalid` and `aria-describedby` on the child. */
  error?: string
  children: ReactNode
  className?: string
}

interface Described {
  'aria-describedby'?: string
}

interface Invalidable extends Described {
  'aria-invalid'?: boolean | 'true' | 'false'
  invalid?: boolean
}

/**
 * A label, an optional hint, the control and its error, stacked. The hint (`<id>-hint`) and error
 * (`<id>-error`) are linked to the control with `aria-describedby`, so the label's own name stays short;
 * the error is `role="alert"` and is announced when it appears (WCAG 3.3.1).
 */
export function Field({ label, htmlFor, hint, error, children, className }: FieldProps) {
  const hintId = `${htmlFor}-hint`
  const errorId = `${htmlFor}-error`
  const child = Children.count(children) === 1 && isValidElement<Invalidable>(children) ? (children as ReactElement<Invalidable>) : null
  const describedBy = cx(child?.props['aria-describedby'], hint && hintId, error && errorId) || undefined
  const control = child && describedBy ? cloneElement(child, { 'aria-describedby': describedBy, ...(error ? { 'aria-invalid': 'true' as const, invalid: true } : null) }) : children
  return (
    <div className={cx('cc-field', error && 'cc-field--invalid', className)}>
      <div className="cc-field__label small">
        <label htmlFor={htmlFor}>{label}</label>
        {hint ? <span id={hintId} className="cc-field__hint caption">{hint}</span> : null}
      </div>
      {control}
      {error ? (
        <span id={errorId} className="cc-field__error caption" role="alert">
          <Icon name="alert" size={12} />
          {error}
        </span>
      ) : null}
    </div>
  )
}
