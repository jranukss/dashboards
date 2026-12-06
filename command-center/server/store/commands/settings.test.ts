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
