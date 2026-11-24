import type { Status, Task } from './model.ts'

/** Every status in lane order (same keys as the design system's StatusBadge). */
export const STATUSES: readonly Status[] = ['pending', 'progress', 'waiting', 'review', 'done']

export const STATUS_LABEL: Readonly<Record<Status, string>> = {
  pending: 'Pending',
  progress: 'In progress',
  waiting: 'Waiting for you',
  review: 'In review',
  done: 'Done',
}

/** What a desktop permission prompt asks (R-CL-22). Home tags a task that waits on it Permission. */
export const APPROVE_STEP = 'Approve the step in Claude'

/** Project boards show all five lanes. */
export const PROJECT_LANES: readonly Status[] = STATUSES

/** General tasks (no project) are moved by hand through three lanes. */
export const GENERAL_LANES: readonly Status[] = ['pending', 'progress', 'done']

export const lanesFor = (task: Pick<Task, 'projectId'>): readonly Status[] => (task.projectId ? PROJECT_LANES : GENERAL_LANES)

export const isStatus = (value: unknown): value is Status => typeof value === 'string' && (STATUSES as readonly string[]).includes(value)
