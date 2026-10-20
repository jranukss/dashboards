import { describe, expect, test } from 'vitest'
import {
  DONE_WINDOW_MS,
  dueBadge,
  dueGroups,
  laneTasks,
  olderDoneCount,
  openCount,
  projectsAlphabetical,
  statusCounts,
  waitingCount,
} from './counts.ts'
import type { Priority, Project, Status, Store, Task } from './model.ts'
import { STATUSES } from './status.ts'

const DAY = 24 * 60 * 60_000
const NOW = new Date(2026, 9, 20, 9, 0).getTime()
const TODAY = new Date(NOW)

let seq = 0
const task = (over: Partial<Task> = {}): Task => {
  seq++
  const t: Task = {
    id: `t${seq}`,
    title: `Task ${seq}`,
    details: '',
    status: 'pending',
    priority: 'none',
    order: seq * 1024,
    createdAt: NOW - DAY,
    updatedAt: NOW - DAY,
    history: [],
    rev: 1,
    ...over,
  }
  if (t.status === 'done' && !('doneAt' in over)) t.doneAt = NOW - DAY
  return t
}

const project = (id: string, over: Partial<Project> = {}): Project => ({
  id,
  name: id,
  color: 'cobalt',
  folder: `C:\\fixtures\\${id}`,
  createdAt: NOW - 30 * DAY,
  rev: 1,
  ...over,
})

const store = (projects: Project[], tasks: Task[]): Store => ({
  schemaVersion: 4,
  projects,
  tasks,
  notebooks: [],
  deletedFolders: [],
  pendingDeletes: [],
  settings: { openIn: 'desktop', terminal: 'wt', assistantModel: 'sonnet', theme: 'system' },
  meta: {},
})

const many = (n: number, over: Partial<Task>) => Array.from({ length: n }, () => task(over))

describe('openCount', () => {
  test('Playground with 5 open and 3 Done counts 5; Done never counts as open (AC 1)', () => {
    const s = store(
      [project('playground')],
      [
        ...many(2, { projectId: 'playground', status: 'pending' }),
        task({ projectId: 'playground', status: 'progress' }),
        task({ projectId: 'playground', status: 'waiting' }),
        task({ projectId: 'playground', status: 'review' }),
        ...many(3, { projectId: 'playground', status: 'done' }),
        task({ status: 'pending' }),
      ],
    )
    expect(openCount(s, 'playground')).toBe(5)
    const c = statusCounts(s, { projectId: 'playground' }, NOW)
    expect(STATUSES.filter((st) => st !== 'done').reduce((n, st) => n + c[st], 0)).toBe(5)
  })

  test('old Done tasks are not open either', () => {
    const s = store([project('p')], [task({ projectId: 'p', status: 'done', doneAt: NOW - 30 * DAY })])
    expect(openCount(s, 'p')).toBe(0)
  })
})

describe('Done window (Q-005)', () => {
  const p = [project('p')]

  test('a task done 8 days ago is not in the Done lane, tile or status bar unless showOlder (AC 2)', () => {
    const old = task({ projectId: 'p', status: 'done', doneAt: NOW - 8 * DAY })
    const recent = task({ projectId: 'p', status: 'done', doneAt: NOW - 2 * DAY })
    const s = store(p, [old, recent])
    expect(laneTasks(s, { projectId: 'p' }, 'done', { now: NOW })).toEqual([recent])
    expect(laneTasks(s, { projectId: 'p' }, 'done', { now: NOW, showOlder: true }).map((t) => t.id).sort()).toEqual(
      [old.id, recent.id].sort(),
    )
    expect(statusCounts(s, { projectId: 'p' }, NOW).done).toBe(1)
    expect(statusCounts(s, 'all', NOW).done).toBe(1)
    expect(olderDoneCount(s, { projectId: 'p' }, NOW)).toBe(1)
  })

  test('exactly 7 days is still in; one millisecond more is out', () => {
    const edge = task({ projectId: 'p', status: 'done', doneAt: NOW - DONE_WINDOW_MS })
    const past = task({ projectId: 'p', status: 'done', doneAt: NOW - DONE_WINDOW_MS - 1 })
    const s = store(p, [edge, past])
    expect(laneTasks(s, { projectId: 'p' }, 'done', { now: NOW })).toEqual([edge])
    expect(statusCounts(s, { projectId: 'p' }, NOW).done).toBe(1)
  })

  test('the window is rolling 7 × 24 h, not calendar days: done just after midnight 7 days ago leaves the window during the day', () => {
    const midnight7 = new Date(2026, 9, 13, 0, 30).getTime()
    const t = task({ projectId: 'p', status: 'done', doneAt: midnight7 })
    const s = store(p, [t])
    expect(statusCounts(s, 'all', new Date(2026, 9, 20, 0, 0).getTime()).done).toBe(1)
    expect(statusCounts(s, 'all', new Date(2026, 9, 20, 1, 0).getTime()).done).toBe(0)
  })

  test('a Done task without doneAt counts as old', () => {
    const s = store(p, [task({ projectId: 'p', status: 'done', doneAt: undefined })])
    expect(statusCounts(s, 'all', NOW).done).toBe(0)
    expect(olderDoneCount(s, 'all', NOW)).toBe(1)
  })
})

