import { dueGroup, duration, relative } from '../../shared/dates.ts'
import type { LiveEntry } from '../../shared/live.ts'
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

/** What a card shows about Claude right now; `state` is also what decides when its dot pulses (useLiveChange). */
export interface CardLive extends Pick<TaskCardProps, 'live' | 'liveTone' | 'question'> {
  state: 'none' | 'working' | 'waiting'
}

const none: CardLive = { state: 'none' }

/**
 * The live line and question of a card (R-CL-22, product/components/molecules/TaskCard.md). The lane the store puts the task
 * in decides whether the entry applies: a card Juan moved by hand while Claude works shows no dot. Archived
 * projects raise nothing live (`quiet`, Q-039).
 */
export function cardLive(task: Task, entry: LiveEntry | undefined, now: number): CardLive {
  const question = task.status === 'waiting' ? task.session?.question : undefined
  if (!entry || entry.quiet) return question ? { state: 'none', question } : none
  if (entry.replying) return { state: 'working', live: 'Claude is replying…', liveTone: 'progress' }
  if (entry.state === 'working' && task.status === 'progress') {
    return { state: 'working', live: `${entry.activity ?? 'Claude is working'} · ${duration(now - entry.startedAt, now)}`, liveTone: 'progress' }
  }
  if (entry.state === 'waiting' && task.status === 'waiting') {
    const ago = duration(now - (task.session?.askedAt ?? entry.lastActivityAt), now)
    return { state: 'waiting', live: ago === 'now' ? 'Asked just now' : /\d (min|h)$/.test(ago) ? `Asked ${ago} ago` : `Asked ${ago}`, liveTone: 'waiting', ...(question && { question }) }
  }
  return question ? { state: 'none', question } : none
}
