import type { ReactNode } from 'react'
import { cx } from '../model'
import { Button } from '../atoms/Button'
import { LiveDot } from '../atoms/LiveDot'

export interface SessionLogProps {
  children?: ReactNode
  working?: { activity?: string; elapsed?: string; pulse?: boolean }
  /** Shown at the end of the log while a request waits, e.g. "Waiting for you". */
  waiting?: string
  jump?: boolean
  jumpLabel?: string
  onJump?: () => void
  /** The one announcement region: short sentences the app writes. */
  status?: string
  label?: string
  className?: string
}

/**
 * The scrolling message list of a session, its live status line at the end and "New messages". Streaming text is never announced word by word:
 * the log is `aria-live="off"` and the app writes one short sentence per event into `status`.
 */
export function SessionLog(p: SessionLogProps) {
  const w = p.working
  return (
    <div className={cx('cc-slog', p.className)}>
      <div className="cc-slog__scroll" role="log" tabIndex={0} aria-label={p.label ?? 'Session messages'} aria-live="off">
        <div className="cc-slog__inner">
          {p.children}
          {w ? (
            <p className="cc-slog__work small">
              <LiveDot tone="progress" pulse={w.pulse} />
              <span>Claude is working</span>
              {w.activity ? <span className="cc-slog__act">{` · ${w.activity}`}</span> : null}
              {w.elapsed ? <span className="cc-slog__time mono-sm">{w.elapsed}</span> : null}
            </p>
          ) : null}
          {p.waiting ? (
            <p className="cc-slog__work cc-slog__work--waiting small">
              <LiveDot tone="waiting" />
              <span>{p.waiting}</span>
            </p>
          ) : null}
        </div>
      </div>
      {p.jump ? (
        <Button className="cc-slog__jump" size="sm" variant="secondary" icon="arrowDown" onClick={p.onJump}>
          {p.jumpLabel ?? 'New messages'}
        </Button>
      ) : null}
      <div className="cc-sr" role="status">
        {p.status ?? ''}
      </div>
    </div>
  )
}
