import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { claudeSession, project, store as storeOf, task } from '../../tests/store-builders.ts'
import type { Store as StoreData, Task } from '../../shared/model.ts'
import { fileBackend } from '../store/backend.ts'
import { openStore } from '../store/store.ts'
import type { Store } from '../store/store.ts'
import { attentionOf, createAttentionFeed, notifyOf } from './attention.ts'

const dirs: string[] = []
const stores: Store[] = []
afterEach(async () => {
  for (const store of stores.splice(0)) await store.close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

async function openWith(data: StoreData): Promise<Store> {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'cc-attention-'))
  dirs.push(dir)
  const store = await openStore(fileBackend(dir, { log: () => undefined }))
  stores.push(store)
  store.apply((draft) => void Object.assign(draft, data))
  return store
}

const withSessions = (data: StoreData, sessions: StoreData['sessions']): StoreData => ({ ...data, sessions })
const appTask = (id: string, over: Partial<Task> = {}) => task({ projectId: 'playground', status: 'waiting', session: { kind: 'app', appSessionId: id, folder: '/x', prompt: 'p', startedAt: 0 }, ...over })

describe('T20.09 attentionOf', () => {
  it('waiting equals Home\'s header count: a task once, task-less sessions, archived out (AC 1a)', () => {
    const own = claudeSession({ owner: { kind: 'task', taskId: 'tt' }, state: 'waiting', question: 'Run `ls`? (+1 more)', asking: 'permission' })
    const data = withSessions(storeOf([project('playground'), project('old', { closedAt: 1 })], [appTask(own.id, { id: 'tt' }), task({ projectId: 'playground', status: 'waiting' })]), [
      own,
      claudeSession({ owner: { kind: 'project', projectId: 'playground' }, state: 'waiting', asking: 'permission' }),
      claudeSession({ owner: { kind: 'project', projectId: 'old' }, state: 'waiting', asking: 'permission' }),
    ])
    expect(attentionOf(data).waiting).toBe(3)
  })

  it('working is the C-HLP-2 count, working or waiting (AC 4a), and notify the Settings switch', () => {
    const data = withSessions(storeOf([], []), [claudeSession({ state: 'working' }), claudeSession({ state: 'waiting', asking: 'question' }), claudeSession({ state: 'idle' }), claudeSession({ state: 'stopped' })])
    expect(attentionOf(data)).toEqual({ waiting: 1, working: 2, notify: false })
    expect(attentionOf({ ...data, settings: { ...data.settings, notifications: 'on' } }).notify).toBe(true)
  })
})

