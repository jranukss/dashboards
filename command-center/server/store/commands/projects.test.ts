import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { CommandConflict, CommandResult } from '../../../shared/commands.ts'
import type { ClaudeSession, Project, Store as StoreData, Task } from '../../../shared/model.ts'
import type { StoreBackend } from '../backend.ts'
import { emptyStore, openStore } from '../store.ts'
import type { Store } from '../store.ts'
import { runCommand } from './index.ts'
import type { ProjectHooks } from './index.ts'

const NOW = 1_760_000_000_000

const opened: Store[] = []
afterEach(async () => {
  await Promise.all(opened.splice(0).map((s) => s.close()))
})

/** A store held in memory only: nothing is read from or written to disk (R-Q-3). */
const memory = (data: StoreData): StoreBackend => ({ load: async () => structuredClone(data), save: async () => undefined, watch: () => () => undefined })

const project = (id: string, fields: Partial<Project> = {}): Project => ({ id, name: id, color: 'cobalt', folder: `C:\\work\\${id}`, createdAt: 1, rev: 1, ...fields })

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

async function setup(projects: Project[] = [project('p-play'), project('p-other')], tasks: Task[] = [], extra: Partial<StoreData> = {}) {
  const store = await openStore(memory({ ...emptyStore(), projects, tasks, ...extra }))
  opened.push(store)
  const calls: string[] = []
  const hooks: ProjectHooks = { onArchive: (id) => void calls.push(`archive ${id}`), onDelete: (id) => void calls.push(`delete ${id}`) }
  const run = (type: string, payload: unknown, expectations?: unknown) => runCommand(store, { type, payload, expect: expectations }, NOW, hooks)
  const get = (id: string) => store.get().projects.find((p) => p.id === id)
  return { store, run, get, calls }
}

const ok = (outcome: { status: number; body: unknown }) => {
  expect(outcome.status, JSON.stringify(outcome.body)).toBe(200)
  return outcome.body as CommandResult
}

const conflict = (outcome: { status: number; body: unknown }) => {
  expect(outcome.status).toBe(409)
  return outcome.body as CommandConflict
}

const refused = (outcome: { status: number; body: unknown }) => {
  expect(outcome.status).toBe(400)
  return (outcome.body as { error: string }).error
}

describe('project.create (AC 2, 4)', () => {
  it('creates a project named after its folder with the least-used colour', async () => {
    const { run, store } = await setup([project('a', { color: 'cobalt' }), project('b', { color: 'violet' })])
    const { projects } = ok(run('project.create', { folder: 'C:\\work\\Playground' }))
    expect(projects).toMatchObject([{ name: 'Playground', color: 'green', folder: 'C:\\work\\Playground', createdAt: NOW, rev: 1 }])
    expect(store.get().projects).toHaveLength(3)
  })

  it('keeps the name, colour and background-run choice it was given', async () => {
    const { run } = await setup()
    const { projects } = ok(run('project.create', { folder: 'C:\\work\\x', name: '  Client X ', color: 'rose', allowCommands: true }))
    expect(projects[0]).toMatchObject({ name: 'Client X', color: 'rose', allowCommands: true })
  })

  it('refuses a folder another project uses, in any letter case, and an archived one (negative)', async () => {
    const { run, store } = await setup([project('a', { name: 'Alpha', folder: 'C:\\Work\\Alpha' }), project('b', { name: 'Beta', folder: 'C:\\work\\beta', closedAt: 5 })])
    expect(refused(run('project.create', { folder: 'c:\\work\\alpha\\' }))).toBe('Alpha already uses this folder.')
    expect(refused(run('project.create', { folder: 'C:\\work\\beta' }))).toBe('Beta is archived. Unarchive it instead?')
    expect(store.get().projects).toHaveLength(2)
  })

  it('refuses a bad name, colour or folder (negative)', async () => {
    const { run, store } = await setup()
    expect(refused(run('project.create', { folder: 'C:\\work\\x', name: 'x'.repeat(61) }))).toMatch(/up to 60/)
    expect(refused(run('project.create', { folder: 'C:\\work\\x', name: '   ' }))).toMatch(/name/)
    expect(refused(run('project.create', { folder: 'C:\\work\\x', color: 'blue' }))).toMatch(/colours/)
    expect(refused(run('project.create', { folder: 'C:\\work\\x', allowCommands: 'yes' }))).toMatch(/on or off/)
    expect(refused(run('project.create', { folder: 7 }))).toMatch(/folder/)
    expect(store.get().projects).toHaveLength(2)
  })
})

