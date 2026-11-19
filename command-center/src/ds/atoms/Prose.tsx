import type { ReactNode } from 'react'
import { cx } from '../model'

export interface ProseProps {
  children?: ReactNode
  className?: string
}

/** Styling for rendered markdown from Claude: headings step down, long words wrap (TR-023), tables and code scroll in their own box. */
export function Prose({ children, className }: ProseProps) {
  return <div className={cx('cc-prose', 'small', className)}>{children}</div>
}