describe('laneTasks', () => {
  test('sorts by order and keeps only the scope and status', () => {
    const a = task({ projectId: 'p', order: 3 })
    const b = task({ projectId: 'p', order: -1 })
    const c = task({ projectId: 'p', order: 1 })
    const s = store([project('p'), project('q')], [a, b, c, task({ projectId: 'q' }), task({ projectId: 'p', status: 'review' }), task()])
    expect(laneTasks(s, { projectId: 'p' }, 'pending', { now: NOW })).toEqual([b, c, a])
  })

  test('general scope holds only tasks without a project', () => {
    const g = task()
    const s = store([project('p')], [g, task({ projectId: 'p' })])
    expect(laneTasks(s, 'general', 'pending', { now: NOW })).toEqual([g])
  })
})

describe('archived projects (Q-039)', () => {
  const archived = project('old', { closedAt: NOW - DAY })

  test('waitingCount excludes a waiting task in an archived project (AC 3)', () => {
    const s = store([project('p'), archived], [task({ projectId: 'p', status: 'waiting' }), task({ projectId: 'old', status: 'waiting' })])
    expect(waitingCount(s)).toBe(1)
  })

  test('cross-project counts leave the archived project out: all, dueBadge, dueGroups', () => {
    const s = store(
      [project('p'), archived],
      [task({ projectId: 'old', status: 'progress', due: '2026-10-19' }), task({ projectId: 'p', status: 'progress' })],
    )
    expect(statusCounts(s, 'all', NOW).progress).toBe(1)
    expect(dueBadge(s, TODAY)).toEqual({ count: 0, overdue: false })
    expect(dueGroups(s, 'all', TODAY).overdue).toEqual([])
    expect(dueGroups(s, { projectId: 'old' }, TODAY).overdue).toEqual([])
  })

  test("the archived project's own scope still returns its tasks for its read-only board", () => {
    const t = task({ projectId: 'old', status: 'waiting' })
    const s = store([archived], [t])
    expect(laneTasks(s, { projectId: 'old' }, 'waiting', { now: NOW })).toEqual([t])
    expect(statusCounts(s, { projectId: 'old' }, NOW).waiting).toBe(1)
  })

  test('tasks of a project that no longer exists count nowhere across projects', () => {
    const s = store([], [task({ projectId: 'gone', status: 'waiting', due: '2026-10-20' })])
    expect(waitingCount(s)).toBe(0)
    expect(dueBadge(s, TODAY).count).toBe(0)
  })
})

describe('dueBadge (Q-010)', () => {
  test('tasks due yesterday and today give {count: 2, overdue: true} (AC 4)', () => {
    const s = store([project('p')], [task({ projectId: 'p', due: '2026-10-19' }), task({ due: '2026-10-20' }), task({ due: '2026-10-21' })])
    expect(dueBadge(s, TODAY)).toEqual({ count: 2, overdue: true })
  })

  test('with nothing due, the count is 0 (AC 4)', () => {
    expect(dueBadge(store([], [task()]), TODAY)).toEqual({ count: 0, overdue: false })
  })

  test('due today only is not overdue, even at 23:59; Done tasks never count', () => {
    const s = store([], [task({ due: '2026-10-20' }), task({ due: '2026-10-01', status: 'done' })])
    expect(dueBadge(s, new Date(2026, 9, 20, 23, 59))).toEqual({ count: 1, overdue: false })
  })

  test('at local midnight yesterday’s due date becomes overdue and tomorrow’s becomes today', () => {
    const s = store([], [task({ due: '2026-10-20' }), task({ due: '2026-10-21' })])
    expect(dueBadge(s, new Date(2026, 9, 20, 23, 59, 59, 999))).toEqual({ count: 1, overdue: false })
    expect(dueBadge(s, new Date(2026, 9, 21, 0, 0))).toEqual({ count: 2, overdue: true })
  })
})

