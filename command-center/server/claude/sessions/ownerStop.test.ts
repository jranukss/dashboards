import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import type { ChatItem } from '../../../shared/chat.ts'
import type { ClaudeSession, Project, Task } from '../../../shared/model.ts'
import { fakeQuery } from '../../../tests/fixtures/fake-sdk.ts'
import { task as taskOf } from '../../../tests/store-builders.ts'
import { hostEnv } from '../../host/paths.ts'
import type { StoreBackend } from '../../store/backend.ts'
import { NO_HOOKS, runCommand } from '../../store/commands/index.ts'
import { emptyStore, openStore } from '../../store/store.ts'
import type { Store } from '../../store/store.ts'
import { createLiveMap } from '../live.ts'
import { createOwned } from '../owned.ts'
import { createChatManager } from '../sdk/manager.ts'
import type { QueryImpl } from '../sdk/query.ts'
import type { ClaudeSpawner } from '../sdk/spawn.ts'
import { createSessionLock } from './lock.ts'
import { createOwnerStop, withSessions } from './ownerStop.ts'

let home = ''
let folder = ''
const stores: Store[] = []
beforeEach(() => {
  home = mkdtempSync(path.join(os.tmpdir(), 'cc-owner-home-'))
  folder = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), 'cc-owner-cwd-')))
})
afterEach(async () => {
  vi.useRealTimers()
  await Promise.all(stores.splice(0).map((s) => s.close()))
  rmSync(home, { recursive: true, force: true })
  rmSync(folder, { recursive: true, force: true })
})

