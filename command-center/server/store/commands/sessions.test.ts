import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { CommandConflict, CommandResult } from '../../../shared/commands.ts'
import type { ClaudeSession, Project, Store as StoreData, Task } from '../../../shared/model.ts'
import type { StoreBackend } from '../backend.ts'
import type { StoreChange } from '../store.ts'
import { emptyStore, openStore } from '../store.ts'
import type { Store } from '../store.ts'
import { runCommand } from './index.ts'

const NOW = 1_760_000_000_000
const CWD = path.resolve('work')
const UUID_A = '7b1d2f64-3c0a-4e8b-9a51-2d6f0c4e8a11'

const opened: Store[] = []
afterEach(async () => {
  await Promise.all(opened.splice(0).map((s) => s.close()))
})

/** A store held in memory only: nothing is read from or written to disk (R-Q-3). */
const memory = (data: StoreData): StoreBackend => ({ load: async () => structuredClone(data), save: async () => undefined, watch: () => () => undefined })

const project = (id: string, fields: Partial<Project> = {}): Project => ({ id, name: id, color: 'cobalt', folder: path.resolve(id), createdAt: 1, rev: 1, ...fields })
const task = (id: string, fields: Partial<Task> = {}): Task => ({ id, projectId: 'p-play', title: id, details: '', status: 'pending', priority: 'none', order: 1024, createdAt: 1, updatedAt: 1, history: [], rev: 1, ...fields })

