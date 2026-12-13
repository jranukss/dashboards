import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ClaudeSession } from '../../shared/model.ts'
import type { StoreBackend } from '../store/backend.ts'
import { emptyStore, openStore } from '../store/store.ts'
import type { Store } from '../store/store.ts'
import { createOwned } from './owned.ts'

const stores: Store[] = []
afterEach(async () => {
  vi.useRealTimers()
  await Promise.all(stores.splice(0).map((s) => s.close()))
})

const session = (id: string, over: Partial<ClaudeSession> = {}): ClaudeSession => ({
  id,
  claudeSessionId: `c-${id}`,
  accountId: 'system',
  owner: { kind: 'general' },
  cwd: 'C:\\work',
  title: id,
  view: 'chat',
  permissionMode: 'default',
  state: 'working',
  createdAt: 1,
  updatedAt: 1,
  rev: 1,
  ...over,
})

async function storeWith(...sessions: ClaudeSession[]): Promise<Store> {
  const backend: StoreBackend = { load: async () => ({ ...emptyStore(), sessions }), save: async () => {}, watch: () => () => {} }
  const store = await openStore(backend)
  stores.push(store)
  return store
}
const byId = (store: Store, id: string) => store.get().sessions.find((s) => s.id === id)!

describe('owned processes', () => {
  it('T15.02 register records the pid and its start time on the session', async () => {
    const store = await storeWith(session('a'))
    const owned = createOwned({ store, startTime: async () => 1234 })
    await owned.register('a', 77)
    expect(byId(store, 'a')).toMatchObject({ pid: 77, pidStartedAt: 1234 })
    owned.release('a')
    expect(byId(store, 'a').pid).toBeUndefined()
    expect(byId(store, 'a').pidStartedAt).toBeUndefined()
  })

  it('T20.02 register resolves only once the pid is on disk, so a helper that dies at once still leaves it to be found', async () => {
    const saved: Array<number | undefined> = []
    const backend: StoreBackend = { load: async () => ({ ...emptyStore(), sessions: [session('a')] }), save: async (data) => void saved.push(data.sessions[0].pid), watch: () => () => {} }
    const store = await openStore(backend)
    stores.push(store)
    await createOwned({ store, startTime: async () => 1234 }).register('a', 77)
    expect(saved).toContain(77)
  })

  it('T15.02 stopAll stops every owned tree (AC 4)', async () => {
    const store = await storeWith(session('a'), session('b'))
    const killTree = vi.fn(async (_pid: number) => true)
    const owned = createOwned({ store, killTree, startTime: async () => 1 })
    await owned.register('a', 11)
    await owned.register('b', 22)
    await owned.stopAll('helper-stop')
    expect(killTree.mock.calls.map((c) => c[0]).sort()).toEqual([11, 22])
    expect(byId(store, 'a').pid).toBeUndefined()
    expect(byId(store, 'b').pid).toBeUndefined()
  })

  it('T15.02 stopAll gives up on a tree that will not die after 5 s and still clears the pid (AC 4)', async () => {
    vi.useFakeTimers()
    const store = await storeWith(session('a'))
    const owned = createOwned({ store, killTree: () => new Promise(() => {}), startTime: async () => 1 })
    await owned.register('a', 11)
    const done = owned.stopAll('helper-stop')
    await vi.advanceTimersByTimeAsync(5000)
    await done
    expect(byId(store, 'a').pid).toBeUndefined()
  })

  it('T15.02 sweep stops matching pids, skips reused pids (AC 5)', async () => {
    const store = await storeWith(session('mine', { pid: 10, pidStartedAt: 5000 }), session('reused', { pid: 20, pidStartedAt: 5000 }), session('dead', { pid: 30, pidStartedAt: 5000 }), session('idle'))
    const killTree = vi.fn(async (_pid: number) => true)
    const starts: Record<number, number> = { 10: 5400, 20: 99_999 }
    const owned = createOwned({ store, killTree, alive: (pid) => pid !== 30, startTime: async (pid) => starts[pid] })
    expect(await owned.sweepOrphans()).toBe(1)
    expect(killTree.mock.calls.map((c) => c[0])).toEqual([10])
    for (const id of ['mine', 'reused', 'dead']) expect(byId(store, id).pid).toBeUndefined()
  })

  it('T15.02 sweep leaves a process this helper owns alone', async () => {
    const store = await storeWith(session('a'))
    const killTree = vi.fn(async (_pid: number) => true)
    const owned = createOwned({ store, killTree, alive: () => true, startTime: async () => 5000 })
    await owned.register('a', 10)
    expect(await owned.sweepOrphans()).toBe(0)
    expect(killTree).not.toHaveBeenCalled()
    expect(byId(store, 'a').pid).toBe(10)
  })
})
