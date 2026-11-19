import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { TITLE_REQUIRED } from '../../../shared/commands.ts'
import type { CommandConflict, CommandResult } from '../../../shared/commands.ts'
import type { ClaudeSession, Project, Store as StoreData, Task } from '../../../shared/model.ts'
import type { StoreBackend } from '../backend.ts'
import { emptyStore, openStore } from '../store.ts'
import type { Store } from '../store.ts'
import { runCommand } from './index.ts'

const NOW = 1_760_000_000_000

const opened: Store[] = []
afterEach(async () => {
  await Promise.all(opened.splice(0).map((s) => s.close()))
})

/** A store held in memory only: nothing is read from or written to disk (R-Q-3). */
const memory = (data: StoreData): StoreBackend => ({ load: async () => structuredClone(data), save: async () => undefined, watch: () => () => undefined })

const project = (id: string): Project => ({ id, name: id, color: 'cobalt', folder: `C:\\work\\${id}`, createdAt: 1, rev: 1 })

const task = (id: string, fields: Partial<Task> = {}): Task => ({
  id,
  projectId: 'p-play',
  title: id,
  details: '',
  status: 'pending',
  priority: 'none',
  order: 1024,
  createdAt: 1,
  updatedAt: 1,
  history: [],
  rev: 1,
  ...fields,
})

const session = { kind: 'desktop' as const, folder: 'C:\\work\\p-play', prompt: 'Do it', startedAt: 1 }

async function setup(tasks: Task[] = [], projects: Project[] = [project('p-play'), project('p-other')]) {
  const store = await openStore(memory({ ...emptyStore(), projects, tasks }))
  opened.push(store)
  const run = (type: string, payload: unknown, expectations?: unknown) => runCommand(store, { type, payload, expect: expectations }, NOW)
  const get = (id: string) => store.get().tasks.find((t) => t.id === id)
  /** One column's ids top to bottom; `null` is the general tasks. */
  const lane = (status: Task['status'], projectId: string | null = 'p-play') =>
    store.get().tasks.filter((t) => t.status === status && (t.projectId ?? null) === projectId).sort((a, b) => a.order - b.order).map((t) => t.id)
  return { store, run, get, lane }
}

const ok = (outcome: { status: number; body: unknown }) => {
  expect(outcome.status, JSON.stringify(outcome.body)).toBe(200)
  return outcome.body as CommandResult
}

const conflict = (outcome: { status: number; body: unknown }) => {
  expect(outcome.status).toBe(409)
  return (outcome.body as CommandConflict).current
}

const refused = (outcome: { status: number; body: unknown }) => {
  expect(outcome.status).toBe(400)
  return (outcome.body as { error: string }).error
}

describe('task.create', () => {
  it('adds the task at the bottom of its Pending column with a "Created" entry', async () => {
    const { run, get, lane } = await setup([task('t-a', { order: 1024 }), task('t-b', { order: 5000 }), task('t-general', { projectId: undefined, order: 9000 })])
    const { changed } = ok(run('task.create', { title: '  Write it  ', projectId: 'p-play', due: '2026-10-23', priority: 'high' }))
    expect(changed).toHaveLength(1)
    const created = changed[0]
    expect(created).toMatchObject({ projectId: 'p-play', title: 'Write it', details: '', status: 'pending', priority: 'high', due: '2026-10-23', createdAt: NOW, updatedAt: NOW, rev: 1 })
    expect(created.history).toEqual([{ at: NOW, status: 'pending', text: 'Created' }])
    expect(lane('pending')).toEqual(['t-a', 't-b', created.id])
    expect(get(created.id)!.order).toBeGreaterThan(5000)
  })

  it('makes a general task when there is no project, and uses the client id', async () => {
    const { run, lane } = await setup()
    const id = '0b6f3c2e-8a51-4c1e-9f0d-2a7b5e9c1d34'
    const { changed } = ok(run('task.create', { id, title: 'QA one' }))
    expect(changed[0].id).toBe(id)
    expect(changed[0]).not.toHaveProperty('projectId')
    expect(lane('pending', null)).toEqual([id])
  })

  it('refuses an id that is not a UUID or is already used, also by a pending delete (negative)', async () => {
    const used = '0b6f3c2e-8a51-4c1e-9f0d-2a7b5e9c1d34'
    const { run } = await setup([task(used)])
    expect(refused(run('task.create', { id: 'mine', title: 'x' }))).toBe('A new task id must be a UUID.')
    expect(refused(run('task.create', { id: used, title: 'x' }))).toBe('That task id is already in use.')
    ok(run('task.delete', { id: used }, { rev: 1 }))
    expect(refused(run('task.create', { id: used, title: 'x' }))).toBe('That task id is already in use.')
  })

  it('refuses an unknown project, a bad due date and a bad priority (negative)', async () => {
    const { run, store } = await setup()
    expect(refused(run('task.create', { title: 'x', projectId: 'p-gone' }))).toBe('That project no longer exists.')
    expect(refused(run('task.create', { title: 'x', due: '2026-02-30' }))).toMatch(/date/)
    expect(refused(run('task.create', { title: 'x', priority: 'urgent' }))).toMatch(/priority/)
    expect(store.get().tasks).toEqual([])
  })
})

