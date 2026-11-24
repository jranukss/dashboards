import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ClaudeSession, Task } from '../shared/model.ts'
import { createOwned } from '../server/claude/owned.ts'
import { STOPPED_TEXT } from '../server/claude/runs.ts'
import type { StoreBackend } from '../server/store/backend.ts'
import { emptyStore, openStore } from '../server/store/store.ts'
import type { Store } from '../server/store/store.ts'
import { task as taskOf } from '../tests/store-builders.ts'
import { stopSessions } from './stop.ts'

const stores: Store[] = []
afterEach(async () => {
  await Promise.all(stores.splice(0).map((s) => s.close()))
})

const session = (over: Partial<ClaudeSession>): ClaudeSession => ({
  id: 'a',
  claudeSessionId: 'claude-a',
  owner: { kind: 'general' },
  cwd: 'C:\\work',
  title: 'Chat',
  view: 'chat',
  permissionMode: 'default',
  state: 'idle',
  createdAt: 1,
  updatedAt: 1,
  rev: 1,
  ...over,
})

const link = (id: string) => ({ kind: 'app', folder: '/work', prompt: 'Go', startedAt: 1, appSessionId: id }) as const

async function harness(sessions: ClaudeSession[], tasks: Task[] = []) {
  const save = vi.fn(async () => {})
  const backend: StoreBackend = { load: async () => ({ ...emptyStore(), tasks, sessions }), save, watch: () => () => {} }
  const store = await openStore(backend)
  stores.push(store)
  return { store, save }
}
const sessionOf = (store: Store, id: string) => store.get().sessions.find((s) => s.id === id)!
const taskIn = (store: Store, id: string) => store.get().tasks.find((t) => t.id === id)!

describe('T20.03 stopSessions', () => {
  it('stops every tree, marks only working or waiting sessions and their tasks, flushes and counts them (AC 1)', async () => {
    const { store, save } = await harness(
      [
        session({ id: 'a', owner: { kind: 'task', taskId: 't1' }, state: 'working' }),
        session({ id: 'b', owner: { kind: 'task', taskId: 't2' }, state: 'working' }),
        session({ id: 'c', owner: { kind: 'task', taskId: 't3' }, state: 'idle' }),
        session({ id: 'd', state: 'stopped' }),
      ],
      [
        taskOf({ id: 't1', projectId: 'p1', title: 'One', status: 'progress', session: link('a') }),
        taskOf({ id: 't2', projectId: 'p1', title: 'Two', status: 'progress', session: link('b') }),
        taskOf({ id: 't3', projectId: 'p1', title: 'Reviewed', status: 'review', session: link('c') }),
      ],
    )
    const killTree = vi.fn(async (_pid: number) => true)
    const owned = createOwned({ store, killTree, startTime: async () => 1 })
    for (const [id, pid] of [['a', 11], ['b', 22], ['c', 33]] as const) await owned.register(id, pid)
    save.mockClear()

    const stopped = await stopSessions({ store, chat: { stopAll: () => owned.stopAll('helper-stop') } })

    expect(stopped).toBe(2)
    expect(killTree.mock.calls.map((c) => c[0]).sort()).toEqual([11, 22, 33])
    for (const id of ['a', 'b']) expect(sessionOf(store, id)).toMatchObject({ state: 'stopped', stopped: { by: 'helper-stop' } })
    for (const id of ['t1', 't2']) {
      expect(taskIn(store, id).status).toBe('waiting')
      expect(taskIn(store, id).session).toMatchObject({ stopped: { by: 'helper-stop' } })
      expect(taskIn(store, id).history.at(-1)).toMatchObject({ status: 'waiting', text: STOPPED_TEXT['helper-stop'] })
    }
    expect(STOPPED_TEXT['helper-stop']).toBe('Stopped when the background helper was stopped')
    // The idle session and its task in review are exactly as they were (negative).
    expect(sessionOf(store, 'c')).toMatchObject({ state: 'idle' })
    expect(sessionOf(store, 'c').stopped).toBeUndefined()
    expect(taskIn(store, 't3')).toMatchObject({ status: 'review' })
    expect(taskIn(store, 't3').session?.stopped).toBeUndefined()
    expect(taskIn(store, 't3').history).toEqual([])
    expect(sessionOf(store, 'd').stopped).toBeUndefined()
    // The records are on disk before the helper exits.
    expect(save).toHaveBeenCalled()
  })

  it('records stopped.by helper-stop on every owner kind, with request for a waiting one (AC 1a)', async () => {
    const { store } = await harness(
      [
        session({ id: 'k', owner: { kind: 'task', taskId: 't1' }, state: 'working' }),
        session({ id: 'p', owner: { kind: 'project', projectId: 'p1' }, state: 'working' }),
        session({ id: 'w', owner: { kind: 'project', projectId: 'p1' }, state: 'waiting', question: 'Run `npm test`?' }),
        session({ id: 'g', owner: { kind: 'general' }, state: 'waiting', question: 'Which folder?' }),
      ],
      [taskOf({ id: 't1', projectId: 'p1', title: 'One', status: 'progress', session: link('k') })],
    )
    // The real manager closes sessions as the stop goes on, which drops the question of a waiting one: the record must already hold it.
    const chat = {
      stopAll: vi.fn(async () => {
        store.apply((draft) => {
          for (const s of draft.sessions) delete s.question
        })
      }),
    }

    expect(await stopSessions({ store, chat })).toBe(4)

    expect(sessionOf(store, 'k').stopped).toEqual({ by: 'helper-stop', at: expect.any(Number) })
    expect(sessionOf(store, 'p').stopped).toEqual({ by: 'helper-stop', at: expect.any(Number) })
    expect(sessionOf(store, 'w').stopped).toEqual({ by: 'helper-stop', at: expect.any(Number), request: 'Run `npm test`?' })
    expect(sessionOf(store, 'g').stopped).toEqual({ by: 'helper-stop', at: expect.any(Number), request: 'Which folder?' })
    expect(store.get().sessions.every((s) => s.state === 'stopped')).toBe(true)
  })

  it('with nothing working or waiting it still stops the trees and counts none', async () => {
    const { store } = await harness([session({ id: 'a', state: 'idle' })])
    const chat = { stopAll: vi.fn(async () => {}) }
    expect(await stopSessions({ store, chat })).toBe(0)
    expect(chat.stopAll).toHaveBeenCalledOnce()
    expect(sessionOf(store, 'a')).toMatchObject({ state: 'idle' })
  })
})
