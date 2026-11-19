import type { ReactNode } from 'react'
import { cx } from '../model'
import { Icon } from './Icon'
import { LiveDot } from './LiveDot'

export type SessionState = 'working' | 'waiting' | 'idle' | 'stopped'

export interface SessionBadgeProps {
  state: SessionState
  children?: ReactNode
  /** Pulse the dot 3 times; only for a change seen while the page is open (Q-048). */
  pulse?: boolean
  className?: string
}

const WORD: Record<SessionState, string> = {
  working: 'Working',
  waiting: 'Waiting for you',
  idle: 'Idle',
  stopped: 'Stopped',
}

/** A session's own words (C-SES-1), next to the five task statuses in StatusBadge. The word is text; the mark is hidden. */
export function SessionBadge({ state, children, pulse, className }: SessionBadgeProps) {
  const s: SessionState = WORD[state] ? state : 'idle'
  const lead =
    s === 'working' ? (
      <LiveDot tone="progress" pulse={pulse} />
    ) : s === 'waiting' ? (
      <LiveDot tone="waiting" pulse={pulse} />
    ) : (
      <Icon name={s === 'stopped' ? 'stop' : 'clock'} size={12} />
    )
  return (
    <span className={cx('cc-badge', 'caption', `cc-badge--s-${s}`, className)}>
      {lead}
      {children || WORD[s]}
    </span>
  )
}
