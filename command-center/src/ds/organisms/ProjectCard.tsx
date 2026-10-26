import { cx, STATUSES, STATUS_LABEL, type ProjectColor, type Status } from '../model'
import { ColorDot } from '../atoms/ColorDot'
import { Skeleton } from '../atoms/Skeleton'
import { StatusBar } from '../molecules/StatusBar'

export interface ProjectCardProps {
  name: string
  color?: ProjectColor | (string & {})
  /** The last two folders. */
  path?: string
  /** The whole path, as the tooltip. */
  fullPath?: string
  counts?: Partial<Record<Status, number>>
  /** True when the project once had tasks, so zero open reads "All done" and not "No tasks yet" (Q-028). */
  hadTasks?: boolean
  /** Replaces the summary built from the counts. */
  summary?: string
  href?: string
  loading?: boolean
  className?: string
}

const OPEN: Status[] = ['pending', 'progress', 'waiting', 'review']
const SUMMARY_ORDER: Status[] = ['progress', 'waiting', 'review', 'pending']

function summarise(counts: Partial<Record<Status, number>>, hadTasks?: boolean) {
  const total = STATUSES.reduce((sum, s) => sum + (counts[s] ?? 0), 0)
  const open = OPEN.reduce((sum, s) => sum + (counts[s] ?? 0), 0)
  if (total === 0 && !hadTasks) return { text: 'No tasks yet', open }
  if (open === 0) return { text: 'All done', open }
  return { text: SUMMARY_ORDER.filter((s) => counts[s]).map((s) => `${counts[s]} ${STATUS_LABEL[s].toLowerCase()}`).join(' · '), open }
}

/**
 * A project at a glance on Home: mark, name, folder, status bar and a one-line summary. The link has no `aria-label`:
 * its name is the visible text in visible order, "‹name› ‹folder› ‹summary›" (WCAG 2.5.3, TR-005). The bar is hidden from
 * the name because the summary says the same in words.
 */
export function ProjectCard({ name, color, path, fullPath, counts = {}, hadTasks, summary, href, loading, className }: ProjectCardProps) {
  if (loading) {
    return (
      <div className={cx('cc-card', 'cc-proj', className)} aria-busy="true">
        <Skeleton width="50%" height={14} />
        <Skeleton height={6} />
        <Skeleton width="35%" height={10} />
      </div>
    )
  }
  const built = summarise(counts, hadTasks)
  const text = summary || built.text
  const Root = href ? 'a' : 'div'
  return (
    <Root href={href} className={cx('cc-card', 'cc-proj', 'cc-focus', className)}>
      <div className="cc-proj__top">
        <ColorDot color={color} size={10} />
        <span className="cc-proj__name heading">{name}</span>
        {' '}
        {path ? <span className="cc-proj__path mono-sm" title={fullPath || path}>{path}</span> : null}
      </div>
      {' '}
      <div aria-hidden="true">
        <StatusBar counts={counts} />
      </div>
      <span className={cx('cc-proj__summary', 'small', built.open === 0 && 'cc-proj__summary--quiet')}>{text}</span>
    </Root>
  )
}
