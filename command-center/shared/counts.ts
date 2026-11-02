/**
 * Every count and list a screen shows, in one place, so the sidebar, Home, boards and Due dates agree
 * (product/README.md consistency rules, R-Q-4). Archived projects count nowhere (Q-039); Done shows only
 * the last 7 days (Q-005); open never includes Done.
 */
import { dueGroup, isoDate, type DueGroup } from './dates.ts'
import type { Priority, Project, Status, Store, Task } from './model.ts'
import { STATUSES } from './status.ts'

/** One project's tasks, general tasks (no project), or everything Home counts (active projects and general tasks). */
export type Scope = { projectId: string } | 'general' | 'all'

/** Done counts and shows tasks done within this rolling window (Q-005). */
export const DONE_WINDOW_MS = 7 * 24 * 60 * 60_000

const PRIORITY_RANK: Readonly<Record<Priority, number>> = { high: 0, medium: 1, low: 2, none: 3 }

const byTitle = (a: Task, b: Task) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })

/** What the selectors read: the projects (to tell active from archived) and the tasks. */
export interface Tasks {
  projects: readonly Project[]
  tasks: readonly Task[]
}

const activeProjectIds = (store: Tasks) => new Set(store.projects.filter((p) => p.closedAt === undefined).map((p) => p.id))

/** Tasks in the scope, leaving out archived (and unknown) projects. A named project is returned even while archived, for its own board. */
function scopeTasks(store: Tasks, scope: Scope): Task[] {
  if (scope === 'general') return store.tasks.filter((t) => t.projectId === undefined)
  if (scope === 'all') {
    const active = activeProjectIds(store)
    return store.tasks.filter((t) => t.projectId === undefined || active.has(t.projectId))
  }
  return store.tasks.filter((t) => t.projectId === scope.projectId)
}

/** True for a Done task still inside the 7-day window. A Done task without `doneAt` is treated as old. */
export const isRecentDone = (task: Task, now = Date.now()) =>
  task.status === 'done' && task.doneAt !== undefined && task.doneAt >= now - DONE_WINDOW_MS

const counts = (task: Task, now: number) => task.status !== 'done' || isRecentDone(task, now)

/** One lane of a board, top to bottom. Done holds only the last 7 days unless `showOlder`. */
export function laneTasks(store: Store, scope: Scope, status: Status, { showOlder = false, now = Date.now() } = {}): Task[] {
  return scopeTasks(store, scope)
    .filter((t) => t.status === status && (showOlder || counts(t, now)))
    .sort((a, b) => a.order - b.order)
}

/** N in the Done lane's "Show older (N)". */
export const olderDoneCount = (store: Store, scope: Scope, now = Date.now()) =>
  scopeTasks(store, scope).filter((t) => t.status === 'done' && !isRecentDone(t, now)).length

/** Open (not Done) tasks of one project: the sidebar and Board tab count. */
export const openCount = (store: Store, projectId: string) =>
  store.tasks.filter((t) => t.projectId === projectId && t.status !== 'done').length

/** Tasks per status for tiles, status bars and project cards; Done counts the last 7 days only. */
export function statusCounts(store: Store, scope: Scope, now = Date.now()): Record<Status, number> {
  const result = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>
  for (const t of scopeTasks(store, scope)) if (counts(t, now)) result[t.status]++
  return result
}

/** Questions for Juan: Waiting for you tasks in active projects (the Home header, panel and tile). */
export const waitingCount = (store: Store) => statusCounts(store, 'all').waiting

const openTasks = (store: Tasks, scope: Scope) => scopeTasks(store, scope).filter((t) => t.status !== 'done')

/** Sidebar Due dates badge (Q-010): open tasks due today or overdue; `overdue` when any is late. */
export function dueBadge(store: Store, today: Date): { count: number; overdue: boolean } {
  const todayIso = isoDate(today)
  let count = 0
  let overdue = false
  for (const t of openTasks(store, 'all')) {
    if (t.due === undefined || t.due > todayIso) continue
    count++
    if (t.due < todayIso) overdue = true
  }
  return { count, overdue }
}

const byDue = (a: Task, b: Task) =>
  (a.due ?? '').localeCompare(b.due ?? '') || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || byTitle(a, b)

/** Due dates page: open tasks by group, each sorted by date, priority (High to None), then title. `none` holds tasks without a date. */
export function dueGroups(store: Tasks, filter: Scope, today: Date): Record<DueGroup | 'none', Task[]> {
  const groups: Record<DueGroup | 'none', Task[]> = { overdue: [], today: [], tomorrow: [], next7: [], later: [], none: [] }
  const tasks = filter === 'all' || filter === 'general' ? openTasks(store, filter) : openTasks(store, 'all').filter((t) => t.projectId === filter.projectId)
  for (const t of tasks) groups[t.due === undefined ? 'none' : dueGroup(t.due, today)].push(t)
  for (const list of Object.values(groups)) list.sort(byDue)
  return groups
}

/** Active projects in name order, ignoring case (Q-027): the sidebar and Home cards. */
export const projectsAlphabetical = (store: Store): Project[] =>
  store.projects
    .filter((p) => p.closedAt === undefined)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