describe('task ids inside a pending project delete (T02.11 AC 1, 2)', () => {
  it('task.create refuses an id held inside a pending project delete', async () => {
    const id = '0b6f3c2e-8a51-4c1e-9f0d-2a7b5e9c1d34'
    const { run, store } = await setup([task(id)])
    const { pendingDeleteId } = ok(run('project.delete', { id: 'p-play' }, { rev: 1 }))
    expect(refused(run('task.create', { id, title: 'Clash' }))).toBe('That task id is already in use.')
    ok(run('project.undoDelete', { id: pendingDeleteId }))
    expect(store.get().tasks.filter((t) => t.id === id)).toHaveLength(1)
  })
})

describe('titles (AC 6)', () => {
  it('refuses a title of only spaces or 201 characters, on create and patch (negative)', async () => {
    const { run, get, store } = await setup([task('t-a', { title: 'Old' })])
    for (const title of ['', '   ', 'x'.repeat(201), 42]) {
      expect(refused(run('task.create', { title }))).toBe(TITLE_REQUIRED)
      expect(refused(run('task.patch', { id: 't-a', set: { title } }, { title: 'Old' }))).toBe(TITLE_REQUIRED)
    }
    expect(store.get().tasks).toHaveLength(1)
    expect(get('t-a')!.title).toBe('Old')
  })

  it('accepts 200 characters', async () => {
    const { run } = await setup()
    expect(ok(run('task.create', { title: 'x'.repeat(200) })).changed[0].title).toHaveLength(200)
  })
})

