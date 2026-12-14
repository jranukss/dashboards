import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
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
import { emptyStore, openStore } from '../../store/store.ts'
import type { Store } from '../../store/store.ts'
import { createLiveMap } from '../live.ts'
import { createOwned } from '../owned.ts'
import type { PtyManager } from '../pty/manager.ts'
import { createChatManager } from '../sdk/manager.ts'
import type { ChatManager } from '../sdk/manager.ts'
import type { QueryImpl } from '../sdk/query.ts'
import type { ClaudeSpawner } from '../sdk/spawn.ts'
import { createSessionLock } from './lock.ts'
import type { SessionLock } from './lock.ts'
import { createSwitcher, SWITCH_WAIT_MS } from './switch.ts'

let home = ''
let folder = ''
const stores: Store[] = []
beforeEach(() => {
  home = mkdtempSync(path.join(os.tmpdir(), 'cc-switch-home-'))
  folder = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), 'cc-switch-cwd-')))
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

/** What the terminal manager does that the switch relies on: it holds the lock while it runs, and its end marks the session stopped (T17.03). */
function fakeTerminals(store: Store, lock: SessionLock) {
  const running = new Set<string>()
  const opened: [string, number, number][] = []
  const ptys = {
    isOpen: (id: string) => running.has(id),
    open: vi.fn(async (id: string, cols: number, rows: number) => {
      const record = store.get().sessions.find((s) => s.id === id)!
      const taken = lock.acquire(record.claudeSessionId, 'terminal')
      if (!taken.ok) return { ok: false as const, status: 409 as const, error: taken.reason, reason: taken.reason }
      running.add(id)
      opened.push([id, cols, rows])
      return { ok: true as const }
    }),
    close: vi.fn(async (id: string) => {
      if (!running.delete(id)) return
      const record = store.get().sessions.find((s) => s.id === id)!
      lock.release(record.claudeSessionId, 'terminal')
      store.apply((draft) => {
        draft.sessions.find((s) => s.id === id)!.state = 'stopped'
      })
    }),
  }
  return { ptys, opened, running }
}

/** Playground (p1, or archived Old p2) with a task session `a` for task t1, a project session `b`, a general conversation `g` and one in the archived project `o`. */
async function harness(over: { sessions?: Partial<ClaudeSession>[]; manager?: Partial<ChatManager> } = {}) {
  const projects = [
    { id: 'p1', name: 'Playground', folder, rev: 1 },
    { id: 'p2', name: 'Old', folder, rev: 1, closedAt: 5 },
  ] as Project[]
  const tasks = [taskOf({ id: 't1', projectId: 'p1', title: 'Fix it', status: 'progress', session: link('a') })] as Task[]
  const sessions = [
    session({ id: 'a', claudeSessionId: 'claude-a', ...over.sessions?.[0] }),
    session({ id: 'b', claudeSessionId: 'claude-b', owner: { kind: 'project', projectId: 'p1' } }),
    session({ id: 'g', claudeSessionId: 'claude-g', owner: { kind: 'general' }, readOnly: true }),
    session({ id: 'o', claudeSessionId: 'claude-o', owner: { kind: 'project', projectId: 'p2' } }),
  ]
  const backend: StoreBackend = { load: async () => ({ ...emptyStore(), projects, tasks, sessions }), save: async () => {}, watch: () => () => {} }
  const store = await openStore(backend)
  stores.push(store)
  const host = hostEnv({ ...process.env, CC_CLAUDE_HOME: home })
  const lock = createSessionLock()
  const items: ChatItem[] = []
  const spawner = { spawn: vi.fn(), stop: vi.fn(async () => true), pid: undefined } as unknown as ClaudeSpawner
  const queryImpl = async (): Promise<QueryImpl> =>
    ((params: { prompt: string | AsyncIterable<SDKUserMessage>; options?: object }) => fakeQuery({ prompt: params.prompt as AsyncIterable<SDKUserMessage>, options: params.options as never })) as unknown as QueryImpl
  const real = createChatManager({
    store,
    dataDir: path.join(home, 'data'),
    lock,
    owned: createOwned({ store, host, startTime: async () => 1 }),
    live: createLiveMap(() => {}),
    host,
    onItem: (_id, item) => items.push(item),
    queryImpl,
    createSpawner: () => spawner,
    locate: () => ({ path: '/fake/claude', found: true }),
  })
  const chat = Object.assign(Object.create(real) as ChatManager, over.manager)
  const terminals = fakeTerminals(store, lock)
  const killTree = vi.fn<(pid: number) => Promise<boolean>>(async () => true)
  const switcher = createSwitcher({ store, lock, chat, terminals: terminals.ptys as unknown as PtyManager, host, killTree })
  const record = (id = 'a') => store.get().sessions.find((s) => s.id === id)!
  const task = () => store.get().tasks.find((t) => t.id === 't1')!
  return { store, lock, real, chat, items, record, task, switcher, killTree, ...terminals }
}

