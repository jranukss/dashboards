import { cx, type ProjectColor, type Status } from '../model'
import { ColorDot } from '../atoms/ColorDot'
import { Icon } from '../atoms/Icon'
import { StatusBadge } from '../atoms/StatusBadge'

export interface DueRowProps {
  /** The day number; none means the task has no due date and the block says "No date". */
  day?: string
  /** "Oct · Sat" (CR-010). */
  month?: string
  title: string
  /** None means a General task. */
  project?: { name: string; color?: ProjectColor | (string & {}) }
  status: Status
  /** "today", "tomorrow", "in 7 d", "1 d late". */
  relative?: string
  /** Red, with an alert icon; the name says "late". */
  late?: boolean
  /** The date in words, read after the visible content: "Sat, Oct 24" is read ", due Sat, Oct 24". */
  fullDate?: string
  /** Overrides the name built from the visible content; leave out so the name matches what is seen (WCAG 2.5.3). */
  label?: string
  onClick?: () => void
  className?: string
}

/**
 * A task with a due date: the whole row is one button. Its name is the visible content in visible order
 * (Label in Name, TR-005), then hidden text for what the layout implies: ", due ‹fullDate›".
 */
export function DueRow({ day, month, title, project, status, relative, late, fullDate, label, onClick, className }: DueRowProps) {
  return (
    <button type="button" className={cx('cc-due', 'cc-focus', className)} onClick={onClick} aria-label={label}>
      <span className={cx('cc-due__date', !day && 'cc-due__date--none')}>
        {day ? (
          <>
            <span className="cc-due__day">{day}</span>{' '}
            <span className="cc-due__mon mono-xs">{month}</span>
          </>
        ) : (
          <span className="cc-due__mon mono-xs">No date</span>
        )}
      </span>{' '}
      <span className="cc-due__body">
        <span className="cc-due__title body-strong">{title}</span>{' '}
        <span className="cc-due__meta caption">
          {project ? (
            <span className="cc-due__project">
              <ColorDot color={project.color} size={8} />
              {project.name}
            </span>
          ) : (
            <span>General task</span>
          )}{' '}
          <StatusBadge status={status} />
        </span>
      </span>
      {relative ? (
        <>
          {' '}
          <span className={cx('cc-due__rel', 'caption', late && 'cc-due__rel--late')}>
            {late ? <Icon name="alert" size={12} /> : null}
            {relative}
          </span>
        </>
      ) : null}
      {fullDate ? <span className="cc-sr">, due {fullDate}</span> : null}
    </button>
  )
}
