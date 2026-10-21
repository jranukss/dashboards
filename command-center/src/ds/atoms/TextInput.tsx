import type { InputHTMLAttributes } from 'react'
import { cx } from '../model'

export interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Danger border and `aria-invalid`; the error text comes from the Field. */
  invalid?: boolean
}

/** A single-line input at control height. Always inside a Field, which gives it its label. */
export function TextInput({ className, invalid, ...rest }: TextInputProps) {
  return <input {...rest} className={cx('cc-input', 'cc-focus', className)} aria-invalid={invalid ? 'true' : rest['aria-invalid']} />
}
