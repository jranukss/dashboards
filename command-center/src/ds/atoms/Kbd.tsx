import type { ReactNode } from 'react'
import { cx } from '../model'

export interface KbdProps {
  /** The key text, with Windows names ("Ctrl"). */
  children?: ReactNode
  className?: string
}

/** A keyboard key in mono. */
export function Kbd({ children, className }: KbdProps) {
  return <kbd className={cx('cc-kbd', 'mono-sm', className)}>{children}</kbd>
}
