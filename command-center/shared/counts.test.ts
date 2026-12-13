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
  waitingForJuan,
} from './counts.ts'
import type { Priority, Status, Store, Task } from './model.ts'
import { STATUSES } from './status.ts'
import { claudeSession, DAY, NOW, project, store, task, TODAY } from '../tests/store-builders.ts'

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

describe('Claude sessions never change counts or lanes (T15.01 AC 6, negative)', () => {
  test('the same tasks count and lay out the same with sessions in the store', () => {
    const projects = [project('playground')]
    const tasks = [task({ projectId: 'playground', status: 'progress' }), task({ projectId: 'playground', status: 'waiting' }), task({ status: 'pending' })]
    const plain = store(projects, tasks)
    const withSessions: Store = {
      ...plain,
      sessions: [
        { id: 's-1', claudeSessionId: 'c-1', accountId: 'system', owner: { kind: 'project', projectId: 'playground' }, cwd: '/x', title: 'A', view: 'chat', permissionMode: 'default', state: 'working', createdAt: NOW, updatedAt: NOW, rev: 1 },
        { id: 's-2', claudeSessionId: 'c-2', accountId: 'system', owner: { kind: 'general' }, cwd: '/x', title: 'B', view: 'chat', permissionMode: 'default', state: 'waiting', createdAt: NOW, updatedAt: NOW, rev: 1 },
        { id: 's-3', claudeSessionId: 'c-3', accountId: 'system', owner: { kind: 'task', taskId: tasks[0].id }, cwd: '/x', title: 'C', view: 'chat', permissionMode: 'default', state: 'waiting', createdAt: NOW, updatedAt: NOW, rev: 1 },
      ],
    }
    for (const scope of ['all', 'general', { projectId: 'playground' }] as const) expect(statusCounts(withSessions, scope)).toEqual(statusCounts(plain, scope))
    expect(openCount(withSessions, 'playground')).toBe(openCount(plain, 'playground'))
    expect(waitingCount(withSessions)).toBe(waitingCount(plain))
    expect(laneTasks(withSessions, { projectId: 'playground' }, 'waiting').map((t) => t.id)).toEqual(laneTasks(plain, { projectId: 'playground' }, 'waiting').map((t) => t.id))
  })

  test('project sessions never change board, sidebar or project-card counts (T16.05 AC 3)', () => {
    const projects = [project('playground'), project('acme')]
    const tasks = [task({ projectId: 'playground', status: 'waiting' }), task({ projectId: 'playground', status: 'pending', due: '2026-10-19' }), task({ projectId: 'acme', status: 'progress' })]
    const plain = store(projects, tasks)
    const asking = (id: string, projectId: string): Store['sessions'][number] => ({
      id,
      claudeSessionId: `c-${id}`,
      accountId: 'system',
      owner: { kind: 'project', projectId },
      cwd: '/x',
      title: id,
      view: 'chat',
      permissionMode: 'default',
      state: 'waiting',
      question: 'Run `npm test`?',
      createdAt: NOW,
      updatedAt: NOW,
      rev: 1,
    })
    const withSessions: Store = { ...plain, sessions: [asking('s-1', 'playground'), asking('s-2', 'playground'), asking('s-3', 'acme')] }
    for (const scope of ['all', 'general', { projectId: 'playground' }, { projectId: 'acme' }] as const) expect(statusCounts(withSessions, scope, NOW)).toEqual(statusCounts(plain, scope, NOW))
    for (const id of ['playground', 'acme']) expect(openCount(withSessions, id)).toBe(openCount(plain, id))
    expect(waitingCount(withSessions)).toBe(1)
    expect(dueBadge(withSessions, TODAY)).toEqual(dueBadge(plain, TODAY))
    expect(projectsAlphabetical(withSessions)).toEqual(projectsAlphabetical(plain))
  })
})