describe('T20.09 notifyOf', () => {
  const data = withSessions(storeOf([project('playground')], [task({ id: 'tt', title: 'Fix login copy', projectId: 'playground', session: { kind: 'app', appSessionId: 's-app', folder: '/x', prompt: 'p', startedAt: 0 } })]), [
    claudeSession({ id: 's-free', title: 'Tidy notes', owner: { kind: 'project', projectId: 'playground' } }),
  ])

  it('question and finished events become waiting and finished pushes with the title and archived (AC 3)', () => {
    expect(notifyOf({ kind: 'question', taskId: 'tt', askedAt: 1 }, data)).toEqual({ kind: 'waiting', sessionId: 's-app', taskId: 'tt', title: 'Fix login copy', project: 'playground', archived: false })
    expect(notifyOf({ kind: 'finished', sessionId: 's-free', owner: { kind: 'project', projectId: 'playground' }, at: 1 }, data)).toEqual({ kind: 'finished', sessionId: 's-free', title: 'Tidy notes', project: 'playground', archived: false })
    const archived = { ...data, projects: [project('playground', { closedAt: 5 })] }
    expect(notifyOf({ kind: 'finished', sessionId: 's-free', owner: { kind: 'project', projectId: 'playground' }, at: 1 }, archived)?.archived).toBe(true)
  })

  it('a waiting push carries the project name and the question line (the linked session has it, for a task too); a finished push never carries the line (T20.10)', () => {
    const asking = claudeSession({ id: 's-ask', title: 'Tidy notes', owner: { kind: 'project', projectId: 'playground' }, state: 'waiting', asking: 'permission', question: 'Run `ls`?' })
    const own = claudeSession({ id: 's-own', owner: { kind: 'task', taskId: 'tq' }, state: 'waiting', asking: 'question', question: 'Which file?' })
    const withAsk = withSessions(storeOf([project('playground')], [task({ id: 'tq', title: 'Write checklist', projectId: undefined, session: { kind: 'app', appSessionId: 's-own', folder: '/x', prompt: 'p', startedAt: 0 } })]), [asking, own])
    const owner = { kind: 'project', projectId: 'playground' } as const
    expect(notifyOf({ kind: 'question', sessionId: 's-ask', owner, askedAt: 1 }, withAsk)).toEqual({ kind: 'waiting', sessionId: 's-ask', title: 'Tidy notes', project: 'playground', line: 'Run `ls`?', archived: false })
    expect(notifyOf({ kind: 'question', taskId: 'tq', askedAt: 1 }, withAsk)).toEqual({ kind: 'waiting', sessionId: 's-own', taskId: 'tq', title: 'Write checklist', line: 'Which file?', archived: false })
    expect(notifyOf({ kind: 'finished', sessionId: 's-ask', owner, at: 1 }, withAsk)).toEqual({ kind: 'finished', sessionId: 's-ask', title: 'Tidy notes', project: 'playground', archived: false })
  })

  it('an event for a record that is gone pushes nothing', () => {
    expect(notifyOf({ kind: 'question', taskId: 'nope', askedAt: 1 }, data)).toBeUndefined()
    expect(notifyOf({ kind: 'finished', sessionId: 'nope', owner: { kind: 'general' }, at: 1 }, data)).toBeUndefined()
  })
})

describe('T20.09 attention feed', () => {
  it('pushes the numbers at the start and again whenever one changes, and nothing for a change that moves none (AC 1, AC 2)', async () => {
    const waiting = claudeSession({ id: 's-wait', owner: { kind: 'general' }, state: 'idle' })
    const store = await openWith(withSessions(storeOf([], []), [waiting]))
    const pushed: unknown[] = []
    const feed = createAttentionFeed({ store, push: (message) => pushed.push(message) })
    expect(pushed).toEqual([{ cmd: 'attention', waiting: 0, working: 0, notify: false }])
    expect(feed.current()).toEqual({ waiting: 0, working: 0, notify: false })

    store.apply((draft) => void Object.assign(draft.sessions[0], { state: 'waiting', asking: 'permission', question: 'Run `ls`?' }))
    expect(pushed.at(-1)).toEqual({ cmd: 'attention', waiting: 1, working: 1, notify: false })
    const count = pushed.length
    store.apply((draft) => void Object.assign(draft.sessions[0], { title: 'Renamed' }))
    expect(pushed).toHaveLength(count)
    store.apply((draft) => void Object.assign(draft.sessions[0], { state: 'idle', asking: undefined, question: undefined }))
    expect(pushed.at(-1)).toEqual({ cmd: 'attention', waiting: 0, working: 0, notify: false })
    feed.stop()
    store.apply((draft) => void Object.assign(draft.sessions[0], { state: 'working' }))
    expect(pushed.at(-1)).toEqual({ cmd: 'attention', waiting: 0, working: 0, notify: false })
  })

  it('an event is pushed as notify', async () => {
    const store = await openWith(storeOf([], [task({ id: 'tt', title: 'Fix login copy' })]))
    const pushed: unknown[] = []
    const feed = createAttentionFeed({ store, push: (message) => pushed.push(message) })
    feed.event({ kind: 'finished', taskId: 'tt', at: 1 })
    expect(pushed.at(-1)).toEqual({ cmd: 'notify', kind: 'finished', sessionId: 'tt', taskId: 'tt', title: 'Fix login copy', archived: false })
    feed.stop()
  })
})
