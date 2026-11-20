import { describe, expect, it } from 'vitest'
import { project, store as storeData, task } from '../../tests/store-builders.ts'
import type { Task } from '../../shared/model.ts'
import { openStore } from '../store/store.ts'
import type { Store } from '../store/store.ts'
import type { StoreBackend } from '../store/backend.ts'
import { writeTransitions } from './taskWrite.ts'
import type { Transition } from './taskWrite.ts'

async function open(tasks: Task[], archived = false): Promise<Store> {
  const data = storeData([project('p', archived ? { closedAt: 5 } : {})], tasks)
  const backend: StoreBackend = { load: async () => data, save: async () => {}, watch: () => () => {} }
  return openStore(backend)
}

const linked = (id: string, over: Partial<Task> = {}): Task => task({ id, projectId: 'p', status: 'progress', session: { kind: 'app', folder: '/w', prompt: 'p', startedAt: 1, appSessionId: `s-${id}` }, ...over })
const change = (taskId: string, over: Partial<Transition> = {}): Transition => ({ taskId, appSessionId: `s-${taskId}`, from: 'progress', derived: { status: 'review', finalText: 'Done.' }, lastActivityAt: 90, ...over })
const find = (store: Store, id: string) => store.get().tasks.find((t) => t.id === id)!

describe('writeTransitions: one write path', () => {
  it('one write path: top of lane, history, events', async () => {
    const store = await open([linked('a'), linked('other', { status: 'review', order: 5 })])
    const events = writeTransitions(store, [change('a')], 100)
    const a = find(store, 'a')
    expect(a.status).toBe('review')
    expect(a.order).toBeLessThan(5)
    expect(a.history.at(-1)).toEqual({ at: 100, status: 'review', text: 'Moved to In review by Claude' })
    expect(a.session).toMatchObject({ finalText: 'Done.', lastActivityAt: 90 })
    expect(events).toEqual([{ kind: 'finished', taskId: 'a', at: 100 }])
    await store.close()
  })

  it('a question is kept with when it was asked, and raises one question event', async () => {
    const store = await open([linked('a')])
    const events = writeTransitions(store, [change('a', { derived: { status: 'waiting', question: 'Run `npm test`?' } })], 100)
    expect(find(store, 'a').session).toMatchObject({ question: 'Run `npm test`?', askedAt: 100 })
    expect(events).toEqual([{ kind: 'question', taskId: 'a', askedAt: 100 }])
    await store.close()
  })

  it('a transition may say whether it is an ask or a finish, whatever the lane did', async () => {
    const store = await open([linked('a', { status: 'waiting', session: { kind: 'app', folder: '/w', prompt: 'p', startedAt: 1, appSessionId: 's-a', question: 'First?' } })])
    expect(writeTransitions(store, [change('a', { from: 'waiting', derived: { status: 'waiting', question: 'Second?' }, asked: false })], 100)).toEqual([])
    expect(find(store, 'a').session?.question).toBe('Second?')
    expect(writeTransitions(store, [change('a', { from: 'waiting', derived: { status: 'waiting', question: 'Third?' }, asked: true })], 101)).toEqual([{ kind: 'question', taskId: 'a', askedAt: 101 }])
    await store.close()
  })

  it('a task Juan moved since is not overwritten (negative)', async () => {
    const store = await open([linked('a', { status: 'pending' })])
    expect(writeTransitions(store, [change('a')], 100)).toEqual([])
    expect(find(store, 'a').status).toBe('pending')
    await store.close()
  })

  it('a task whose session changed since is not written (negative)', async () => {
    const store = await open([linked('a')])
    expect(writeTransitions(store, [change('a', { appSessionId: 'another' })], 100)).toEqual([])
    expect(find(store, 'a').status).toBe('progress')
    await store.close()
  })

  it('Archived projects: the card moves, no event (Q-039)', async () => {
    const store = await open([linked('a')], true)
    expect(writeTransitions(store, [change('a')], 100)).toEqual([])
    expect(find(store, 'a').status).toBe('review')
    await store.close()
  })
})