describe('waitingForJuan (T16.14: one count rule for Home, toasts and the tray)', () => {
  const MIN = 60_000
  const appTask = (id: string, over: Partial<Task> = {}) =>
    task({ projectId: 'playground', status: 'waiting', session: { kind: 'app', appSessionId: id, folder: '/x', prompt: 'p', startedAt: 0 }, ...over })
  const asking = (over: Partial<Store['sessions'][number]> = {}) =>
    claudeSession({ owner: { kind: 'project', projectId: 'playground' }, state: 'waiting', question: 'Run `npm test`?', asking: 'permission', ...over })

  test('AC 1 waiting tasks plus waiting sessions without a task, each once; the tile counts tasks only', () => {
    const s: Store = { ...store([project('playground')], [task({ projectId: 'playground', status: 'waiting' })]), sessions: [asking(), claudeSession({ state: 'waiting', asking: 'question' }), claudeSession({ state: 'idle' })] }
    expect(waitingForJuan(s).count).toBe(3)
    expect(waitingForJuan(s).items).toHaveLength(3)
    expect(waitingCount(s)).toBe(1)
  })

  test('AC 2 a task whose session has two requests pending counts once, not as task plus session', () => {
    const session = claudeSession({ owner: { kind: 'task', taskId: 'tt' }, state: 'waiting', question: 'Run `ls`? (+1 more)', asking: 'permission' })
    const s: Store = { ...store([project('playground')], [appTask(session.id, { id: 'tt' })]), sessions: [session] }
    const { count, items } = waitingForJuan(s)
    expect(count).toBe(1)
    expect(items[0]).toMatchObject({ kind: 'task', reason: 'permission' })
  })

  test('the reason: permission or plan is Permission, a question card and a plain question are Question, a helper stop and an error are Stopped', () => {
    const reasons = (sessions: Store['sessions']) => waitingForJuan({ ...store([project('playground')], []), sessions }).items.map((i) => i.reason)
    expect(reasons([asking({ asking: 'permission' })])).toEqual(['permission'])
    expect(reasons([asking({ asking: 'plan' })])).toEqual(['permission'])
    expect(reasons([asking({ asking: 'question' })])).toEqual(['question'])
    expect(reasons([asking({ asking: undefined })])).toEqual(['question'])
    expect(reasons([claudeSession({ state: 'stopped', stopped: { by: 'helper-stop', at: NOW } })])).toEqual(['stopped'])
    expect(reasons([claudeSession({ state: 'stopped', stopped: { by: 'helper-restart', at: NOW } })])).toEqual(['stopped'])
    expect(reasons([claudeSession({ state: 'failed', error: 'limit' })])).toEqual(['stopped'])
  })

  test('a task row is tagged from its own session: stopped by the helper, a desktop prompt, a plain-text question; no session, no tag', () => {
    const base = { kind: 'background' as const, folder: '/x', prompt: 'p', startedAt: 0 }
    const stopped = task({ projectId: 'playground', status: 'waiting', session: { kind: 'app', appSessionId: 'x', folder: '/x', prompt: 'p', startedAt: 0, stopped: { by: 'helper-stop', at: NOW } } })
    const prompt = task({ projectId: 'playground', status: 'waiting', session: { ...base, question: 'Approve the step in Claude' } })
    const plain = task({ projectId: 'playground', status: 'waiting', session: { ...base, question: 'Which one?' } })
    const bare = task({ projectId: 'playground', status: 'waiting' })
    const reasons = waitingForJuan(store([project('playground')], [stopped, prompt, plain, bare])).items.map((i) => (i.kind === 'task' ? i.reason : 'x'))
    expect(reasons).toEqual(['stopped', 'permission', 'question', undefined])
  })

  test('oldest first across tasks and sessions', () => {
    const old = claudeSession({ state: 'waiting', updatedAt: NOW - 30 * MIN })
    const mid = task({ projectId: 'playground', status: 'waiting', updatedAt: NOW - 20 * MIN })
    const recent = claudeSession({ state: 'waiting', updatedAt: NOW - 5 * MIN })
    const s: Store = { ...store([project('playground')], [mid]), sessions: [recent, old] }
    expect(waitingForJuan(s).items.map((i) => (i.kind === 'task' ? i.task.id : i.session.id))).toEqual([old.id, mid.id, recent.id])
  })

  test('AC 5 an archived project\'s waiting task and session are not listed and not counted (negative; Q-039)', () => {
    const s: Store = {
      ...store([project('old', { closedAt: 1 }), project('playground')], [task({ projectId: 'old', status: 'waiting' })]),
      sessions: [asking({ owner: { kind: 'project', projectId: 'old' } }), asking({ owner: { kind: 'project', projectId: 'gone' } })],
    }
    expect(waitingForJuan(s)).toEqual({ count: 0, items: [] })
  })

  test('AC 6 nothing waiting: zero; working, idle and user-stopped sessions raise nothing, nor does a stop by archive (negative)', () => {
    const s: Store = {
      ...store([project('playground')], [task({ projectId: 'playground', status: 'progress' })]),
      sessions: [asking({ state: 'working' }), asking({ state: 'idle' }), asking({ state: 'stopped', stopped: { by: 'archive', at: NOW } }), asking({ state: 'stopped' })],
    }
    expect(waitingForJuan(s).count).toBe(0)
    expect(waitingForJuan(store([], [])).count).toBe(0)
  })
})
