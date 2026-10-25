import { cx, isStatus, STATUS_LABEL, type ProjectColor, type Status } from '../model'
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
  /** The date in words for the accessible name: "Sat Oct 24". */
  fullDate?: string
  /** Replaces the accessible name built from the parts. */
  label?: string
  onClick?: () => void
  className?: string
}

/** A task with a due date: the whole row is one button, named "‹title›, ‹project›, ‹status›, due ‹date›, ‹relative›". */
export function DueRow({ day, month, title, project, status, relative, late, fullDate, label, onClick, className }: DueRowProps) {
  const lateWord = late && relative && !/late/i.test(relative) ? 'late' : null
  const name =
    label ||
    [title, project ? project.name : 'General task', isStatus(status) ? STATUS_LABEL[status] : null, fullDate ? `due ${fullDate}` : day ? null : 'no due date', relative, lateWord]
      .filter(Boolean)
      .join(', ')
  return (
    <button type="button" className={cx('cc-due', 'cc-focus', className)} onClick={onClick} aria-label={name}>
      <span className={cx('cc-due__date', !day && 'cc-due__date--none')} aria-hidden="true">
        {day ? (
          <>
            <span className="cc-due__day">{day}</span>
            <span className="cc-due__mon mono-xs">{month}</span>
          </>
        ) : (
          <span className="cc-due__mon mono-xs">No date</span>
        )}
      </span>
      <span className="cc-due__body" aria-hidden="true">
        <span className="cc-due__title body-strong">{title}</span>
        <span className="cc-due__meta caption">
          {project ? (
            <span className="cc-due__project">
              <ColorDot color={project.color} size={8} />
              {project.name}
            </span>
          ) : (
            <span>General task</span>
          )}
          <StatusBadge status={status} />
        </span>
      </span>
      {relative ? (
        <span className={cx('cc-due__rel', 'caption', late && 'cc-due__rel--late')} aria-hidden="true">
          {late ? <Icon name="alert" size={12} /> : null}
          {relative}
        </span>
      ) : null}
    </button>
  )
}