describe('project.patch', () => {
  it('changes the name, colour and background runs', async () => {
    const { run, get } = await setup()
    ok(run('project.patch', { id: 'p-play', set: { name: ' Playground ', color: 'teal', allowCommands: true } }, { name: 'p-play', color: 'cobalt', allowCommands: false }))
    expect(get('p-play')).toMatchObject({ name: 'Playground', color: 'teal', allowCommands: true, rev: 2 })
  })

  it('answers 409 with the project when an expected field changed, and compares only the fields it changes', async () => {
    const { run, get } = await setup()
    expect(conflict(run('project.patch', { id: 'p-play', set: { name: 'New' } }, { name: 'old' })).projects).toEqual([get('p-play')])
    ok(run('project.patch', { id: 'p-play', set: { color: 'rose' } }, { color: 'cobalt' }))
    ok(run('project.patch', { id: 'p-play', set: { name: 'Fine' } }, { name: 'p-play' }))
  })

  it('refuses an empty or long name, a bad colour and unknown fields (negative)', async () => {
    const { run, get } = await setup()
    expect(refused(run('project.patch', { id: 'p-play', set: { name: ' ' } }, { name: 'p-play' }))).toMatch(/name/)
    expect(refused(run('project.patch', { id: 'p-play', set: { name: 'x'.repeat(61) } }, { name: 'p-play' }))).toMatch(/name/)
    expect(refused(run('project.patch', { id: 'p-play', set: { color: 'pink' } }, { color: 'cobalt' }))).toMatch(/colours/)
    expect(refused(run('project.patch', { id: 'p-play', set: { folder: 'x' } }, { folder: 'y' }))).toMatch(/can't be changed/)
    expect(refused(run('project.patch', { id: 'p-play', set: { name: 'Z' } }, {}))).toMatch(/expected/)
    expect(get('p-play')!.rev).toBe(1)
  })

  it('answers 409 with no project once it is gone', async () => {
    const { run } = await setup()
    expect(conflict(run('project.patch', { id: 'nope', set: { name: 'Z' } }, { name: 'a' }))).toEqual({ current: [], projects: [] })
  })
})

describe('project.changeFolder (AC 3, Q-030)', () => {
  it('changes the folder, leaves linked sessions on the old one and drops it from deletedFolders', async () => {
    const linked = task('t-1', { status: 'review', session: { kind: 'background', folder: 'C:\\work\\p-play', prompt: 'x', startedAt: 1 } })
    const { run, get, store } = await setup([project('p-play')], [linked], { deletedFolders: ['C:\\NEW'] })
    ok(run('project.changeFolder', { id: 'p-play', folder: 'C:\\new' }, { rev: 1 }))
    expect(get('p-play')!.folder).toBe('C:\\new')
    expect(store.get().tasks[0].session!.folder).toBe('C:\\work\\p-play')
    expect(store.get().deletedFolders).toEqual([])
  })

  it('is refused with the reason while a task is In progress or Waiting (negative)', async () => {
    for (const status of ['progress', 'waiting'] as const) {
      const { run, get } = await setup([project('p-play')], [task('t-1', { status })])
      expect(refused(run('project.changeFolder', { id: 'p-play', folder: 'C:\\elsewhere' }, { rev: 1 }))).toMatch(/In progress or Waiting/)
      expect(get('p-play')!.folder).toBe('C:\\work\\p-play')
    }
  })

  it('is refused for a folder another project uses, and answers 409 for a stale rev (negative)', async () => {
    const { run, get } = await setup()
    expect(refused(run('project.changeFolder', { id: 'p-play', folder: 'C:\\WORK\\p-other' }, { rev: 1 }))).toBe('p-other already uses this folder.')
    expect(conflict(run('project.changeFolder', { id: 'p-play', folder: 'C:\\x' }, { rev: 9 })).projects).toEqual([get('p-play')])
    expect(refused(run('project.changeFolder', { id: 'p-play', folder: 'C:\\x' }))).toMatch(/version/)
  })
})

describe('project.archive, unarchive and undoArchive', () => {
  it('archives with closedAt, calls the hook, and undoes', async () => {
    const { run, get, calls } = await setup()
    ok(run('project.archive', { id: 'p-play' }, { rev: 1 }))
    expect(get('p-play')).toMatchObject({ closedAt: NOW, rev: 2 })
    expect(calls).toEqual(['archive p-play'])
    ok(run('project.undoArchive', { id: 'p-play' }, { rev: 2 }))
    expect(get('p-play')!.closedAt).toBeUndefined()
    ok(run('project.archive', { id: 'p-play' }, { rev: 3 }))
    ok(run('project.unarchive', { id: 'p-play' }, { rev: 4 }))
    expect(get('p-play')).toMatchObject({ rev: 5 })
    expect(calls).toEqual(['archive p-play', 'archive p-play'])
  })

  it('T05.07 changes no file in the project folder (AC 6)', async () => {
    const folder = mkdtempSync(path.join(tmpdir(), 'cc-archive-'))
    try {
      writeFileSync(path.join(folder, 'CLAUDE.md'), 'Keep me\r\n')
      mkdirSync(path.join(folder, 'src'))
      writeFileSync(path.join(folder, 'src', 'a.ts'), 'export {}\n')
      const listing = () => readdirSync(folder, { recursive: true, withFileTypes: true }).map((e) => `${e.parentPath}|${e.name}|${e.isFile() ? statSync(path.join(e.parentPath, e.name)).mtimeMs : 'dir'}`).sort()
      const contents = () => readFileSync(path.join(folder, 'CLAUDE.md'), 'utf8')
      const before = [listing(), contents()]
      const { run } = await setup([project('p-play', { folder })])
      ok(run('project.archive', { id: 'p-play' }, { rev: 1 }))
      ok(run('project.unarchive', { id: 'p-play' }, { rev: 2 }))
      expect([listing(), contents()]).toEqual(before)
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  })

  it('refuses archiving twice, unarchiving an active project and a stale rev (negative)', async () => {
    const { run, calls } = await setup([project('p-play', { closedAt: 5, rev: 2 }), project('p-other')])
    expect(refused(run('project.archive', { id: 'p-play' }, { rev: 2 }))).toMatch(/already archived/)
    expect(refused(run('project.unarchive', { id: 'p-other' }, { rev: 1 }))).toMatch(/isn't archived/)
    expect(conflict(run('project.unarchive', { id: 'p-play' }, { rev: 1 })).projects).toHaveLength(1)
    expect(calls).toEqual([])
  })

  it('is read-only: patch, changeFolder and delete are refused on an archived project (negative)', async () => {
    const { run, get } = await setup([project('p-play', { closedAt: 5, rev: 2, name: 'Playground' })])
    expect(refused(run('project.patch', { id: 'p-play', set: { name: 'Z' } }, { name: 'Playground' }))).toBe('Playground is archived. Unarchive it first.')
    expect(refused(run('project.changeFolder', { id: 'p-play', folder: 'C:\\x' }, { rev: 2 }))).toMatch(/archived/)
    expect(refused(run('project.delete', { id: 'p-play' }, { rev: 2 }))).toMatch(/archived/)
    expect(get('p-play')!.rev).toBe(2)
  })
})

describe('project.delete, undoDelete and finalize (AC 1, 2)', () => {
  const five = ['t-1', 't-2', 't-3', 't-4', 't-5'].map((id, i) => task(id, { status: (['pending', 'progress', 'waiting', 'review', 'done'] as const)[i], order: 1024 * (i + 1) }))

  it('removes the project and its 5 tasks, then undo brings them back with the same statuses and orders', async () => {
    const other = task('t-x', { projectId: 'p-other' })
    const { run, get, store, calls } = await setup(undefined, [...five, other])
    const before = structuredClone(store.get().tasks.filter((t) => t.projectId === 'p-play'))
    const { pendingDeleteId } = ok(run('project.delete', { id: 'p-play' }, { rev: 1 }))
    expect(get('p-play')).toBeUndefined()
    expect(store.get().tasks.map((t) => t.id)).toEqual(['t-x'])
    expect(store.get().pendingDeletes).toMatchObject([{ id: pendingDeleteId, kind: 'project', recordId: 'p-play', at: NOW }])
    expect(store.get().deletedFolders).toEqual([])
    expect(calls).toEqual(['delete p-play'])

    const { projects } = ok(run('project.undoDelete', { id: pendingDeleteId }))
    expect(projects).toEqual([get('p-play')])
    expect(get('p-play')).toMatchObject({ rev: 2, folder: 'C:\\work\\p-play' })
    const back = store.get().tasks.filter((t) => t.projectId === 'p-play')
    expect(back.map((t) => [t.id, t.status, t.order])).toEqual(before.map((t) => [t.id, t.status, t.order]))
    expect(back.every((t) => t.rev === 2)).toBe(true)
    expect(store.get().pendingDeletes).toEqual([])
  })

  it('finalize adds the folder to deletedFolders once, and create on that folder removes it', async () => {
    const { run, store } = await setup(undefined, five)
    const { pendingDeleteId } = ok(run('project.delete', { id: 'p-play' }, { rev: 1 }))
    ok(run('pendingDelete.finalize', { id: pendingDeleteId }))
    expect(store.get().deletedFolders).toEqual(['C:\\work\\p-play'])
    expect(store.get().pendingDeletes).toEqual([])
    expect(conflict(run('project.undoDelete', { id: pendingDeleteId })).current).toEqual([])
    expect(conflict(run('pendingDelete.finalize', { id: pendingDeleteId })).current).toEqual([])

    ok(run('project.create', { folder: 'c:\\WORK\\p-play' }))
    expect(store.get().deletedFolders).toEqual([])
    expect(store.get().projects.map((p) => p.name)).toContain('p-play')
  })

  it('keeps two pending deletes apart: finalizing the first leaves the second undoable', async () => {
    const { run, store, get } = await setup(undefined, five)
    const first = ok(run('project.delete', { id: 'p-play' }, { rev: 1 })).pendingDeleteId
    const second = ok(run('project.delete', { id: 'p-other' }, { rev: 1 })).pendingDeleteId
    ok(run('pendingDelete.finalize', { id: first }))
    ok(run('project.undoDelete', { id: second }))
    expect(get('p-other')).toBeDefined()
    expect(store.get().deletedFolders).toEqual(['C:\\work\\p-play'])
    expect(store.get().tasks).toEqual([])
  })

  it('T05.08 delete, undo and finalize change no file in the project folder (AC 4)', async () => {
    const folder = mkdtempSync(path.join(tmpdir(), 'cc-delete-'))
    try {
      writeFileSync(path.join(folder, 'CLAUDE.md'), 'Keep me\r\n')
      mkdirSync(path.join(folder, 'src'))
      writeFileSync(path.join(folder, 'src', 'a.ts'), 'export {}\n')
      const listing = () => readdirSync(folder, { recursive: true, withFileTypes: true }).map((e) => `${e.parentPath}|${e.name}|${e.isFile() ? statSync(path.join(e.parentPath, e.name)).mtimeMs : 'dir'}`).sort()
      const before = [listing(), readFileSync(path.join(folder, 'CLAUDE.md'), 'utf8')]
      const { run, store } = await setup([project('p-play', { folder }), project('p-other', { folder: path.join(folder, 'other') })], [task('t-1')])
      const undone = ok(run('project.delete', { id: 'p-play' }, { rev: 1 })).pendingDeleteId
      ok(run('project.undoDelete', { id: undone }))
      const final = ok(run('project.delete', { id: 'p-play' }, { rev: 2 })).pendingDeleteId
      ok(run('pendingDelete.finalize', { id: final }))
      expect(store.get().deletedFolders).toEqual([folder])
      expect([listing(), readFileSync(path.join(folder, 'CLAUDE.md'), 'utf8')]).toEqual(before)
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  })

  it('refuses Undo when another project took the folder, and keeps the pending row (negative)', async () => {
    const { run, store } = await setup()
    const { pendingDeleteId } = ok(run('project.delete', { id: 'p-play' }, { rev: 1 }))
    ok(run('project.create', { folder: 'C:\\work\\p-play' }))
    expect(refused(run('project.undoDelete', { id: pendingDeleteId }))).toBe('Another project uses this folder now.')
    expect(store.get().pendingDeletes).toHaveLength(1)
  })

  it('answers 409 for a stale rev and does not run the hook (negative)', async () => {
    const { run, calls, get } = await setup()
    expect(conflict(run('project.delete', { id: 'p-play' }, { rev: 7 })).projects).toEqual([get('p-play')])
    expect(calls).toEqual([])
  })

  it('does not let Undo bring back a task of a project deleted meanwhile (negative)', async () => {
    const { run, store } = await setup(undefined, [task('t-1')])
    const taskPending = ok(run('task.delete', { id: 't-1' }, { rev: 1 })).pendingDeleteId
    ok(run('project.delete', { id: 'p-play' }, { rev: 1 }))
    expect(refused(run('task.undoDelete', { id: taskPending }))).toBe('That project no longer exists.')
    expect(store.get().tasks).toEqual([])
  })

  it('finalize does not list a folder a live project uses (AC 3)', async () => {
    const { run, store } = await setup()
    const { pendingDeleteId } = ok(run('project.delete', { id: 'p-play' }, { rev: 1 }))
    ok(run('project.create', { folder: 'c:\\WORK\\p-play' }))
    ok(run('pendingDelete.finalize', { id: pendingDeleteId }))
    expect(store.get().deletedFolders).toEqual([])
  })

  it('undoDelete forgets the restored project folder (AC 4)', async () => {
    const { run, store } = await setup()
    store.get().deletedFolders.push('C:\\work\\p-play')
    const { pendingDeleteId } = ok(run('project.delete', { id: 'p-play' }, { rev: 1 }))
    ok(run('project.undoDelete', { id: pendingDeleteId }))
    expect(store.get().deletedFolders).toEqual([])
  })

  it('finalize lists the folder when nobody uses it (AC 5)', async () => {
    const { run, store } = await setup()
    const { pendingDeleteId } = ok(run('project.delete', { id: 'p-play' }, { rev: 1 }))
    ok(run('pendingDelete.finalize', { id: pendingDeleteId }))
    expect(store.get().deletedFolders).toEqual(['C:\\work\\p-play'])
  })
})

describe('T15.01 project delete takes the sessions of the project and of its tasks', () => {
  const claude = (id: string, owner: ClaudeSession['owner']): ClaudeSession => ({
    id,
    claudeSessionId: `c-${id}`,
    accountId: 'system',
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

  it('removes them with the project and Undo restores them; the others stay', async () => {
    const sessions = [claude('s-proj', { kind: 'project', projectId: 'p-play' }), claude('s-task', { kind: 'task', taskId: 't1' }), claude('s-other', { kind: 'project', projectId: 'p-other' }), claude('s-general', { kind: 'general' })]
    const { store, run } = await setup(undefined, [task('t1')], { sessions })
    const { pendingDeleteId } = ok(run('project.delete', { id: 'p-play' }, { rev: 1 }))
    expect(store.get().sessions.map((s) => s.id)).toEqual(['s-other', 's-general'])

    const restored = ok(run('project.undoDelete', { id: pendingDeleteId }))
    expect(store.get().sessions.map((s) => [s.id, s.rev])).toEqual([['s-other', 1], ['s-general', 1], ['s-proj', 2], ['s-task', 2]])
    expect(restored.sessions.map((s) => s.id)).toEqual(['s-proj', 's-task'])
  })

  it('a final delete leaves the removed sessions removed', async () => {
    const { store, run } = await setup(undefined, [], { sessions: [claude('s-proj', { kind: 'project', projectId: 'p-play' })] })
    const { pendingDeleteId } = ok(run('project.delete', { id: 'p-play' }, { rev: 1 }))
    ok(run('pendingDelete.finalize', { id: pendingDeleteId }))
    expect(store.get().sessions).toEqual([])
  })
})

describe('project.setAccount (T21.01 AC 7)', () => {
  const accounts = [{ id: 'acc-work0001', label: 'Work', addedAt: 1, signedIn: 'yes' as const }]
  const withAccounts = () => setup(undefined, [], { settings: { assistantModel: 'opus', theme: 'system', claudeAccounts: accounts } })

  it('sets the project to an account Juan added, to System default, and back to following the default', async () => {
    const { run, get } = await withAccounts()
    const result = ok(run('project.setAccount', { projectId: 'p-play', accountId: 'acc-work0001' }))
    expect(get('p-play')).toMatchObject({ accountId: 'acc-work0001', rev: 2 })
    expect(result.projects.map((p) => p.id)).toEqual(['p-play'])
    ok(run('project.setAccount', { projectId: 'p-play', accountId: 'system' }))
    expect(get('p-play')!.accountId).toBe('system')
    ok(run('project.setAccount', { projectId: 'p-play', accountId: null }))
    expect(get('p-play')).not.toHaveProperty('accountId')
    expect(get('p-other')).not.toHaveProperty('accountId')
  })

  it('refuses an unknown id with a reason and leaves the store unchanged (negative)', async () => {
    const { store, run } = await withAccounts()
    const before = JSON.stringify(store.get())
    expect(refused(run('project.setAccount', { projectId: 'p-play', accountId: 'nope' }))).toMatch(/isn't one of yours/)
    expect(refused(run('project.setAccount', { projectId: 'p-play', accountId: 'acc-removed1' }))).toMatch(/isn't one of yours/)
    expect(refused(run('project.setAccount', { projectId: 'p-play', accountId: 7 }))).toMatch(/isn't one of yours/)
    expect(refused(run('project.setAccount', { projectId: 'p-play' }))).toMatch(/isn't one of yours/)
    expect(JSON.stringify(store.get())).toBe(before)
  })

  it('refuses a project that is gone or archived, and changes no session (negative)', async () => {
    const existing: ClaudeSession = { id: 's-1', claudeSessionId: 'c-1', accountId: 'system', owner: { kind: 'project', projectId: 'p-play' }, cwd: 'C:\\work\\p-play', title: 'Chat', view: 'chat', permissionMode: 'default', state: 'idle', createdAt: 1, updatedAt: 1, rev: 1 }
    const { store, run } = await setup([project('p-play'), project('p-old', { closedAt: 5 })], [], { settings: { assistantModel: 'opus', theme: 'system', claudeAccounts: accounts }, sessions: [existing] })
    expect(refused(run('project.setAccount', { projectId: 'p-nope', accountId: 'acc-work0001' }))).toMatch(/no longer exists/)
    expect(refused(run('project.setAccount', { projectId: 'p-old', accountId: 'acc-work0001' }))).toMatch(/archived/)
    ok(run('project.setAccount', { projectId: 'p-play', accountId: 'acc-work0001' }))
    // A session keeps the account it was made on (R-ACC-4).
    expect(store.get().sessions[0]).toMatchObject({ id: 's-1', accountId: 'system', rev: 1 })
  })
})
