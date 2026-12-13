import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ClaudeSession, Task } from '../shared/model.ts'
import { STOPPED_TEXT } from '../server/claude/runs.ts'
import type { StoreBackend } from '../server/store/backend.ts'
import { emptyStore, openStore } from '../server/store/store.ts'
import type { Store } from '../server/store/store.ts'
import { task as taskOf } from '../tests/store-builders.ts'
import { sweepAtStart } from './sweep.ts'

const stores: Store[] = []
afterEach(async () => {
  await Promise.all(stores.splice(0).map((s) => s.close()))
})

const session = (over: Partial<ClaudeSession>): ClaudeSession => ({
  id: 'a',
  claudeSessionId: 'claude-a',
  accountId: 'system',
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
  const backend: StoreBackend = { load: async () => ({ ...emptyStore(), tasks, sessions }), save: async () => {}, watch: () => () => {} }
  const store = await openStore(backend)
  stores.push(store)
  return store
}
const sessionOf = (store: Store, id: string) => store.get().sessions.find((s) => s.id === id)!
const taskIn = (store: Store, id: string) => store.get().tasks.find((t) => t.id === id)!

/** Processes: `alive` pids with the start times the system reports for them. */
const system = (started: Record<number, number>) => ({
  alive: (pid: number) => pid in started,
  startTime: async (pid: number) => started[pid],
  killTree: vi.fn(async (_pid: number) => true),
})

describe('T20.02 sweep at helper start', () => {
  it('matching live pids are stopped; only working or waiting sessions are marked stopped; tasks go to Waiting with C-HLP-11 and no question; idle ones keep their status (AC 2, AC 2a)', async () => {
    const store = await harness(
      [
        session({ id: 'a', owner: { kind: 'task', taskId: 't1' }, state: 'working', pid: 11, pidStartedAt: 1000 }),
        session({ id: 'b', owner: { kind: 'project', projectId: 'p1' }, state: 'waiting', question: 'Run npm test?', pid: 22, pidStartedAt: 2000 }),
        session({ id: 'c', owner: { kind: 'task', taskId: 't2' }, state: 'idle', pid: 33, pidStartedAt: 3000 }),
        session({ id: 'd', state: 'stopped' }),
      ],
      [
        taskOf({ id: 't1', projectId: 'p1', title: 'Fix it', status: 'progress', session: { ...link('a'), question: 'old', askedAt: 5 } }),
        taskOf({ id: 't2', projectId: 'p1', title: 'Done reviewing', status: 'review', session: link('c') }),
      ],
    )
    const sys = system({ 11: 1000, 22: 2000, 33: 3000 })

    const result = await sweepAtStart({ store, ...sys })

    expect(sys.killTree.mock.calls.map((c) => c[0]).sort()).toEqual([11, 22, 33])
    expect(result).toEqual({ killed: 3, stopped: 2 })
    // Working and waiting: stopped, no pending question, no pid.
    expect(sessionOf(store, 'a')).toMatchObject({ state: 'stopped' })
    expect(sessionOf(store, 'b')).toMatchObject({ state: 'stopped' })
    expect(sessionOf(store, 'b')).not.toHaveProperty('question')
    for (const id of ['a', 'b', 'c']) expect(sessionOf(store, id)).not.toHaveProperty('pid')
    // The task goes to Waiting for you with the helper-restarted reason; its question is dropped.
    const t1 = taskIn(store, 't1')
    expect(t1.status).toBe('waiting')
    expect(t1.session).toMatchObject({ stopped: { by: 'helper-restart' } })
    expect(t1.session).not.toHaveProperty('question')
    expect(t1.history.at(-1)).toMatchObject({ status: 'waiting', text: STOPPED_TEXT['helper-restart'] })
    expect(STOPPED_TEXT['helper-restart']).toBe('Stopped because the background helper restarted')
    // Idle: nothing but the stale pid changes.
    expect(sessionOf(store, 'c').state).toBe('idle')
    expect(taskIn(store, 't2')).toMatchObject({ status: 'review' })
    expect(taskIn(store, 't2').session).not.toHaveProperty('stopped')
    expect(taskIn(store, 't2').history.some((h) => h.text === STOPPED_TEXT['helper-restart'])).toBe(false)
    // A session that was already stopped stays as it was.
    expect(sessionOf(store, 'd').state).toBe('stopped')
  })

  it('project and general sessions get stopped.by helper-restart; the question of a waiting session becomes stopped.request; a working one has none (AC 2b, AC 2c)', async () => {
    const store = await harness([
      session({ id: 'p', owner: { kind: 'project', projectId: 'p1' }, state: 'working' }),
      session({ id: 'g', owner: { kind: 'general' }, state: 'waiting', question: 'Run `npm test`?' }),
      session({ id: 'i', state: 'idle' }),
    ])

    await sweepAtStart({ store, ...system({}) })

    expect(sessionOf(store, 'p').stopped).toEqual({ by: 'helper-restart', at: expect.any(Number) })
    expect(sessionOf(store, 'p').stopped).not.toHaveProperty('request')
    expect(sessionOf(store, 'g').stopped).toEqual({ by: 'helper-restart', at: expect.any(Number), request: 'Run `npm test`?' })
    expect(sessionOf(store, 'g')).not.toHaveProperty('question')
    expect(sessionOf(store, 'i')).not.toHaveProperty('stopped')
  })

  it('a reused pid is left alone (AC 4)', async () => {
    const store = await harness([session({ id: 'a', state: 'working', pid: 44, pidStartedAt: 1000 })])
    // The system now has a process 44 that started an hour later: another program.
    const sys = system({ 44: 1000 + 3_600_000 })

    const result = await sweepAtStart({ store, ...sys })

    expect(sys.killTree).not.toHaveBeenCalled()
    expect(result.killed).toBe(0)
    // The session still lost its pid, and it is stopped: nothing runs it any more.
    expect(sessionOf(store, 'a')).toMatchObject({ state: 'stopped' })
    expect(sessionOf(store, 'a')).not.toHaveProperty('pid')
  })

  it('a dead pid just loses the pid, and a working session whose process is gone is still stopped (AC 2)', async () => {
    const store = await harness([session({ id: 'a', state: 'working', pid: 55, pidStartedAt: 1000 }), session({ id: 'b', state: 'idle', pid: 66, pidStartedAt: 1000 })])
    const sys = system({})

    await sweepAtStart({ store, ...sys })

    expect(sys.killTree).not.toHaveBeenCalled()
    expect(sessionOf(store, 'a').state).toBe('stopped')
    expect(sessionOf(store, 'b').state).toBe('idle')
    expect(sessionOf(store, 'a')).not.toHaveProperty('pid')
    expect(sessionOf(store, 'b')).not.toHaveProperty('pid')
  })

  it('does nothing when no session is working or waiting', async () => {
    const store = await harness([session({ id: 'a', state: 'idle' })])
    const before = store.rev()
    expect(await sweepAtStart({ store, ...system({}) })).toEqual({ killed: 0, stopped: 0 })
    expect(store.rev()).toBe(before)
  })
})