describe('switching a session between the chat and the terminal (T17.04)', () => {
  it('idle switches at once, with no confirm: the chat process exits, the terminal starts on the same conversation and the view is saved (AC 1)', async () => {
    const h = await harness()
    await h.real.open('a')
    expect(h.lock.holder('claude-a')).toBe('chat')

    expect(await h.switcher.switchView('a', 'terminal')).toEqual({ ok: true, view: 'terminal' })
    expect(h.real.isOpen('a')).toBe(false)
    expect(h.opened).toEqual([['a', 80, 24]])
    expect(h.lock.holder('claude-a')).toBe('terminal')
    expect(h.record()).toMatchObject({ view: 'terminal', state: 'idle', claudeSessionId: 'claude-a' })
    // The exit of the chat marked the session stopped; the switch is not a stop.
    expect(h.record()).not.toHaveProperty('stopped')

    // And back: the terminal ends, the chat opens on the same id.
    expect(await h.switcher.switchView('a', 'chat')).toEqual({ ok: true, view: 'chat' })
    expect(h.running.size).toBe(0)
    expect(h.real.isOpen('a')).toBe(true)
    expect(h.lock.holder('claude-a')).toBe('chat')
    expect(h.record()).toMatchObject({ view: 'chat', state: 'idle', claudeSessionId: 'claude-a' })
    await h.real.close('a')
  })

  it('the view it is already in changes nothing, and an unknown session is 404', async () => {
    const h = await harness()
    expect(await h.switcher.switchView('a', 'chat')).toEqual({ ok: true, view: 'chat' })
    expect(h.ptys.open).not.toHaveBeenCalled()
    expect(await h.switcher.switchView('nope', 'chat')).toMatchObject({ ok: false, status: 404 })
  })

  it('needsConfirm while a turn works or a request waits, and nothing changes until it is forced (AC 3, AC 5)', async () => {
    const h = await harness()
    await h.real.send('a', 'go #scenario:slow')
    await vi.waitFor(() => expect(h.real.liveOf('a')).toBeDefined())
    expect(await h.switcher.switchView('a', 'terminal')).toEqual({ ok: false, needsConfirm: true, reason: 'working', queued: 0 })
    // Cancel changes nothing: the turn still runs in the chat (negative).
    expect(h.real.liveOf('a')).toBeDefined()
    expect(h.real.isOpen('a')).toBe(true)
    expect(h.record()).toMatchObject({ view: 'chat', state: 'working' })
    expect(h.ptys.open).not.toHaveBeenCalled()

    await h.real.send('b', 'go #scenario:permission')
    await vi.waitFor(() => expect(h.real.prompts('b')).toHaveLength(1))
    expect(await h.switcher.switchView('b', 'terminal')).toEqual({ ok: false, needsConfirm: true, reason: 'waiting', queued: 0 })
    expect(h.real.prompts('b')).toHaveLength(1)

    // Confirmed: the request is cancelled with its own reason (C-PERM-14), not answered or withdrawn.
    expect(await h.switcher.switchView('b', 'terminal', { force: true })).toEqual({ ok: true, view: 'terminal' })
    expect(h.items.filter((i) => i.kind === 'cancelled')).toEqual([{ kind: 'cancelled', id: expect.any(String), at: expect.any(Number), promptKind: 'permission', reason: 'switch', line: 'Run `npm test`?' }])
    expect(h.real.prompts('b')).toEqual([])
    expect(h.real.isOpen('b')).toBe(false)
    await h.real.close('a')
  })

  it('force never writes Stopped by you, never moves the task and never changes its status (AC 4)', async () => {
    const h = await harness()
    await h.real.send('a', 'go #scenario:slow')
    await vi.waitFor(() => expect(h.real.liveOf('a')).toBeDefined())
    await vi.waitFor(() => expect(h.task().status).toBe('progress'))
    const before = structuredClone(h.task())

    expect(await h.switcher.switchView('a', 'terminal', { force: true })).toEqual({ ok: true, view: 'terminal' })
    expect(h.real.liveOf('a')).toBeUndefined()
    expect(h.record()).toMatchObject({ view: 'terminal', state: 'idle' })
    expect(h.record()).not.toHaveProperty('stopped')
    expect(h.task()).toEqual(before)
    expect(h.task().session).not.toHaveProperty('stopped')
    expect(h.task().history).toEqual(before.history)
  })

  it('a terminal turn needs the confirm too, and leaving the terminal closes it (AC 3)', async () => {
    const h = await harness({ sessions: [{ view: 'terminal' }] })
    await h.ptys.open('a', 80, 24)
    h.store.apply((draft) => {
      draft.sessions.find((s) => s.id === 'a')!.state = 'working'
    })
    expect(await h.switcher.switchView('a', 'chat')).toEqual({ ok: false, needsConfirm: true, reason: 'working', queued: 0 })
    expect(h.ptys.close).not.toHaveBeenCalled()

    expect(await h.switcher.switchView('a', 'chat', { force: true })).toEqual({ ok: true, view: 'chat' })
    expect(h.ptys.close).toHaveBeenCalledWith('a')
    expect(h.real.isOpen('a')).toBe(true)
    expect(h.record()).toMatchObject({ view: 'chat', state: 'idle' })
    await h.real.close('a')
  })

  it('a terminal that shows a state but is not running needs no confirm', async () => {
    const h = await harness({ sessions: [{ view: 'terminal', state: 'working' }] })
    expect(await h.switcher.switchView('a', 'chat')).toEqual({ ok: true, view: 'chat' })
    await h.real.close('a')
  })

  it('an old process that does not leave in 5 s is killed with its tree before the new one starts, and the lock proves it (AC 6)', async () => {
    vi.useFakeTimers()
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    const h = await harness({ sessions: [{ pid: 4242 }] })
    h.lock.acquire('claude-a', 'chat')
    const order: string[] = []
    const stubborn = Object.assign(Object.create(h.real) as ChatManager, {
      isOpen: () => true,
      prompts: () => [],
      liveOf: () => undefined,
      items: () => [],
      close: vi.fn(() => held),
    })
    h.killTree.mockImplementation(async (pid: number) => {
      order.push(`kill ${pid}`)
      h.lock.release('claude-a', 'chat')
      release()
      return true
    })
    h.ptys.open.mockImplementation(async () => {
      order.push('start')
      expect(h.lock.holder('claude-a')).toBeUndefined()
      return { ok: true as const }
    })
    const switcher = createSwitcher({ store: h.store, lock: h.lock, chat: stubborn, terminals: h.ptys as unknown as PtyManager, host: hostEnv({ ...process.env, CC_CLAUDE_HOME: home }), killTree: h.killTree })

    const done = switcher.switchView('a', 'terminal')
    await vi.advanceTimersByTimeAsync(SWITCH_WAIT_MS - 1)
    expect(h.killTree).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(2)
    expect(await done).toEqual({ ok: true, view: 'terminal' })
    expect(order).toEqual(['kill 4242', 'start'])
  })

  it('when the lock is still held after the kill, the switch fails and the new view never starts (AC 6, negative)', async () => {
    vi.useFakeTimers()
    const h = await harness({ sessions: [{ pid: 4242 }] })
    h.lock.acquire('claude-a', 'chat')
    const stuck = Object.assign(Object.create(h.real) as ChatManager, { isOpen: () => true, prompts: () => [], liveOf: () => undefined, items: () => [], close: vi.fn(() => new Promise<void>(() => {})) })
    const switcher = createSwitcher({ store: h.store, lock: h.lock, chat: stuck, terminals: h.ptys as unknown as PtyManager, host: hostEnv({ ...process.env, CC_CLAUDE_HOME: home }), killTree: h.killTree })

    const done = switcher.switchView('a', 'terminal')
    await vi.advanceTimersByTimeAsync(SWITCH_WAIT_MS + 3000)
    expect(await done).toMatchObject({ ok: false, status: 500, reason: 'the chat did not stop' })
    expect(h.killTree).toHaveBeenCalledWith(4242, expect.anything())
    expect(h.ptys.open).not.toHaveBeenCalled()
    expect(h.record()).toMatchObject({ view: 'chat', state: 'idle' })
  })

  it('a start failure stays in the old view, idle, and says why (AC 8)', async () => {
    const h = await harness()
    await h.real.send('a', 'go #scenario:slow')
    await vi.waitFor(() => expect(h.real.liveOf('a')).toBeDefined())
    h.ptys.open.mockResolvedValueOnce({ ok: false as const, status: 422 as never, error: "Couldn't start Claude: Claude Code isn't installed on this machine", reason: "Claude Code isn't installed on this machine" })

    const failed = await h.switcher.switchView('a', 'terminal', { force: true })
    expect(failed).toMatchObject({ ok: false, status: 500, reason: "Claude Code isn't installed on this machine" })
    expect(h.record()).toMatchObject({ view: 'chat', state: 'idle' })
    expect(h.record()).not.toHaveProperty('stopped')
    expect(h.lock.holder('claude-a')).toBeUndefined()
    // The next message continues in the chat.
    expect(await h.real.send('a', 'again #scenario:reply')).toEqual({ ok: true })
    await h.real.close('a')

    // The other way: a chat that cannot start leaves the terminal view, idle.
    const t = await harness({ sessions: [{ view: 'terminal' }], manager: { open: async () => ({ ok: false, status: 422, error: 'x', reason: 'Playground\'s folder isn\'t on this machine any more' }) } })
    await t.ptys.open('a', 80, 24)
    expect(await t.switcher.switchView('a', 'chat')).toMatchObject({ ok: false, reason: "Playground's folder isn't on this machine any more" })
    expect(t.record()).toMatchObject({ view: 'terminal', state: 'idle' })
  })

  it('an archived project cannot switch, a general conversation can and stays read-only (AC 9)', async () => {
    const h = await harness()
    expect(await h.switcher.switchView('o', 'terminal')).toMatchObject({ ok: false, status: 409, error: 'This project is archived. Unarchive it to switch.' })
    expect(h.record('o').view).toBe('chat')
    expect(await h.switcher.switchView('g', 'terminal')).toEqual({ ok: true, view: 'terminal' })
    expect(h.record('g')).toMatchObject({ view: 'terminal', readOnly: true })
  })

  it('the confirm says how many queued messages will pause, and none when there are none (AC 13)', async () => {
    const h = await harness()
    await h.real.send('a', 'go #scenario:slow')
    await vi.waitFor(() => expect(h.real.liveOf('a')).toBeDefined())
    expect(await h.switcher.switchView('a', 'terminal')).toMatchObject({ needsConfirm: true, queued: 0 })
    await h.real.send('a', 'first later')
    await h.real.send('a', 'second later')
    expect(await h.switcher.switchView('a', 'terminal')).toEqual({ ok: false, needsConfirm: true, reason: 'working', queued: 2 })
    await h.real.close('a')
  })

  it('Stop and switch pauses the queue: the messages are listed as paused and Claude never got them (AC 14)', async () => {
    const h = await harness()
    await h.real.send('a', 'go #scenario:slow')
    await vi.waitFor(() => expect(h.real.liveOf('a')).toBeDefined())
    await h.real.send('a', 'later one')

    expect(await h.switcher.switchView('a', 'terminal', { force: true })).toEqual({ ok: true, view: 'terminal' })
    expect(h.real.paused('a')).toEqual([expect.objectContaining({ kind: 'you', text: 'later one', paused: true })])

    // Back in the chat: still paused, and no turn started for it.
    expect(await h.switcher.switchView('a', 'chat')).toEqual({ ok: true, view: 'chat' })
    expect(h.real.paused('a')).toEqual([expect.objectContaining({ text: 'later one', paused: true })])
    expect(h.real.liveOf('a')).toBeUndefined()
    // The only turn the fake SDK ran was the first message's; "later one" was never delivered as a running turn.
    const delivered = h.items.filter((i) => i.kind === 'you' && !i.queued && !i.paused).map((i) => (i as { text: string }).text)
    expect(delivered).toEqual(['go #scenario:slow'])
    await h.real.close('a')
  })

  it('a terminal turn never touches the paused list: nothing in the switch sends, sends a paused message or resumes (AC 15)', async () => {
    const h = await harness()
    const send = vi.spyOn(h.real, 'send')
    const sendPaused = vi.spyOn(h.real, 'sendPaused')
    const resume = vi.spyOn(h.real, 'resume')
    await h.real.send('a', 'go #scenario:slow')
    await vi.waitFor(() => expect(h.real.liveOf('a')).toBeDefined())
    await h.real.send('a', 'held back')
    send.mockClear()
    await h.switcher.switchView('a', 'terminal', { force: true })

    // Juan types a turn in the terminal: the hooks mark the session working, then idle (T17.03).
    h.store.apply((draft) => {
      draft.sessions.find((s) => s.id === 'a')!.state = 'working'
    })
    await h.switcher.switchView('a', 'chat', { force: true })
    await h.switcher.switchView('a', 'terminal')
    await h.switcher.switchView('a', 'chat')

    expect(send).not.toHaveBeenCalled()
    expect(sendPaused).not.toHaveBeenCalled()
    expect(resume).not.toHaveBeenCalled()
    expect(h.real.paused('a')).toEqual([expect.objectContaining({ text: 'held back', paused: true })])
    await h.real.close('a')
  })

  it('two switches at once run one after the other and never leave two owners', async () => {
    const h = await harness()
    await h.real.open('a')
    const [first, second] = await Promise.all([h.switcher.switchView('a', 'terminal'), h.switcher.switchView('a', 'chat')])
    expect(first).toEqual({ ok: true, view: 'terminal' })
    expect(second).toEqual({ ok: true, view: 'chat' })
    expect(h.lock.holder('claude-a')).toBe('chat')
    expect(h.running.size).toBe(0)
    await h.real.close('a')
  })

  describe('the record of a forced switch (T17.07, BUG-117)', () => {
    it('a forced switch records a mark with at, until, from, to (AC 1, AC 4)', async () => {
      const h = await harness()
      await h.real.send('a', 'go #scenario:slow')
      await vi.waitFor(() => expect(h.real.liveOf('a')).toBeDefined())
      const before = Date.now()
      await h.switcher.switchView('a', 'terminal', { force: true })
      expect(h.record().switches).toEqual([{ at: expect.any(Number), until: expect.any(Number), from: 'chat', to: 'terminal' }])
      const [mark] = h.record().switches!
      expect(mark!.at).toBeGreaterThanOrEqual(before)
      expect(mark!.until).toBeGreaterThanOrEqual(mark!.at)

      // A terminal turn stopped by the switch is marked too, with no requests.
      h.store.apply((draft) => {
        draft.sessions.find((s) => s.id === 'a')!.state = 'working'
      })
      await h.switcher.switchView('a', 'chat', { force: true })
      expect(h.record().switches?.[1]).toMatchObject({ from: 'terminal', to: 'chat' })
      expect(h.record().switches?.[1]).not.toHaveProperty('cancelled')
      await h.real.close('a')
    })

    it('a forced switch while waiting records the pending prompts as cancelled (AC 2)', async () => {
      const h = await harness()
      await h.real.send('b', 'go #scenario:permission')
      await vi.waitFor(() => expect(h.real.prompts('b')).toHaveLength(1))
      const asked = h.real.prompts('b')[0]!
      await h.switcher.switchView('b', 'terminal', { force: true })
      expect(h.record('b').switches).toEqual([{ at: expect.any(Number), until: expect.any(Number), from: 'chat', to: 'terminal', cancelled: [{ promptKind: 'permission', line: 'Run `npm test`?', at: asked.at }] }])
    })

    it('an idle switch records no mark (AC 6)', async () => {
      const h = await harness()
      await h.real.open('a')
      await h.switcher.switchView('a', 'terminal')
      await h.switcher.switchView('a', 'chat')
      expect(h.record()).not.toHaveProperty('switches')
      await h.real.close('a')
    })

    it('the mark is written on the start-failure path too', async () => {
      const h = await harness()
      await h.real.send('a', 'go #scenario:slow')
      await vi.waitFor(() => expect(h.real.liveOf('a')).toBeDefined())
      h.ptys.open.mockResolvedValueOnce({ ok: false as const, status: 422 as never, error: 'x', reason: 'nope' })
      expect(await h.switcher.switchView('a', 'terminal', { force: true })).toMatchObject({ ok: false })
      expect(h.record().switches).toEqual([expect.objectContaining({ from: 'chat', to: 'terminal' })])
    })

    it('keeps the last 20 marks (AC 8)', async () => {
      const old = Array.from({ length: 20 }, (_, i) => ({ at: i, until: i, from: 'chat' as const, to: 'terminal' as const }))
      const h = await harness({ sessions: [{ switches: old }] })
      await h.real.send('a', 'go #scenario:slow')
      await vi.waitFor(() => expect(h.real.liveOf('a')).toBeDefined())
      await h.switcher.switchView('a', 'terminal', { force: true })
      const kept = h.record().switches!
      expect(kept).toHaveLength(20)
      expect(kept[0]!.at).toBe(1)
      expect(kept[19]!.at).toBeGreaterThan(19)
    })

    it('never writes stopped or moves the task', async () => {
      const h = await harness()
      await h.real.send('a', 'go #scenario:slow')
      await vi.waitFor(() => expect(h.real.liveOf('a')).toBeDefined())
      await vi.waitFor(() => expect(h.task().status).toBe('progress'))
      await h.switcher.switchView('a', 'terminal', { force: true })
      expect(h.record()).not.toHaveProperty('stopped')
      expect(h.record().state).toBe('idle')
      expect(h.task().status).toBe('progress')
    })
  })
})

