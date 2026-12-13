import { afterEach, describe, expect, it } from 'vitest'
import type { CommandConflict, CommandResult } from '../../../shared/commands.ts'
import type { Project, Store as StoreData } from '../../../shared/model.ts'
import type { StoreBackend } from '../backend.ts'
import { emptyStore, openStore } from '../store.ts'
import type { Store } from '../store.ts'
import { runCommand } from './index.ts'

const NOW = 1_760_000_000_000

const opened: Store[] = []
afterEach(async () => {
  await Promise.all(opened.splice(0).map((s) => s.close()))
})

const memory = (data: StoreData): StoreBackend => ({ load: async () => structuredClone(data), save: async () => undefined, watch: () => () => undefined })

const project: Project = { id: 'p-1', name: 'One', color: 'cobalt', folder: 'C:\\work\\one', createdAt: 1, rev: 1 }

async function setup() {
  const store = await openStore(memory({ ...emptyStore(), projects: [project] }))
  opened.push(store)
  const run = (type: string, payload: unknown, expectations?: unknown) => runCommand(store, { type, payload, expect: expectations }, NOW)
  return { store, run }
}

const ok = (outcome: { status: number; body: unknown }) => {
  expect(outcome.status, JSON.stringify(outcome.body)).toBe(200)
  return outcome.body as CommandResult
}

const refused = (outcome: { status: number; body: unknown }) => {
  expect(outcome.status).toBe(400)
  return (outcome.body as { error: string }).error
}

describe('settings.patch', () => {
  it('changes the settings it names and nothing else', async () => {
    const { run, store } = await setup()
    const result = ok(run('settings.patch', { set: { theme: 'dark', notifications: 'on' } }, { theme: 'system', notifications: undefined }))
    expect(store.get().settings).toEqual({ assistantModel: 'opus', theme: 'dark', notifications: 'on' })
    expect(result.fields.settings).toEqual(store.get().settings)
  })

  it('answers 409 with the current settings when an expected value changed, and ignores the others', async () => {
    const { run, store } = await setup()
    const stale = run('settings.patch', { set: { theme: 'light' } }, { theme: 'dark' })
    expect(stale.status).toBe(409)
    expect((stale.body as CommandConflict).fields).toEqual({ settings: store.get().settings })
    ok(run('settings.patch', { set: { assistantModel: 'haiku' } }, { assistantModel: 'opus' }))
    expect(store.get().settings.theme).toBe('system')
  })

  it('refuses an unknown setting, a value that is not a choice and a missing expectation (negative)', async () => {
    const { run, store } = await setup()
    expect(refused(run('settings.patch', { set: { colour: 'x' } }, { colour: 'y' }))).toMatch(/can't be changed/)
    expect(refused(run('settings.patch', { set: { terminal: 'wt' } }, { terminal: 'wt' }))).toMatch(/can't be changed/)
    expect(refused(run('settings.patch', { set: { theme: 'neon' } }, { theme: 'system' }))).toMatch(/theme/)
    expect(refused(run('settings.patch', { set: { assistantModel: 3 } }, { assistantModel: 'opus' }))).toMatch(/assistantModel/)
    expect(refused(run('settings.patch', { set: { theme: 'dark' } }, {}))).toMatch(/expected/)
    expect(refused(run('settings.patch', { set: {} }, {}))).toMatch(/nothing/)
    expect(store.get().settings.theme).toBe('system')
  })
})

describe('meta commands', () => {
  it('closes the hooks notice', async () => {
    const { run, store } = await setup()
    ok(run('meta.closeHooksNotice', {}))
    expect(store.get().meta.hooksNoticeClosed).toBe(true)
  })

  it('remembers the last project and forgets it', async () => {
    const { run, store } = await setup()
    ok(run('meta.setLastProject', { projectId: 'p-1' }))
    expect(store.get().meta.lastProjectId).toBe('p-1')
    ok(run('meta.setLastProject', { projectId: null }))
    expect(store.get().meta.lastProjectId).toBeUndefined()
  })

  it('refuses a project that does not exist (negative)', async () => {
    const { run, store } = await setup()
    expect(refused(run('meta.setLastProject', { projectId: 'nope' }))).toMatch(/no longer exists/)
    expect(store.get().meta).toEqual({})
  })
})

describe('settings.setDefaultAccount (T21.01)', () => {
  const accounts = [{ id: 'acc-work0001', label: 'Work', addedAt: 1, signedIn: 'yes' as const }]
  const withAccounts = async () => {
    const store = await openStore(memory({ ...emptyStore(), settings: { assistantModel: 'opus', theme: 'system', claudeAccounts: accounts } }))
    opened.push(store)
    return { store, run: (type: string, payload: unknown) => runCommand(store, { type, payload }, NOW) }
  }

  it('sets the default to an account, and null or System default goes back to no default', async () => {
    const { store, run } = await withAccounts()
    const result = ok(run('settings.setDefaultAccount', { accountId: 'acc-work0001' }))
    expect(store.get().settings.defaultAccountId).toBe('acc-work0001')
    expect(result.fields.settings).toEqual(store.get().settings)
    ok(run('settings.setDefaultAccount', { accountId: null }))
    expect(store.get().settings).not.toHaveProperty('defaultAccountId')
    ok(run('settings.setDefaultAccount', { accountId: 'acc-work0001' }))
    ok(run('settings.setDefaultAccount', { accountId: 'system' }))
    expect(store.get().settings).not.toHaveProperty('defaultAccountId')
  })

  it('refuses an unknown id with a reason and leaves the store unchanged (negative)', async () => {
    const { store, run } = await withAccounts()
    const before = JSON.stringify(store.get())
    expect(refused(run('settings.setDefaultAccount', { accountId: 'nope' }))).toMatch(/isn't one of yours/)
    expect(refused(run('settings.setDefaultAccount', {}))).toMatch(/isn't one of yours/)
    expect(JSON.stringify(store.get())).toBe(before)
  })

  it('settings.patch cannot set the accounts or the default (negative)', async () => {
    const { run, store } = await setup()
    expect(refused(run('settings.patch', { set: { defaultAccountId: 'acc-work0001' } }, { defaultAccountId: undefined }))).toMatch(/can't be changed/)
    expect(refused(run('settings.patch', { set: { claudeAccounts: [] } }, { claudeAccounts: undefined }))).toMatch(/can't be changed/)
    expect(store.get().settings).toEqual({ assistantModel: 'opus', theme: 'system' })
  })
})
