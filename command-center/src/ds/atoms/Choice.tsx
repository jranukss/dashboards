import { useId } from 'react'
import type { ChangeEventHandler, ReactNode } from 'react'
import { cx } from '../model'
import { Icon } from './Icon'

export interface ChoiceProps {
  label: string
  description?: string
  type?: 'radio' | 'checkbox'
  name?: string
  value?: string
  checked?: boolean
  defaultChecked?: boolean
  disabled?: boolean
  onChange?: ChangeEventHandler<HTMLInputElement>
  /** Extra content under the row, e.g. the "Other" text input. */
  children?: ReactNode
  id?: string
  className?: string
}

/** One answer choice: a native radio or checkbox in its label, so arrows, Space and the group come from the browser. */
export function Choice({ label, description, type, name, value, checked, defaultChecked, disabled, onChange, children, id, className }: ChoiceProps) {
  const generated = useId()
  const inputId = id ?? generated
  const kind = type === 'checkbox' ? 'checkbox' : 'radio'
  const selection = checked !== undefined ? { checked } : defaultChecked ? { defaultChecked: true } : {}
  return (
    <div className={cx('cc-choice-wrap', className)}>
      <label className={cx('cc-choice', disabled && 'cc-choice--disabled')} htmlFor={inputId}>
        <input
          id={inputId}
          type={kind}
          className="cc-choice__input"
          name={name}
          value={value}
          disabled={disabled}
          onChange={onChange}
          aria-describedby={description ? `${inputId}-d` : undefined}
          {...selection}
        />
        <span className={cx('cc-choice__mark', kind === 'checkbox' && 'cc-choice__mark--box')} aria-hidden="true">
          {kind === 'checkbox' ? <Icon name="check" size={12} strokeWidth={3} /> : null}
        </span>
        <span className="cc-choice__text">
          <span className="cc-choice__label body-strong">{label}</span>
          {description ? (
            <span id={`${inputId}-d`} className="cc-choice__desc small">
              {description}
            </span>
          ) : null}
        </span>
      </label>
      {children || null}
    </div>
  )
}