describe('task.patch', () => {
  it('applies when the expected details match, and answers 409 with the current task when not (AC 1)', async () => {
    const { run, get } = await setup([task('t-a', { details: 'a' })])
    expect(conflict(run('task.patch', { id: 't-a', set: { details: 'b' } }, { details: 'x' }))).toEqual([task('t-a', { details: 'a' })])
    expect(get('t-a')!.details).toBe('a')

    const { changed } = ok(run('task.patch', { id: 't-a', set: { details: 'b' } }, { details: 'a' }))
    expect(changed).toEqual([get('t-a')])
    expect(get('t-a')).toMatchObject({ details: 'b', updatedAt: NOW, rev: 2 })
  })

  it('still applies after the follower changed the status (AC 2)', async () => {
    const { store, run, get } = await setup([task('t-a', { details: 'a', session })])
    store.apply((d) => {
      d.tasks[0].status = 'progress'
      d.tasks[0].history.push({ at: NOW, status: 'progress', text: 'Moved to In progress by Claude' })
    })
    ok(run('task.patch', { id: 't-a', set: { details: 'b' } }, { details: 'a' }))
    expect(get('t-a')).toMatchObject({ status: 'progress', details: 'b' })
  })

  it('sets and clears due and priority', async () => {
    const { run, get } = await setup([task('t-a')])
    ok(run('task.patch', { id: 't-a', set: { due: '2026-10-23', priority: 'low' } }, { due: null, priority: 'none' }))
    expect(get('t-a')).toMatchObject({ due: '2026-10-23', priority: 'low' })
    ok(run('task.patch', { id: 't-a', set: { due: null } }, { due: '2026-10-23' }))
    expect(get('t-a')).not.toHaveProperty('due')
  })

  it('refuses a change without an expectation for each field, or to a field it does not know (negative)', async () => {
    const { run } = await setup([task('t-a')])
    expect(refused(run('task.patch', { id: 't-a', set: { details: 'b', title: 'New' } }, { details: '' }))).toMatch(/expect/)
    expect(refused(run('task.patch', { id: 't-a', set: { status: 'done' } }, { status: 'pending' }))).toMatch(/can't be changed/)
    expect(refused(run('task.patch', { id: 't-a', set: {} }, {}))).toMatch(/nothing/)
  })

  it('answers 409 with no records for a task that is gone (negative)', async () => {
    const { run } = await setup()
    expect(conflict(run('task.patch', { id: 't-gone', set: { details: 'b' } }, { details: '' }))).toEqual([])
  })

  describe('project (Q-037)', () => {
    it('moves a general task into a project, keeping its status and conversation, at the top of the column', async () => {
      const chat = { sessionId: 's-1', startedAt: 1, messages: [] }
      const { run, get, lane } = await setup([task('t-a', { projectId: undefined, status: 'progress', order: 9000, chat }), task('t-b', { status: 'progress', order: 1024 })])
      ok(run('task.patch', { id: 't-a', set: { projectId: 'p-play' } }, { projectId: null }))
      expect(get('t-a')).toMatchObject({ projectId: 'p-play', status: 'progress', chat })
      expect(lane('progress')).toEqual(['t-a', 't-b'])
    })

    it('moves a project task to General: Waiting and In review become In progress, the others stay', async () => {
      const { run, get, lane } = await setup([
        task('t-wait', { status: 'waiting' }),
        task('t-review', { status: 'review' }),
        task('t-done', { status: 'done', doneAt: 5 }),
        task('t-busy', { projectId: undefined, status: 'progress', order: 1024 }),
      ])
      ok(run('task.patch', { id: 't-wait', set: { projectId: null } }, { projectId: 'p-play' }))
      ok(run('task.patch', { id: 't-review', set: { projectId: null } }, { projectId: 'p-play' }))
      ok(run('task.patch', { id: 't-done', set: { projectId: null } }, { projectId: 'p-play' }))
      expect(get('t-wait')).not.toHaveProperty('projectId')
      expect(get('t-wait')!.history).toEqual([{ at: NOW, status: 'progress', text: 'Moved to In progress' }])
      expect(lane('progress', null)).toEqual(['t-review', 't-wait', 't-busy'])
      expect(get('t-done')).toMatchObject({ status: 'done', doneAt: 5, history: [] })
    })

    it('refuses a project change while the task has a Claude session (negative)', async () => {
      const { run, get } = await setup([task('t-a', { session })])
      expect(refused(run('task.patch', { id: 't-a', set: { projectId: 'p-other' } }, { projectId: 'p-play' }))).toBe('Linked to a Claude session in C:\\work\\p-play')
      expect(refused(run('task.patch', { id: 't-a', set: { projectId: null } }, { projectId: 'p-play' }))).toMatch(/^Linked/)
      expect(get('t-a')!.projectId).toBe('p-play')
    })

    it('lets a general task with a conversation move into a project, keeping its session (Q-037)', async () => {
      const chat = { sessionId: 's-1', startedAt: 1, messages: [{ from: 'you' as const, text: 'hi', at: 1 }] }
      const { run, get } = await setup([task('t-g', { projectId: undefined, status: 'waiting', session, chat })])
      ok(run('task.patch', { id: 't-g', set: { projectId: 'p-play' } }, { projectId: null }))
      expect(get('t-g')).toMatchObject({ projectId: 'p-play', status: 'waiting', session, chat })
    })

    it('refuses a project that does not exist (negative)', async () => {
      const { run } = await setup([task('t-a')])
      expect(refused(run('task.patch', { id: 't-a', set: { projectId: 'p-gone' } }, { projectId: 'p-play' }))).toBe('That project no longer exists.')
    })
  })
})

describe('task.place', () => {
  const three = () => [task('t-1', { order: 1024 }), task('t-2', { order: 2048 }), task('t-3', { order: 3072 })]

  it('places the third before the first, changing only its order (AC 3)', async () => {
    const { run, get, lane } = await setup(three())
    const { changed } = ok(run('task.place', { id: 't-3', status: 'pending', beforeId: 't-1' }, { status: 'pending', order: 3072 }))
    expect(changed.map((t) => t.id)).toEqual(['t-3'])
    expect(lane('pending')).toEqual(['t-3', 't-1', 't-2'])
    expect([get('t-1')!.order, get('t-2')!.order]).toEqual([1024, 2048])
    expect(get('t-3')!.history).toEqual([])
  })

  it('lands between two neighbours, below the last one, and in an empty column', async () => {
    const { run, lane } = await setup(three())
    ok(run('task.place', { id: 't-1', status: 'pending', beforeId: 't-3' }, { status: 'pending', order: 1024 }))
    expect(lane('pending')).toEqual(['t-2', 't-1', 't-3'])
    ok(run('task.place', { id: 't-2', status: 'pending', afterId: 't-3' }, { status: 'pending', order: 2048 }))
    expect(lane('pending')).toEqual(['t-1', 't-3', 't-2'])
    ok(run('task.place', { id: 't-3', status: 'review' }, { status: 'pending', order: 3072 }))
    expect(lane('review')).toEqual(['t-3'])
  })

  it('reads the neighbours itself: a slot above beforeId stays right, whatever afterId says', async () => {
    const { run, lane } = await setup([...three(), task('t-4', { order: 4096 })])
    ok(run('task.place', { id: 't-4', status: 'pending', afterId: 't-1', beforeId: 't-3' }, { status: 'pending', order: 4096 }))
    expect(lane('pending')).toEqual(['t-1', 't-2', 't-4', 't-3'])
  })

  it('counts older Done tasks hidden behind Show older as neighbours (R-TASK-5e)', async () => {
    const { run, lane } = await setup([task('t-old', { status: 'done', doneAt: 1, order: 1024 }), task('t-new', { status: 'done', doneAt: NOW, order: 2048 }), task('t-a')])
    ok(run('task.place', { id: 't-a', status: 'done', afterId: 't-old' }, { status: 'pending', order: 1024 }))
    expect(lane('done')).toEqual(['t-old', 't-a', 't-new'])
  })

  it('renumbers the column when the gap is too small to split', async () => {
    const { run, lane, get } = await setup([task('t-1', { order: 1 }), task('t-2', { order: 1 + 1e-9 }), task('t-3', { status: 'progress' })])
    const { changed } = ok(run('task.place', { id: 't-3', status: 'pending', beforeId: 't-2' }, { status: 'progress', order: 1024 }))
    expect(lane('pending')).toEqual(['t-1', 't-3', 't-2'])
    expect(changed.map((t) => t.id).sort()).toEqual(['t-1', 't-2', 't-3'])
    expect(get('t-2')!.order - get('t-1')!.order).toBeGreaterThan(1)
  })

  it('sets doneAt and "Moved to Done" going into Done, and clears doneAt coming out (AC 4)', async () => {
    const { run, get } = await setup([task('t-a')])
    ok(run('task.place', { id: 't-a', status: 'done' }, { status: 'pending', order: 1024 }))
    expect(get('t-a')).toMatchObject({ status: 'done', doneAt: NOW, updatedAt: NOW })
    expect(get('t-a')!.history).toEqual([{ at: NOW, status: 'done', text: 'Moved to Done' }])

    ok(run('task.place', { id: 't-a', status: 'progress' }, { status: 'done', order: get('t-a')!.order }))
    expect(get('t-a')!.status).toBe('progress')
    expect(get('t-a')).not.toHaveProperty('doneAt')
    expect(get('t-a')!.history.at(-1)).toEqual({ at: NOW, status: 'progress', text: 'Moved to In progress' })
  })

  it('marks a linked task as moved by hand (Q-004)', async () => {
    const { run, get } = await setup([task('t-a', { session }), task('t-b')])
    ok(run('task.place', { id: 't-a', status: 'review' }, { status: 'pending', order: 1024 }))
    expect(get('t-a')!.session!.manualMoveAt).toBe(NOW)
    ok(run('task.place', { id: 't-b', status: 'review' }, { status: 'pending', order: 1024 }))
    expect(get('t-b')).not.toHaveProperty('session')
  })

  it('refuses a task placed next to itself (negative)', async () => {
    const { run } = await setup(three())
    expect(refused(run('task.place', { id: 't-1', status: 'pending', beforeId: 't-1' }, { status: 'pending', order: 1024 }))).toBe("A task can't be placed next to itself.")
    expect(refused(run('task.place', { id: 't-1', status: 'pending', afterId: 't-1' }, { status: 'pending', order: 1024 }))).toBe("A task can't be placed next to itself.")
  })

  it('answers 409 when the task moved or a neighbour left the column (negative)', async () => {
    const { run, get } = await setup([...three(), task('t-x', { status: 'progress' }), task('t-y', { projectId: 'p-other' })])
    expect(conflict(run('task.place', { id: 't-3', status: 'pending', beforeId: 't-1' }, { status: 'pending', order: 1 }))).toEqual([get('t-3')])
    expect(conflict(run('task.place', { id: 't-3', status: 'pending', beforeId: 't-1' }, { status: 'review', order: 3072 }))).toEqual([get('t-3')])
    expect(conflict(run('task.place', { id: 't-3', status: 'pending', beforeId: 't-x' }, { status: 'pending', order: 3072 }))).toEqual([get('t-x')])
    expect(conflict(run('task.place', { id: 't-3', status: 'pending', afterId: 't-y' }, { status: 'pending', order: 3072 }))).toEqual([get('t-y')])
    expect(conflict(run('task.place', { id: 't-3', status: 'pending', beforeId: 't-gone' }, { status: 'pending', order: 3072 }))).toEqual([])
    expect(get('t-3')!.order).toBe(3072)
  })

  it('refuses a lane a general task does not have, and a move without its expectation (negative)', async () => {
    const { run } = await setup([task('t-g', { projectId: undefined })])
    expect(refused(run('task.place', { id: 't-g', status: 'review' }, { status: 'pending', order: 1024 }))).toMatch(/General tasks/)
    expect(refused(run('task.place', { id: 't-g', status: 'nope' }, { status: 'pending', order: 1024 }))).toMatch(/status/)
    expect(refused(run('task.place', { id: 't-g', status: 'done' }))).toMatch(/expect/)
  })
})

describe('task.move', () => {
  it('puts the task on top of its new column, with History, doneAt and the manual-move mark', async () => {
    const { run, get, lane } = await setup([task('t-a', { session }), task('t-d', { status: 'done', doneAt: 5, order: -50 })])
    ok(run('task.move', { id: 't-a', status: 'done' }, { status: 'pending' }))
    expect(lane('done')).toEqual(['t-a', 't-d'])
    expect(get('t-a')).toMatchObject({ doneAt: NOW, history: [{ at: NOW, status: 'done', text: 'Moved to Done' }] })
    expect(get('t-a')!.session!.manualMoveAt).toBe(NOW)
  })

  it('changes nothing for the status it already has', async () => {
    const { run, get } = await setup([task('t-a')])
    expect(ok(run('task.move', { id: 't-a', status: 'pending' }, { status: 'pending' })).changed).toEqual([])
    expect(get('t-a')!.rev).toBe(1)
  })

  it('answers 409 when the status changed meanwhile (negative)', async () => {
    const { run, get } = await setup([task('t-a', { status: 'waiting' })])
    expect(conflict(run('task.move', { id: 't-a', status: 'done' }, { status: 'pending' }))).toEqual([get('t-a')])
  })
})

describe('a launch that found no session yet (T07.04, Q-043)', () => {
  const pending = { ...session, launch: { at: 5 } }

  it('is cancelled by a drop or a Move to out of In progress, and the card is a plain task again', async () => {
    const { run, get } = await setup([task('t-a', { status: 'progress', session: pending }), task('t-b', { status: 'progress', order: 2048, session: pending })])
    ok(run('task.place', { id: 't-a', status: 'pending' }, { status: 'progress', order: 1024 }))
    expect(get('t-a')).not.toHaveProperty('session')
    ok(run('task.move', { id: 't-b', status: 'review' }, { status: 'progress' }))
    expect(get('t-b')).not.toHaveProperty('session')
  })

  it('stays when the card is only reordered within In progress, and when a linked session moves (negative)', async () => {
    const { run, get } = await setup([task('t-a', { status: 'progress', session: pending }), task('t-b', { status: 'progress', order: 2048 }), task('t-c', { status: 'progress', order: 4096, session: { ...session, cliSessionId: 'cli-1' } })])
    ok(run('task.place', { id: 't-a', status: 'progress', afterId: 't-b' }, { status: 'progress', order: 1024 }))
    expect(get('t-a')!.session!.launch).toEqual({ at: 5 })
    ok(run('task.move', { id: 't-c', status: 'review' }, { status: 'progress' }))
    expect(get('t-c')!.session!.cliSessionId).toBe('cli-1')
  })
})

describe('task.delete, task.undoDelete and pendingDelete.finalize (AC 5)', () => {
  it('deletes, undoes to the same column and order, and refuses undo after finalize', async () => {
    const { store, run, get, lane } = await setup([task('t-1', { order: 1024 }), task('t-2', { status: 'review', order: 2048, rev: 4 }), task('t-3', { status: 'review', order: 4096 })])
    const { pendingDeleteId } = ok(run('task.delete', { id: 't-2' }, { rev: 4 }))
    expect(get('t-2')).toBeUndefined()
    expect(store.get().pendingDeletes).toMatchObject([{ id: pendingDeleteId, kind: 'task', recordId: 't-2', at: NOW, record: { id: 't-2' } }])

    const { changed } = ok(run('task.undoDelete', { id: pendingDeleteId }))
    expect(changed).toEqual([get('t-2')])
    expect(get('t-2')).toMatchObject({ status: 'review', order: 2048, rev: 5 })
    expect(lane('review')).toEqual(['t-2', 't-3'])
    expect(store.get().pendingDeletes).toEqual([])

    const again = ok(run('task.delete', { id: 't-2' }, { rev: 5 })).pendingDeleteId
    ok(run('pendingDelete.finalize', { id: again }))
    expect(store.get().pendingDeletes).toEqual([])
    expect(conflict(run('task.undoDelete', { id: again }))).toEqual([])
    expect(get('t-2')).toBeUndefined()
  })

  it('answers 409 for a stale rev and for a pending delete that is gone (negative)', async () => {
    const { run, get } = await setup([task('t-a', { rev: 3 })])
    expect(conflict(run('task.delete', { id: 't-a' }, { rev: 2 }))).toEqual([get('t-a')])
    expect(refused(run('task.delete', { id: 't-a' }))).toMatch(/expect/)
    expect(conflict(run('pendingDelete.finalize', { id: 'pd-gone' }))).toEqual([])
    expect(get('t-a')).toBeDefined()
  })
})

describe('archived projects are read-only (AC 6)', () => {
  const archived = [project('p-play'), { ...project('p-old'), name: 'Dashboards', closedAt: 5 }]

  it('refuses task.create and a move into an archived project with the reason (negative)', async () => {
    const { run, store } = await setup([task('t-a')], archived)
    expect(refused(run('task.create', { title: 'x', projectId: 'p-old' }))).toBe('Dashboards was archived. Pick another project.')
    expect(refused(run('task.patch', { id: 't-a', set: { projectId: 'p-old' } }, { projectId: 'p-play' }))).toBe('Dashboards was archived. Pick another project.')
    expect(store.get().tasks).toHaveLength(1)
    expect(store.rev()).toBe(0)
  })

  it("other commands on an archived project's tasks stay refused (negative)", async () => {
    const { run, get } = await setup([task('t-old', { projectId: 'p-old' })], archived)
    const reason = 'Dashboards is archived. Unarchive it to change its tasks.'
    expect(refused(run('task.patch', { id: 't-old', set: { title: 'x' } }, { title: 't-old' }))).toBe(reason)
    expect(refused(run('task.patch', { id: 't-old', set: { projectId: null } }, { projectId: 'p-old' }))).toBe(reason)
    expect(refused(run('task.move', { id: 't-old', status: 'done' }, { status: 'pending' }))).toBe(reason)
    expect(refused(run('task.place', { id: 't-old', status: 'done' }, { status: 'pending', order: 1024 }))).toBe(reason)
    expect(refused(run('task.delete', { id: 't-old' }, { rev: 1 }))).toBe(reason)
    expect(get('t-old')!.rev).toBe(1)

    expect(refused(run('task.create', { title: 'x', projectId: 'p-old' }))).toBe('Dashboards was archived. Pick another project.')
    expect(get('t-old')!.rev).toBe(1)
  })

  it('undoDelete restores into an archived project, and unarchive puts it back on the board', async () => {
    const { run, get, store, lane } = await setup([task('t-1'), task('t-2', { status: 'review', order: 2048, rev: 4 })])
    const pending = ok(run('task.delete', { id: 't-2' }, { rev: 4 })).pendingDeleteId
    ok(run('project.archive', { id: 'p-play' }, { rev: 1 }))
    ok(run('task.undoDelete', { id: pending }))
    expect(get('t-2')).toMatchObject({ projectId: 'p-play', status: 'review', order: 2048, rev: 5 })
    expect(store.get().pendingDeletes).toEqual([])
    expect(refused(run('task.patch', { id: 't-2', set: { title: 'x' } }, { title: 't-2' }))).toBe('p-play is archived. Unarchive it to change its tasks.')

    ok(run('project.unarchive', { id: 'p-play' }, { rev: 2 }))
    expect(lane('review')).toEqual(['t-2'])
  })

  it('undoDelete after the project was deleted is refused', async () => {
    const { run, store } = await setup([task('t-1')])
    const pending = ok(run('task.delete', { id: 't-1' }, { rev: 1 })).pendingDeleteId
    ok(run('project.delete', { id: 'p-play' }, { rev: 1 }))
    expect(refused(run('task.undoDelete', { id: pending }))).toBe('That project no longer exists.')
    expect(store.get().tasks).toEqual([])
  })
})

describe('runCommand', () => {
  it('refuses a body that is not a known command (negative)', async () => {
    const { store } = await setup()
    for (const body of [null, [], 'task.create', { type: 'task.explode', payload: {} }, { type: 'toString', payload: {} }, { type: 'task.create' }, { type: 'task.create', payload: {}, expect: 3 }]) {
      expect(runCommand(store, body, NOW).status).toBe(400)
    }
    expect(store.rev()).toBe(0)
  })

  it('answers with the store rev after the change', async () => {
    const { run, store } = await setup()
    expect(ok(run('task.create', { title: 'One' })).rev).toBe(store.rev())
    expect(store.rev()).toBe(1)
  })
})

describe('T15.01 sessions follow their task', () => {
  const claude = (id: string, owner: ClaudeSession['owner']): ClaudeSession => ({
    id,
    claudeSessionId: `c-${id}`,
    owner,
    cwd: path.resolve('work'),
    title: id,
    view: 'chat',
    permissionMode: 'acceptEdits',
    state: 'idle',
    createdAt: 1,
    updatedAt: 1,
    rev: 1,
  })

  it('final delete removes the task sessions and keeps the others; undo restores them', async () => {
    const { store, run } = await setup([task('a'), task('b')])
    store.apply((d) => void d.sessions.push(claude('s-a', { kind: 'task', taskId: 'a' }), claude('s-b', { kind: 'task', taskId: 'b' }), claude('s-p', { kind: 'project', projectId: 'p-play' })))
    const [a] = store.get().tasks
    const { pendingDeleteId } = ok(run('task.delete', { id: 'a' }, { rev: a.rev }))
    expect(store.get().sessions.map((s) => s.id)).toEqual(['s-b', 's-p'])
    expect(store.get().pendingDeletes[0].sessions?.map((s) => s.id)).toEqual(['s-a'])

    const undone = ok(run('task.undoDelete', { id: pendingDeleteId }))
    expect(store.get().sessions.map((s) => [s.id, s.rev])).toEqual([['s-b', 1], ['s-p', 1], ['s-a', 2]])
    expect(undone.sessions.map((s) => s.id)).toEqual(['s-a'])

    const again = ok(run('task.delete', { id: 'a' }, { rev: store.get().tasks.find((t) => t.id === 'a')!.rev }))
    ok(run('pendingDelete.finalize', { id: again.pendingDeleteId }))
    expect(store.get().sessions.map((s) => s.id)).toEqual(['s-b', 's-p'])
    expect(store.get().pendingDeletes).toEqual([])
  })

  it('a task without sessions leaves the pending delete without a sessions list', async () => {
    const { store, run } = await setup([task('a')])
    ok(run('task.delete', { id: 'a' }, { rev: 1 }))
    expect(store.get().pendingDeletes[0]).not.toHaveProperty('sessions')
  })
})
