import { dueGroup, relative } from '../../shared/dates.ts'
import type { Status, Task } from '../../shared/model.ts'
import type { TaskCardProps } from '../ds/molecules/TaskCard'

/** The due line of a card (R-TASK-6): "Oct 24", "Today", "Tomorrow"; overdue is the date, in red, with "N d late". */
export function cardDue(due: string, today: Date): Pick<TaskCardProps, 'due' | 'dueState' | 'dueLate'> {
  const group = dueGroup(due, today)
  if (group === 'today') return { due: 'Today', dueState: 'today' }
  if (group === 'tomorrow') return { due: 'Tomorrow' }
  const [y, m, d] = due.split('-').map(Number)
  const date = new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return group === 'overdue' ? { due: date, dueState: 'late', dueLate: relative(due, today) } : { due: date }
}

/**
 * A store task as the Board takes it. It sets no `status`, `onOpen`, `onAction` or `moveMenu`: the Board owns
 * those, and the lane a task sits in is the store's status (architecture §6).
 */
export function cardProps(task: Task, today: Date): TaskCardProps {
  return { id: task.id, title: task.title, priority: task.priority, ...(task.due && cardDue(task.due, today)) }
}

/** The line under the status bar: waiting first when above 0, then in progress and in review, else that nothing waits. */
export function boardSummary(counts: Record<Status, number>): string {
  const parts = []
  if (counts.waiting) parts.push(`${counts.waiting} waiting on you`)
  if (counts.progress) parts.push(`${counts.progress} in progress`)
  if (counts.review) parts.push(`${counts.review} in review`)
  if (!counts.waiting) parts.push('nothing waiting on you')
  return parts.join(' · ')
}