describe('dueGroups', () => {
  const t = (title: string, due: string | undefined, priority: Priority, status: Status = 'pending', projectId?: string) =>
    task({ title, due, priority, status, projectId })

  test('two tasks due the same day: High comes before None (AC 5)', () => {
    const none = t('Alpha', '2026-10-22', 'none')
    const high = t('Zulu', '2026-10-22', 'high')
    expect(dueGroups(store([], [none, high]), 'all', TODAY).next7).toEqual([high, none])
  })

  test('sorts by date, then High, Medium, Low, None, then title ignoring case', () => {
    const later = t('a', '2026-10-25', 'high')
    const low = t('b', '2026-10-23', 'low')
    const med = t('c', '2026-10-23', 'medium')
    const noneB = t('Bravo', '2026-10-23', 'none')
    const noneA = t('alpha', '2026-10-23', 'none')
    expect(dueGroups(store([], [later, noneB, low, noneA, med]), 'all', TODAY).next7).toEqual([med, low, noneA, noneB, later])
  })

  test('places each open task in its group; Done is left out; no date goes to none, sorted by priority then title', () => {
    const p = [project('p')]
    const tasks = [
      t('over', '2026-10-19', 'none', 'waiting', 'p'),
      t('today', '2026-10-20', 'none', 'review'),
      t('tomorrow', '2026-10-21', 'none'),
      t('week', '2026-10-27', 'none'),
      t('later', '2026-10-28', 'none'),
      t('zed', undefined, 'high'),
      t('abe', undefined, 'none'),
      t('done', '2026-10-19', 'high', 'done'),
    ]
    const g = dueGroups(store(p, tasks), 'all', TODAY)
    const titles = (k: keyof typeof g) => g[k].map((x) => x.title)
    expect(titles('overdue')).toEqual(['over'])
    expect(titles('today')).toEqual(['today'])
    expect(titles('tomorrow')).toEqual(['tomorrow'])
    expect(titles('next7')).toEqual(['week'])
    expect(titles('later')).toEqual(['later'])
    expect(titles('none')).toEqual(['zed', 'abe'])
  })

  test('the filter narrows to general tasks or one project', () => {
    const general = t('g', '2026-10-21', 'none')
    const inP = t('p', '2026-10-21', 'none', 'pending', 'p')
    const s = store([project('p'), project('q')], [general, inP, t('q', '2026-10-21', 'none', 'pending', 'q')])
    expect(dueGroups(s, 'general', TODAY).tomorrow).toEqual([general])
    expect(dueGroups(s, { projectId: 'p' }, TODAY).tomorrow).toEqual([inP])
  })
})

describe('projectsAlphabetical (Q-027)', () => {
  test('active projects by name, ignoring case; archived left out', () => {
    const s = store(
      [project('1', { name: 'zeta' }), project('2', { name: 'Alpha' }), project('3', { name: 'beta' }), project('4', { name: 'Aardvark', closedAt: NOW })],
      [],
    )
    expect(projectsAlphabetical(s).map((p) => p.name)).toEqual(['Alpha', 'beta', 'zeta'])
  })

  test('does not reorder the store', () => {
    const projects = [project('b'), project('a')]
    projectsAlphabetical(store(projects, []))
    expect(projects.map((p) => p.id)).toEqual(['b', 'a'])
  })
})

describe('performance', () => {
  test('all counts for 500 tasks and 50 projects take under 20 ms (AC 6)', () => {
    const projects = Array.from({ length: 50 }, (_, i) => project(`p${i}`, { name: `Project ${i}`, closedAt: i % 10 === 0 ? NOW : undefined }))
    const tasks = Array.from({ length: 500 }, (_, i) =>
      task({
        projectId: i % 5 === 0 ? undefined : `p${i % 50}`,
        status: STATUSES[i % 5],
        priority: (['none', 'low', 'medium', 'high'] as const)[i % 4],
        due: i % 3 === 0 ? `2026-10-${String(10 + (i % 20)).padStart(2, '0')}` : undefined,
        doneAt: i % 5 === 4 ? NOW - (i % 14) * DAY : undefined,
      }),
    )
    const s = store(projects, tasks)
    const all = () => {
      for (const p of projectsAlphabetical(s)) {
        openCount(s, p.id)
        statusCounts(s, { projectId: p.id }, NOW)
      }
      statusCounts(s, 'all', NOW)
      statusCounts(s, 'general', NOW)
      waitingCount(s)
      dueBadge(s, TODAY)
      dueGroups(s, 'all', TODAY)
      for (const st of STATUSES) laneTasks(s, { projectId: 'p1' }, st, { now: NOW })
      olderDoneCount(s, { projectId: 'p1' }, NOW)
    }
    all()
    const start = performance.now()
    all()
    expect(performance.now() - start).toBeLessThan(20)
  })
})
