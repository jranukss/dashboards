import type { TextareaHTMLAttributes } from 'react'
import { cx } from '../model'

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  /** Danger border and `aria-invalid`; the error text comes from the Field. */
  invalid?: boolean
}

/** A multi-line input for details, CLAUDE.md, replies and notes. Scrolls inside once it is full. */
export function TextArea({ className, invalid, ...rest }: TextAreaProps) {
  return <textarea {...rest} className={cx('cc-textarea', 'cc-focus', className)} aria-invalid={invalid ? 'true' : rest['aria-invalid']} />
}
