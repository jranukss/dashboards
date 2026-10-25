import { cx } from '../model'
import { Button } from '../atoms/Button'

export interface MeetingRowProps {
  /** Start, 24-hour: "14:30". */
  time: string
  /** End, shown in the callout: "14:30 – 15:00". */
  end?: string
  title: string
  /** Duration, attendees, place. */
  meta?: string
  joinUrl?: string
  /** The dark callout for the upcoming meeting. */
  next?: boolean
  /** The countdown in the callout: "in 25 min", or "Now". */
  startsIn?: string
  /** A meeting that has started (Q-026): the countdown is inverted. */
  now?: boolean
  className?: string
}

/** One meeting: time, title, details and Join (named "Join ‹title›", opens a new tab). `next` makes it the callout. */
export function MeetingRow({ time, end, title, meta, joinUrl, next, startsIn, now, className }: MeetingRowProps) {
  const join = joinUrl ? (
    <Button href={joinUrl} size={next ? 'md' : 'sm'} variant={next ? 'secondary' : 'ghost'} icon="video" target="_blank" rel="noreferrer" aria-label={`Join ${title}`}>
      Join
    </Button>
  ) : null
  if (next) {
    return (
      <div className={cx('cc-meet', 'cc-meet--next', className)}>
        <div className="cc-meet__head">
          {startsIn ? <span className={cx('cc-meet__soon', 'caption', now && 'cc-meet__soon--now')}>{startsIn}</span> : null}
          <span className="cc-meet__time mono-sm">{end ? `${time} – ${end}` : time}</span>
        </div>
        <div className="cc-meet__title title">{title}</div>
        {meta ? <div className="cc-meet__meta small">{meta}</div> : null}
        {join ? <div>{join}</div> : null}
      </div>
    )
  }
  return (
    <div className={cx('cc-meet', className)}>
      <span className="cc-meet__time mono-sm">{time}</span>
      <span className="cc-meet__body">
        <span className="cc-meet__title body-strong">{title}</span>
        {meta ? <span className="cc-meet__meta caption">{meta}</span> : null}
      </span>
      {join}
    </div>
  )
}
