/** The words and props the Due dates page builds from the store (product/screens/due-dates.md). */
import { dueGroup, relative, type DueGroup } from '../../shared/dates.ts'
import type { Project, Task } from '../../shared/model.ts'
import type { Scope } from '../../shared/counts.ts'
import type { DueRowProps } from '../ds/molecules/DueRow'

/** The five dated groups in page order, with the line an empty one shows (Q-009). */
export const DUE_GROUPS: ReadonlyArray<{ key: DueGroup; label: string; empty: string }> = [
  { key: 'overdue', label: 'Overdue', empty: 'Nothing overdue.' },
  { key: 'today', label: 'Today', empty: 'Nothing due today.' },
  { key: 'tomorrow', label: 'Tomorrow', empty: 'Nothing due tomorrow.' },
  { key: 'next7', label: 'Next 7 days', empty: 'Nothing else due in the next 7 days.' },
  { key: 'later', label: 'Later', empty: 'Nothing later.' },
]

export const FILTER_ALL = 'all'
export const FILTER_GENERAL = 'general'

/** Over this many options the filter is a Combobox, not a Select. */
export const COMBOBOX_OVER = 12

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** The filter's options (Q-011): All tasks, General tasks, then each active project in the order given (name order). */
export const filterOptions = (activeProjects: readonly Project[]) => [
  { value: FILTER_ALL, label: 'All tasks' },
  { value: FILTER_GENERAL, label: 'General tasks' },
  ...activeProjects.map((p) => ({ value: p.id, label: p.name, color: p.color })),
]

/** The scope a filter value stands for; a project that is no longer active (archived or deleted) falls back to All tasks. */
export function filterScope(value: string, activeProjects: readonly Project[]): { scope: Scope; value: string } {
  if (value === FILTER_GENERAL) return { scope: 'general', value }
  if (activeProjects.some((p) => p.id === value)) return { scope: { projectId: value }, value }
  return { scope: 'all', value: FILTER_ALL }
}

/** The filter-with-no-results line. */
export const noResultsText = (filterLabel: string) => `No open tasks with a due date in ${filterLabel}.`

/** A DueRow's props for one task: the date block ("23", "Oct · Fri"), where it belongs, how far away it is (CR-010). */
export function dueRowProps(task: Task, project: Project | undefined, today: Date): DueRowProps {
  const base: DueRowProps = {
    title: task.title,
    status: task.status,
    ...(project && { project: { name: project.name, color: project.color } }),
  }
  if (task.due === undefined) return base
  const [y, m, d] = task.due.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return {
    ...base,
    day: String(d),
    month: `${MONTHS[m - 1]} · ${WEEKDAYS[date.getDay()]}`,
    fullDate: `${WEEKDAYS[date.getDay()]}, ${MONTHS[m - 1]} ${d}`,
    relative: relative(task.due, today),
    late: dueGroup(task.due, today) === 'overdue',
  }
}