const session = (over: Partial<ClaudeSession>): ClaudeSession => ({
  id: 'a',
  claudeSessionId: 'claude-a',
  accountId: 'system',
  owner: { kind: 'task', taskId: 't1' },
  cwd: folder,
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

/** Playground (p1) with a task session `a`, a task session `d` that stays idle, and a project session `b`; Other (p2) has a working one, `z`. */
async function harness() {
  const projects = [{ id: 'p1', name: 'Playground', folder, rev: 1 }, { id: 'p2', name: 'Other', folder: path.join(folder, 'other'), rev: 1 }] as Project[]
  const tasks = [
    taskOf({ id: 't1', projectId: 'p1', title: 'Fix it', status: 'pending', session: link('a') }),
    taskOf({ id: 't2', projectId: 'p1', title: 'Idle one', status: 'review', session: link('d') }),
    taskOf({ id: 't3', projectId: 'p2', title: 'Elsewhere', status: 'pending', session: link('z') }),
  ] as Task[]
  const sessions = [
    session({ id: 'a', claudeSessionId: 'claude-a' }),
    session({ id: 'b', claudeSessionId: 'claude-b', owner: { kind: 'project', projectId: 'p1' } }),
    session({ id: 'd', claudeSessionId: 'claude-d', owner: { kind: 'task', taskId: 't2' } }),
    session({ id: 'z', claudeSessionId: 'claude-z', owner: { kind: 'task', taskId: 't3' } }),
  ]
  const backend: StoreBackend = { load: async () => ({ ...emptyStore(), projects, tasks, sessions }), save: async () => {}, watch: () => () => {} }
  const store = await openStore(backend)
  stores.push(store)
  const host = hostEnv({ ...process.env, CC_CLAUDE_HOME: home })
  const items: ChatItem[] = []
  const spawner = { spawn: vi.fn(), stop: vi.fn(async () => true), pid: undefined } as unknown as ClaudeSpawner
  const queryImpl = async (): Promise<QueryImpl> =>
    ((params: { prompt: string | AsyncIterable<SDKUserMessage>; options?: object }) => fakeQuery({ prompt: params.prompt as AsyncIterable<SDKUserMessage>, options: params.options as never })) as unknown as QueryImpl
  const manager = createChatManager({
    store,
    dataDir: path.join(home, 'data'),
    lock: createSessionLock(),
    owned: createOwned({ store, host, startTime: async () => 1 }),
    live: createLiveMap(() => {}),
    host,
    onItem: (_id, item) => items.push(item),
    queryImpl,
    createSpawner: () => spawner,
    locate: () => ({ path: '/fake/claude', found: true }),
  })
  const hooks = withSessions(NO_HOOKS, createOwnerStop({ store, manager: Promise.resolve(manager), log: () => {} }))
  const record = (id: string) => store.get().sessions.find((s) => s.id === id)
  const command = async (type: string, payload: object, expect: object) => {
    const outcome = runCommand(store, { type, payload, expect }, Date.now(), hooks)
    if (outcome.status !== 200) throw new Error(JSON.stringify(outcome.body))
    return { body: outcome.body, failures: await outcome.stops }
  }
  /** a: working (slow turn), b: waiting (permission), d and z as noted above. */
  async function run() {
    await manager.send('a', 'go #scenario:slow')
    await manager.send('b', 'go #scenario:permission')
    await manager.send('z', 'go #scenario:slow')
    await vi.waitFor(() => expect(manager.liveOf('a')).toBeDefined())
    await vi.waitFor(() => expect(manager.prompts('b')).toHaveLength(1))
    await vi.waitFor(() => expect(manager.liveOf('z')).toBeDefined())
  }
  return { store, manager, items, record, command, run, spawner }
}

describe('stopping the sessions an owner has (T15.08)', () => {
  it('AC 1, AC 3: archive stops working and waiting sessions only; prompts are cancelled with C-PERM-15 (archive reason)', async () => {
    const h = await harness()
    await h.run()
    const project = h.store.get().projects[0]!
    const { failures } = await h.command('project.archive', { id: 'p1' }, { rev: project.rev })
    expect(failures).toEqual([])
    expect(h.record('a')).toMatchObject({ state: 'stopped', stopped: { by: 'archive', at: expect.any(Number) } })
    expect(h.record('b')).toMatchObject({ state: 'stopped', stopped: { by: 'archive', at: expect.any(Number) } })
    expect(h.record('b')).not.toHaveProperty('question')
    // The manager already cancelled the prompts with their own receipt (C-PERM-15), so there is no request line to keep.
    expect(h.record('b')!.stopped).not.toHaveProperty('request')
    expect(h.record('d')).not.toHaveProperty('stopped')
    expect(h.manager.isOpen('a')).toBe(false)
    expect(h.manager.isOpen('b')).toBe(false)
    // The idle session was not running: it is left as it is (negative).
    expect(h.record('d')).toMatchObject({ state: 'idle', updatedAt: 1 })
    expect(h.store.get().tasks.find((t) => t.id === 't2')).toMatchObject({ status: 'review' })
    expect(h.store.get().tasks.find((t) => t.id === 't2')!.session).not.toHaveProperty('stopped')
    // Another project's session is untouched (negative).
    expect(h.record('z')).toMatchObject({ state: 'working' })
    expect(h.manager.isOpen('z')).toBe(true)
    const cancelled = h.items.filter((i) => i.kind === 'cancelled')
    expect(cancelled).toEqual([{ kind: 'cancelled', id: expect.any(String), at: expect.any(Number), promptKind: 'permission', reason: 'archive', line: 'Run `npm test`?' }])
    expect(h.manager.prompts('b')).toEqual([])
    await h.manager.close('z')
  })

  it('AC 2: the task of a stopped session is Waiting for you, stopped by the archive, and its next message resumes the session', async () => {
    const h = await harness()
    await h.run()
    await h.command('project.archive', { id: 'p1' }, { rev: h.store.get().projects[0]!.rev })
    const t1 = () => h.store.get().tasks.find((t) => t.id === 't1')!
    expect(t1()).toMatchObject({ status: 'waiting', session: { kind: 'app', appSessionId: 'a', stopped: { by: 'archive', at: expect.any(Number) } } })
    expect(t1().history.at(-1)).toMatchObject({ status: 'waiting', text: 'Stopped when the project was archived' })

    await h.command('project.unarchive', { id: 'p1' }, { rev: h.store.get().projects[0]!.rev })
    expect(await h.manager.send('a', 'go on #scenario:reply')).toEqual({ ok: true })
    await vi.waitFor(() => expect(t1().status).toBe('review'))
    expect(t1().session).not.toHaveProperty('stopped')
    expect(h.record('a')!.claudeSessionId).toBe('claude-a')
    // The next turn removes the reason (T20.02 AC 2d).
    expect(h.record('a')).not.toHaveProperty('stopped')
    await h.manager.close('z')
  })

  it('AC 5: deleting a task stops its session; Undo restores the task and the session link, shown as stopped by you', async () => {
    const h = await harness()
    await h.run()
    const t1 = h.store.get().tasks.find((t) => t.id === 't1')!
    const { body, failures } = await h.command('task.delete', { id: 't1' }, { rev: t1.rev })
    expect(failures).toEqual([])
    expect(h.manager.isOpen('a')).toBe(false)
    expect(h.store.get().sessions.find((s) => s.id === 'a')).toBeUndefined()
    // Another task's session is untouched (negative).
    expect(h.manager.isOpen('z')).toBe(true)

    await h.command('task.undoDelete', { id: (body as { pendingDeleteId: string }).pendingDeleteId }, {})
    const back = h.store.get().tasks.find((t) => t.id === 't1')!
    expect(back).toMatchObject({ status: 'waiting', session: { appSessionId: 'a', stopped: { by: 'you' } } })
    expect(back.history.at(-1)!.text).toBe('Stopped by you')
    expect(h.record('a')).toMatchObject({ state: 'stopped', stopped: { by: 'delete' } })

    expect(await h.manager.send('a', 'go on #scenario:reply')).toEqual({ ok: true })
    await vi.waitFor(() => expect(h.store.get().tasks.find((t) => t.id === 't1')!.status).toBe('review'))
    expect(h.store.get().tasks.find((t) => t.id === 't1')!.session).not.toHaveProperty('stopped')
    await h.manager.close('z')
  })

  it('AC 6: deleting a project stops every session it owns, and the held records come back stopped on Undo', async () => {
    const h = await harness()
    await h.run()
    const { body, failures } = await h.command('project.delete', { id: 'p1' }, { rev: h.store.get().projects[0]!.rev })
    expect(failures).toEqual([])
    expect(h.manager.isOpen('a')).toBe(false)
    expect(h.manager.isOpen('b')).toBe(false)
    expect(h.manager.isOpen('z')).toBe(true)
    const held = h.store.get().pendingDeletes[0]!
    expect(held.sessions!.map((s) => [s.id, s.state])).toEqual([['a', 'stopped'], ['b', 'stopped'], ['d', 'idle']])
    expect(held.tasks!.find((t) => t.id === 't1')).toMatchObject({ status: 'waiting', session: { stopped: { by: 'delete' } } })

    await h.command('project.undoDelete', { id: (body as { pendingDeleteId: string }).pendingDeleteId }, {})
    expect(h.record('a')).toMatchObject({ state: 'stopped' })
    expect(h.store.get().tasks.find((t) => t.id === 't1')!.session).toMatchObject({ appSessionId: 'a', stopped: { by: 'delete' } })
    await h.manager.close('z')
  })

  it('AC 4: archiving a project with nothing running changes no session', async () => {
    const h = await harness()
    const before = h.store.get().sessions.map((s) => ({ ...s }))
    const { failures } = await h.command('project.archive', { id: 'p1' }, { rev: h.store.get().projects[0]!.rev })
    expect(failures).toEqual([])
    expect(h.store.get().sessions).toEqual(before)
    expect(h.items).toEqual([])
  })

  it("AC 7: Claude's transcript files are kept and never changed by Command Center", async () => {
    const h = await harness()
    const own = path.join(home, 'projects', 'x', 'claude-a.jsonl')
    mkdirSync(path.dirname(own), { recursive: true })
    writeFileSync(own, '{"type":"user","message":{"role":"user","content":"hi"}}\n')
    const before = readFileSync(own)
    await h.run()
    const files = readdirSync(home, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name))
    expect(files.length).toBeGreaterThan(1)
    await h.command('project.archive', { id: 'p1' }, { rev: h.store.get().projects[0]!.rev })
    await h.command('task.delete', { id: 't3' }, { rev: h.store.get().tasks.find((t) => t.id === 't3')!.rev })
    for (const file of files) expect(existsSync(file), file).toBe(true)
    expect(readFileSync(own).equals(before)).toBe(true)
  })

  it('a session that cannot be closed is reported and does not fail the command', async () => {
    const h = await harness()
    await h.run()
    vi.spyOn(h.manager, 'close').mockRejectedValueOnce(new Error('boom'))
    const { failures } = await h.command('project.archive', { id: 'p1' }, { rev: h.store.get().projects[0]!.rev })
    expect(failures).toEqual(['boom'])
    await h.manager.close('a')
    await h.manager.close('b')
    await h.manager.close('z')
  })
})