describe('switches of one session run one after the other (T17.09)', () => {
  /** A terminal start that finishes only when `release` is called. */
  function slowOpen(h: Awaited<ReturnType<typeof harness>>) {
    const real = h.ptys.open.getMockImplementation()!
    let release = () => {}
    const gate = new Promise<void>((resolve) => (release = resolve))
    h.ptys.open.mockImplementationOnce(async (...args: Parameters<typeof real>) => {
      await gate
      return real(...args)
    })
    return release
  }

  it('a second switch of one session waits for the first: open(terminal), close(terminal), open(chat) (AC 2)', async () => {
    const h = await harness()
    await h.real.open('a')
    const release = slowOpen(h)
    const calls: string[] = []
    h.ptys.close.mockImplementationOnce(async (id: string) => {
      calls.push('close(terminal)')
      h.running.delete(id)
      h.lock.release('claude-a', 'terminal')
    })
    const first = h.switcher.switchView('a', 'terminal')
    const second = h.switcher.switchView('a', 'chat')
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(h.ptys.close).not.toHaveBeenCalled()
    calls.push('open(terminal)')
    release()
    expect(await first).toEqual({ ok: true, view: 'terminal' })
    expect(await second).toEqual({ ok: true, view: 'chat' })
    expect(calls).toEqual(['open(terminal)', 'close(terminal)'])
    expect(h.lock.holder('claude-a')).toBe('chat')
    expect(h.record().view).toBe('chat')
    await h.real.close('a')
  })

  it('a failed switch does not stall the next, and the failure goes to its own caller (AC 3)', async () => {
    const h = await harness()
    await h.real.open('a')
    h.ptys.open.mockResolvedValueOnce({ ok: false as const, status: 422 as never, error: 'x', reason: 'nope' })
    const first = h.switcher.switchView('a', 'terminal')
    const second = h.switcher.switchView('a', 'terminal')
    expect(await first).toMatchObject({ ok: false, status: 500 })
    expect(await second).toEqual({ ok: true, view: 'terminal' })
  })

  it('two sessions switch at the same time (AC 4)', async () => {
    const h = await harness()
    const release = slowOpen(h)
    const real = h.ptys.open.getMockImplementation()!
    let release2 = () => {}
    const gate2 = new Promise<void>((resolve) => (release2 = resolve))
    h.ptys.open.mockImplementationOnce(async (...args: Parameters<typeof real>) => {
      await gate2
      return real(...args)
    })
    const a = h.switcher.switchView('a', 'terminal')
    const b = h.switcher.switchView('b', 'terminal')
    await vi.waitFor(() => expect(h.ptys.open).toHaveBeenCalledTimes(2))
    release()
    release2()
    expect(await a).toEqual({ ok: true, view: 'terminal' })
    expect(await b).toEqual({ ok: true, view: 'terminal' })
  })

  it('the same view after the queue is a no-op: no new process (AC 5)', async () => {
    const h = await harness()
    await h.real.open('a')
    const first = h.switcher.switchView('a', 'terminal')
    const second = h.switcher.switchView('a', 'terminal')
    expect(await first).toEqual({ ok: true, view: 'terminal' })
    expect(await second).toEqual({ ok: true, view: 'terminal' })
    expect(h.ptys.open).toHaveBeenCalledTimes(1)
  })

  it('settled resolves at once when no switch runs', async () => {
    const h = await harness()
    await expect(h.switcher.settled('a')).resolves.toBeUndefined()
  })

  it('settled waits for the running switch and the ones queued behind it, and for another session it does not wait', async () => {
    const h = await harness()
    await h.real.open('a')
    const release = slowOpen(h)
    const first = h.switcher.switchView('a', 'terminal')
    const second = h.switcher.switchView('a', 'chat')
    let done = false
    const settled = h.switcher.settled('a').then(() => (done = true))
    await expect(h.switcher.settled('b')).resolves.toBeUndefined()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(done).toBe(false)
    release()
    await settled
    // Nothing is left running when it resolves: the view is saved and the chain is gone.
    expect(h.record().view).toBe('chat')
    expect(await first).toEqual({ ok: true, view: 'terminal' })
    expect(await second).toEqual({ ok: true, view: 'chat' })
    await h.real.close('a')
  })

  it('settled also resolves after a switch that failed', async () => {
    const h = await harness()
    await h.real.open('a')
    h.ptys.open.mockResolvedValueOnce({ ok: false as const, status: 422 as never, error: 'x', reason: 'nope' })
    const failing = h.switcher.switchView('a', 'terminal')
    await h.switcher.settled('a')
    expect(await failing).toMatchObject({ ok: false })
  })
})