async function setup(extra: Partial<StoreData> = {}) {
  const store = await openStore(memory({ ...emptyStore(), projects: [project('p-play'), project('p-old', { closedAt: 5 })], tasks: [task('t-1'), task('t-old', { projectId: 'p-old' })], ...extra }))
  opened.push(store)
  const changes: StoreChange[] = []
  store.subscribe((c) => changes.push(c))
  const run = (type: string, payload: unknown, expectations?: unknown) => runCommand(store, { type, payload, expect: expectations }, NOW)
  return { store, run, changes }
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

const create = (owner: unknown, extra: Record<string, unknown> = {}) => ({ owner, cwd: CWD, title: 'Chat about it', ...extra })

describe('session.create (AC 3)', () => {
  it('create for task, project and general saves each at rev 1 and lists it in the change event', async () => {
    const { store, run, changes } = await setup()
    for (const owner of [{ kind: 'task', taskId: 't-1' }, { kind: 'project', projectId: 'p-play' }, { kind: 'general' }]) {
      const result = ok(run('session.create', create(owner)))
      expect(result.sessions).toHaveLength(1)
      expect(result.sessions[0]).toMatchObject({ owner, cwd: CWD, title: 'Chat about it', view: 'chat', permissionMode: 'acceptEdits', state: 'idle', createdAt: NOW, updatedAt: NOW, rev: 1 })
      expect(result.sessions[0].claudeSessionId).toMatch(/^[0-9a-f-]{36}$/)
      expect(changes.at(-1)).toMatchObject({ type: 'changes', sessions: [{ id: result.sessions[0].id, rev: 1 }] })
    }
    expect(store.get().sessions).toHaveLength(3)
    expect(new Set(store.get().sessions.map((s) => s.claudeSessionId)).size).toBe(3)
  })

  it('records the account from the project of the owner, then the global default, then System default (T21.01)', async () => {
    const accounts = [{ id: 'acc-work0001', label: 'Work', addedAt: 1, signedIn: 'yes' as const }, { id: 'acc-old00001', label: 'Old', addedAt: 1, signedIn: 'no' as const }]
    const { store, run } = await setup({
      projects: [project('p-play', { accountId: 'acc-work0001' }), project('p-bare'), project('p-gone', { accountId: 'acc-removed1' }), project('p-out', { accountId: 'acc-old00001' })],
      tasks: [task('t-1'), task('t-bare', { projectId: 'p-bare' }), task('t-none', { projectId: undefined })],
      settings: { assistantModel: 'opus', theme: 'system', claudeAccounts: accounts },
    })
    const made = (owner: unknown) => ok(run('session.create', create(owner))).sessions[0].accountId
    expect(made({ kind: 'project', projectId: 'p-play' })).toBe('acc-work0001')
    expect(made({ kind: 'task', taskId: 't-1' })).toBe('acc-work0001')
    expect(made({ kind: 'project', projectId: 'p-bare' })).toBe('system')
    expect(made({ kind: 'project', projectId: 'p-gone' })).toBe('system')
    expect(made({ kind: 'general' })).toBe('system')
    // A signed-out account is recorded as it is; the launch refuses it (T21.03).
    expect(made({ kind: 'project', projectId: 'p-out' })).toBe('acc-old00001')

    ok(run('settings.setDefaultAccount', { accountId: 'acc-work0001' }))
    expect(made({ kind: 'project', projectId: 'p-bare' })).toBe('acc-work0001')
    expect(made({ kind: 'task', taskId: 't-none' })).toBe('acc-work0001')
    expect(made({ kind: 'general' })).toBe('acc-work0001')
    // Sessions made before the default changed keep theirs.
    expect(store.get().sessions.slice(0, 6).map((s) => s.accountId)).toEqual(['acc-work0001', 'acc-work0001', 'system', 'system', 'system', 'acc-old00001'])
  })

  it('keeps the options it is given and drops anything else on the owner', async () => {
    const { store, run } = await setup()
    ok(run('session.create', create({ kind: 'general', junk: 1 }, { id: 's-mine', claudeSessionId: UUID_A, view: 'terminal', permissionMode: 'plan', model: ' sonnet ', readOnly: true })))
    expect(store.get().sessions[0]).toEqual({
      id: 's-mine', claudeSessionId: UUID_A, accountId: 'system', owner: { kind: 'general' }, cwd: CWD, title: 'Chat about it', view: 'terminal', permissionMode: 'plan', model: 'sonnet', readOnly: true, state: 'idle', createdAt: NOW, updatedAt: NOW, rev: 1,
    })
  })

  it('refuses a bad owner, folder, title, mode, id or Claude session (negative)', async () => {
    const { store, run } = await setup({ sessions: [{ id: 's-1', claudeSessionId: UUID_A, owner: { kind: 'general' }, cwd: CWD, title: 'x', view: 'chat', permissionMode: 'default', state: 'idle', createdAt: 1, updatedAt: 1, rev: 1 } as ClaudeSession] })
    const general = { kind: 'general' }
    const cases: [Record<string, unknown>, RegExp][] = [
      [{ owner: { kind: 'task', taskId: 'nope' } }, /task no longer exists/],
      [{ owner: { kind: 'task', taskId: 't-old' } }, /archived/],
      [{ owner: { kind: 'project', projectId: 'nope' } }, /project no longer exists/],
      [{ owner: { kind: 'project', projectId: 'p-old' } }, /archived/],
      [{ owner: { kind: 'robot' } }, /task, a project or nothing/],
      [{ owner: 'general' }, /needs an owner/],
      [{ owner: general, cwd: 'relative/folder' }, /full path/],
      [{ owner: general, cwd: 7 }, /full path/],
      [{ owner: general, title: '   ' }, /title/],
      [{ owner: general, title: 'x'.repeat(201) }, /title/],
      [{ owner: general, permissionMode: 'bypassPermissions' }, /permission mode/],
      [{ owner: general, view: 'tv' }, /chat or the terminal/],
      [{ owner: general, model: 3 }, /model/],
      [{ owner: general, readOnly: 'yes' }, /Read-only/],
      [{ owner: general, id: 's-1' }, /already in use/],
      [{ owner: general, claudeSessionId: 'not-a-uuid' }, /UUID/],
      [{ owner: general, claudeSessionId: UUID_A }, /already uses/],
    ]
    for (const [over, reason] of cases) expect(refused(run('session.create', { ...create(general), ...over })), JSON.stringify(over)).toMatch(reason)
    expect(store.get().sessions).toHaveLength(1)
  })
})

describe('session.patch (AC 4)', () => {
  const existing = (): ClaudeSession => ({ id: 's-1', claudeSessionId: UUID_A, accountId: 'system', owner: { kind: 'general' }, cwd: CWD, title: 'Old title', view: 'chat', permissionMode: 'default', state: 'idle', createdAt: 1, updatedAt: 1, rev: 1 })

  it('changes the fields it expected and bumps the rev', async () => {
    const { store, run } = await setup({ sessions: [existing()] })
    const result = ok(run('session.patch', { id: 's-1', set: { title: 'New title', view: 'terminal', permissionMode: 'plan', model: 'opus' } }, { title: 'Old title', view: 'chat', permissionMode: 'default', model: null }))
    expect(result.sessions[0]).toMatchObject({ title: 'New title', view: 'terminal', permissionMode: 'plan', model: 'opus', updatedAt: NOW, rev: 2 })
    ok(run('session.patch', { id: 's-1', set: { model: null } }, { model: 'opus' }))
    expect(store.get().sessions[0]).not.toHaveProperty('model')
  })

  it('patch 409 on a stale expect, with the current record', async () => {
    const { store, run } = await setup({ sessions: [existing()] })
    const body = conflict(run('session.patch', { id: 's-1', set: { title: 'Mine' } }, { title: 'Something else' }))
    expect(body.current).toEqual([])
    expect(body.sessions).toEqual([store.get().sessions[0]])
    expect(store.get().sessions[0].title).toBe('Old title')
  })

  it('answers 409 with no record when the session is gone, and 400 for a field it cannot change (negative)', async () => {
    const { run } = await setup({ sessions: [existing()] })
    expect(conflict(run('session.patch', { id: 'gone', set: { title: 'x' } }, { title: 'y' })).sessions).toEqual([])
    expect(refused(run('session.patch', { id: 's-1', set: { state: 'working' } }, { state: 'idle' }))).toMatch(/can't be changed/)
    expect(refused(run('session.patch', { id: 's-1', set: { title: 'x' } }, {}))).toMatch(/expected/)
    expect(refused(run('session.patch', { id: 's-1', set: { permissionMode: 'bypassPermissions' } }, { permissionMode: 'default' }))).toMatch(/permission mode/)
  })
})

describe('session.delete and session.undoDelete (T16.13)', () => {
  const stored = (fields: Partial<ClaudeSession> = {}): ClaudeSession => ({ id: 's-1', claudeSessionId: UUID_A, accountId: 'system', owner: { kind: 'general' }, cwd: CWD, title: 't', view: 'chat', permissionMode: 'default', state: 'idle', createdAt: 1, updatedAt: 1, rev: 3, ...fields })

  it('deletes at the expected rev into a pending delete, and 409s on a stale one', async () => {
    const { store, run, changes } = await setup({ sessions: [stored()] })
    expect(conflict(run('session.delete', { id: 's-1' }, { rev: 2 })).sessions).toEqual([store.get().sessions[0]])
    expect(refused(run('session.delete', { id: 's-1' }, {}))).toMatch(/version/)
    const result = ok(run('session.delete', { id: 's-1' }, { rev: 3 }))
    expect(store.get().sessions).toEqual([])
    expect(store.get().pendingDeletes).toEqual([expect.objectContaining({ id: result.pendingDeleteId, kind: 'session', recordId: 's-1', at: NOW, sessions: [expect.objectContaining({ id: 's-1' })] })])
    expect(changes.at(-1)).toMatchObject({ deleted: { sessions: ['s-1'] } })
  })

  it('undo puts the session back one rev further, and finalizing makes the undo a 409', async () => {
    const { store, run } = await setup({ sessions: [stored({ state: 'stopped', stopped: { by: 'delete', at: 5 } })] })
    const { pendingDeleteId } = ok(run('session.delete', { id: 's-1' }, { rev: 3 }))
    const back = ok(run('session.undoDelete', { id: pendingDeleteId }))
    expect(back.sessions[0]).toMatchObject({ id: 's-1', state: 'stopped', stopped: { by: 'delete' }, rev: 4 })
    expect(store.get().pendingDeletes).toEqual([])

    const again = ok(run('session.delete', { id: 's-1' }, { rev: 4 }))
    ok(run('pendingDelete.finalize', { id: again.pendingDeleteId }))
    expect(conflict(run('session.undoDelete', { id: again.pendingDeleteId })).sessions).toBeUndefined()
    expect(store.get().sessions).toEqual([])
  })

  it('refuses a task session (the task takes it) and an undo whose project was deleted meanwhile (negative)', async () => {
    const { store, run } = await setup({ sessions: [stored({ owner: { kind: 'task', taskId: 't-1' } }), stored({ id: 's-2', claudeSessionId: '8c2e3a75-4d1b-4f9c-8b62-3e7a1d5f9b22', owner: { kind: 'project', projectId: 'p-play' } })] })
    expect(refused(run('session.delete', { id: 's-1' }, { rev: 3 }))).toMatch(/Delete the task/)
    const { pendingDeleteId } = ok(run('session.delete', { id: 's-2' }, { rev: 3 }))
    store.apply((draft) => void (draft.projects = []))
    expect(refused(run('session.undoDelete', { id: pendingDeleteId }))).toMatch(/project no longer exists/)
    expect(store.get().sessions.map((s) => s.id)).toEqual(['s-1'])
  })
})

describe('session.patch of a task session (T16.13 AC 2)', () => {
  it('renames the task with it, and an archived project refuses both', async () => {
    const session = (owner: ClaudeSession['owner']): ClaudeSession => ({ id: 's-1', claudeSessionId: UUID_A, accountId: 'system', owner, cwd: CWD, title: 'Old', view: 'chat', permissionMode: 'default', state: 'idle', createdAt: 1, updatedAt: 1, rev: 1 })
    const { store, run } = await setup({ sessions: [session({ kind: 'task', taskId: 't-1' })] })
    const result = ok(run('session.patch', { id: 's-1', set: { title: '  Fix login copy now ' } }, { title: 'Old' }))
    expect(result.sessions[0]).toMatchObject({ title: 'Fix login copy now' })
    expect(result.changed).toEqual([expect.objectContaining({ id: 't-1', title: 'Fix login copy now', rev: 2 })])

    const archived = await setup({ sessions: [session({ kind: 'task', taskId: 't-old' })] })
    refused(archived.run('session.patch', { id: 's-1', set: { title: 'New' } }, { title: 'Old' }))
    expect(archived.store.get().sessions[0]!.title).toBe('Old')
    expect(archived.store.get().tasks.find((t) => t.id === 't-old')!.title).toBe('t-old')
    expect(store.get().sessions[0]!.title).toBe('Fix login copy now')
  })
})
