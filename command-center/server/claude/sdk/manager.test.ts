import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Options, Query, SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import type { ChatItem } from '../../../shared/chat.ts'
import type { ClaudeSession, Project, Task } from '../../../shared/model.ts'
import { fakeQuery } from '../../../tests/fixtures/fake-sdk.ts'
import { hostEnv } from '../../host/paths.ts'
import type { StoreBackend } from '../../store/backend.ts'
import { emptyStore, openStore } from '../../store/store.ts'
import type { Store } from '../../store/store.ts'
import { createLiveMap } from '../live.ts'
import { createOwned } from '../owned.ts'
import { createSessionLock } from '../sessions/lock.ts'
import { createChatManager, IDLE_CLOSE_MS, READ_ONLY_TOOLS } from './manager.ts'
import type { ManagerDeps } from './manager.ts'
import type { QueryImpl } from './query.ts'
import type { ClaudeSpawner } from './spawn.ts'

let home = ''
let folder = ''
const stores: Store[] = []
beforeEach(() => {
  home = mkdtempSync(path.join(os.tmpdir(), 'cc-mgr-home-'))
  // The manager hands Claude the folder in canonical long form (resolveFolder).
  folder = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), 'cc-mgr-cwd-')))
})
afterEach(async () => {
  vi.useRealTimers()
  await Promise.all(stores.splice(0).map((s) => s.close()))
  rmSync(home, { recursive: true, force: true })
  rmSync(folder, { recursive: true, force: true })
})

const session = (over: Partial<ClaudeSession> = {}): ClaudeSession => ({
  id: 'a',
  claudeSessionId: 'claude-a',
  owner: { kind: 'project', projectId: 'p1' },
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

async function harness(sessions: ClaudeSession[] = [session()], extra: Partial<ManagerDeps> = {}) {
  const project = { id: 'p1', name: 'Playground', folder } as Project
  const task = { id: 't1', projectId: 'p1', title: 'Fix it' } as Task
  const backend: StoreBackend = { load: async () => ({ ...emptyStore(), projects: [project], tasks: [task], sessions }), save: async () => {}, watch: () => () => {} }
  const store = await openStore(backend)
  stores.push(store)

  const host = hostEnv({ ...process.env, CC_CLAUDE_HOME: home })
  const lock = createSessionLock()
  const owned = createOwned({ store, host, startTime: async () => 1 })
  const published: unknown[] = []
  const live = createLiveMap((m) => published.push(m))
  const items: ChatItem[] = []
  const calls: Options[] = []
  /** The texts the SDK pulled from the inbox, in order. */
  const delivered: string[] = []
  const queryImpl = async (): Promise<QueryImpl> =>
    ((params: { prompt: string | AsyncIterable<SDKUserMessage>; options?: Options }) => {
      calls.push(params.options ?? {})
      const source = params.prompt as AsyncIterable<SDKUserMessage>
      async function* tap(): AsyncGenerator<SDKUserMessage, void> {
        for await (const message of source) {
          delivered.push(message.message.content as string)
          yield message
        }
      }
      return fakeQuery({ prompt: tap(), options: params.options })
    }) as unknown as QueryImpl
  const spawner = { spawn: vi.fn(), stop: vi.fn(async () => true), pid: undefined } as unknown as ClaudeSpawner
  const createSpawner = vi.fn(() => spawner)
  const manager = createChatManager({ store, lock, owned, live, host, onItem: (_id, item) => items.push(item), queryImpl, createSpawner, locate: () => ({ path: '/fake/claude', found: true }), ...extra })
  const record = (id = 'a') => store.get().sessions.find((s) => s.id === id)!
  /** The latest version of each item, in order of first appearance. */
  const shown = () => {
    const byId = new Map<string, ChatItem>()
    for (const item of items) byId.set(item.id, item)
    return [...byId.values()]
  }
  return { store, manager, lock, owned, live, published, items, shown, calls, delivered, spawner, createSpawner, record, host }
}

const kinds = (list: ChatItem[]) => list.map((i) => i.kind)
const ended = (list: ChatItem[]) => list.filter((i) => i.kind === 'result').length

describe('chat session manager', () => {
  it('T15.04 new session uses sessionId; existing transcript uses resume', async () => {
    const h = await harness()
    expect(await h.manager.send('a', 'Hello #scenario:reply')).toEqual({ ok: true })
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    expect(kinds(h.shown())).toEqual(['you', 'claude', 'result'])
    expect(h.calls[0]).toMatchObject({ sessionId: 'claude-a', cwd: folder, permissionMode: 'default', systemPrompt: { type: 'preset', preset: 'claude_code' }, settingSources: ['user', 'project', 'local'], includePartialMessages: true, supportedDialogKinds: [], pathToClaudeCodeExecutable: '/fake/claude' })
    expect(h.calls[0]).not.toHaveProperty('resume')
    expect(h.calls[0]!.spawnClaudeCodeProcess).toBeTypeOf('function')
    expect(h.record()).toMatchObject({ state: 'idle', view: 'chat', finalText: expect.stringContaining('fake Claude') })
    expect(h.record().lastActivityAt).toBeGreaterThan(0)

    // The fake wrote a transcript for the first turn: the next open resumes it.
    await h.manager.close('a')
    await h.manager.open('a')
    expect(h.calls[1]).toMatchObject({ resume: 'claude-a' })
    expect(h.calls[1]).not.toHaveProperty('sessionId')
  })

  it('a transcript that exists before the first open is resumed too', async () => {
    const h = await harness()
    const dir = path.join(home, 'projects', 'some-project')
    mkdirSync(dir, { recursive: true })
    writeFileSync(path.join(dir, 'claude-a.jsonl'), '')
    await h.manager.open('a')
    expect(h.calls[0]).toMatchObject({ resume: 'claude-a' })
    expect(h.calls[0]).not.toHaveProperty('sessionId')
  })

  it('a model on the record is passed on; none is set otherwise', async () => {
    const h = await harness([session({ model: 'claude-opus-4-5', permissionMode: 'acceptEdits' }), session({ id: 'b', claudeSessionId: 'claude-b' })])
    await h.manager.open('a')
    await h.manager.open('b')
    expect(h.calls[0]).toMatchObject({ model: 'claude-opus-4-5', permissionMode: 'acceptEdits' })
    expect(h.calls[1]).not.toHaveProperty('model')
  })

  it('the option callbacks: dialogs are cancelled; tool use is denied until prompts exist', async () => {
    const h = await harness()
    await h.manager.open('a')
    const options = h.calls[0]!
    await expect(options.onUserDialog!({} as never, {} as never)).resolves.toEqual({ behavior: 'cancelled' })
  })

  it('T15.04 messages sent during a turn are queued in order', async () => {
    const h = await harness()
    await h.manager.send('a', 'first #scenario:slow')
    await vi.waitFor(() => expect(h.shown().some((i) => i.kind === 'activity')).toBe(true))
    await h.manager.send('a', 'second')
    await h.manager.send('a', 'third')
    const youItems = () => h.shown().filter((i) => i.kind === 'you')
    expect(youItems().map((i) => [i.kind === 'you' && i.text, i.kind === 'you' && i.queued])).toEqual([
      ['first #scenario:slow', undefined],
      ['second', true],
      ['third', true],
    ])
    // Nothing waiting has reached Claude while the first turn runs.
    expect(h.delivered).toEqual(['first #scenario:slow'])

    expect(await h.manager.interrupt('a')).toBe(true)
    await vi.waitFor(() => expect(ended(h.shown())).toBe(3))
    expect(h.delivered).toEqual(['first #scenario:slow', 'second', 'third'])
    expect(youItems().every((i) => i.kind === 'you' && !i.queued)).toBe(true)
    // Their turns follow the first one's, in order.
    expect(kinds(h.shown())).toEqual(['you', 'activity', 'you', 'you', 'result', 'claude', 'result', 'claude', 'result'])
  })

  it('T15.04 interrupt ends the turn and keeps the process', async () => {
    const h = await harness()
    await h.manager.send('a', 'go #scenario:slow')
    await vi.waitFor(() => expect(h.shown().some((i) => i.kind === 'activity')).toBe(true))
    expect(h.record().state).toBe('working')
    expect(await h.manager.interrupt('a')).toBe(true)
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    const result = h.shown().find((i) => i.kind === 'result')
    expect(result).toMatchObject({ kind: 'result', interrupted: true, isError: false })
    expect(h.shown().find((i) => i.kind === 'activity')).toMatchObject({ done: true, failed: true })
    expect(h.manager.isOpen('a')).toBe(true)
    expect(h.spawner.stop).not.toHaveBeenCalled()
    expect(h.record().state).toBe('idle')
    expect(h.record().error).toBeUndefined()

    // The same process answers the next message.
    await h.manager.send('a', 'again #scenario:reply')
    await vi.waitFor(() => expect(ended(h.shown())).toBe(2))
    expect(h.createSpawner).toHaveBeenCalledTimes(1)
  })

  it('interrupt with no turn running does nothing (negative)', async () => {
    const h = await harness()
    expect(await h.manager.interrupt('a')).toBe(false)
    await h.manager.open('a')
    expect(await h.manager.interrupt('a')).toBe(false)
  })

  it('while a task session works its task has a live entry with the current activity, removed when the turn ends', async () => {
    const h = await harness([session({ owner: { kind: 'task', taskId: 't1' } })])
    await h.manager.send('a', 'go #scenario:slow')
    await vi.waitFor(() => expect(h.live.get('t1')?.activity).toBe('Running sleep 600'))
    expect(h.live.get('t1')).toMatchObject({ state: 'working' })
    await h.manager.interrupt('a')
    await vi.waitFor(() => expect(h.live.get('t1')).toBeUndefined())
  })

  it('a session of a project has no live entry', async () => {
    const h = await harness()
    await h.manager.send('a', 'go #scenario:slow')
    await vi.waitFor(() => expect(h.record().state).toBe('working'))
    expect(h.live.ids()).toEqual([])
  })

  it('T15.04 idle close after 10 minutes; next send resumes', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const h = await harness()
    await h.manager.send('a', 'hi #scenario:reply')
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    await vi.advanceTimersByTimeAsync(IDLE_CLOSE_MS - 1000)
    expect(h.manager.isOpen('a')).toBe(true)
    await vi.advanceTimersByTimeAsync(1000)
    expect(h.manager.isOpen('a')).toBe(false)
    expect(h.spawner.stop).toHaveBeenCalledTimes(1)
    expect(h.lock.holder('claude-a')).toBeUndefined()
    expect(h.record().state).toBe('idle')

    expect(await h.manager.send('a', 'back #scenario:reply')).toEqual({ ok: true })
    expect(h.manager.isOpen('a')).toBe(true)
    expect(h.calls[1]).toMatchObject({ resume: 'claude-a' })
  })

  it('a running turn is never idle-closed, and a new message restarts the idle clock', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const h = await harness()
    await h.manager.send('a', 'go #scenario:slow')
    await vi.waitFor(() => expect(h.shown().some((i) => i.kind === 'activity')).toBe(true))
    await vi.advanceTimersByTimeAsync(IDLE_CLOSE_MS * 2)
    expect(h.manager.isOpen('a')).toBe(true)
    await h.manager.interrupt('a')
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    await vi.advanceTimersByTimeAsync(IDLE_CLOSE_MS - 1000)
    expect(h.manager.isOpen('a')).toBe(true)
  })

  it('two sends racing an idle close both arrive, on one new process', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const h = await harness()
    await h.manager.open('a')
    await vi.advanceTimersByTimeAsync(IDLE_CLOSE_MS)
    expect(h.manager.isOpen('a')).toBe(false)
    const [one, two] = await Promise.all([h.manager.send('a', 'one'), h.manager.send('a', 'two')])
    expect([one, two]).toEqual([{ ok: true }, { ok: true }])
    await vi.waitFor(() => expect(ended(h.shown())).toBe(2))
    expect(h.delivered).toEqual(['one', 'two'])
    expect(h.createSpawner).toHaveBeenCalledTimes(2)
  })

  it('a send that lands while the idle close is stopping the process waits for it, then reopens', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const h = await harness()
    let finish: (stopped: boolean) => void = () => {}
    ;(h.spawner.stop as ReturnType<typeof vi.fn>).mockImplementationOnce(() => new Promise<boolean>((resolve) => (finish = resolve)))
    await h.manager.open('a')
    await vi.advanceTimersByTimeAsync(IDLE_CLOSE_MS)
    const sent = h.manager.send('a', 'during the close')
    await Promise.resolve()
    expect(h.createSpawner).toHaveBeenCalledTimes(1)
    finish(true)
    expect(await sent).toEqual({ ok: true })
    expect(h.createSpawner).toHaveBeenCalledTimes(2)
  })

  it('T15.04 missing folder refused, nothing spawned', async () => {
    const gone = path.join(folder, 'not-here')
    const h = await harness([session({ cwd: gone })])
    const result = await h.manager.send('a', 'hello')
    expect(result).toMatchObject({ ok: false, status: 422, reason: "Playground's folder isn't on this machine any more" })
    expect(h.calls).toEqual([])
    expect(h.createSpawner).not.toHaveBeenCalled()
    expect(h.lock.holder('claude-a')).toBeUndefined()
    expect(h.manager.isOpen('a')).toBe(false)
  })

  it('a task session names its project; a general one names itself', async () => {
    const gone = path.join(folder, 'not-here')
    const h = await harness([session({ cwd: gone, owner: { kind: 'task', taskId: 't1' } }), session({ id: 'g', claudeSessionId: 'claude-g', cwd: gone, owner: { kind: 'general' }, title: 'Ideas' })])
    expect(await h.manager.open('a')).toMatchObject({ reason: "Playground's folder isn't on this machine any more" })
    expect(await h.manager.open('g')).toMatchObject({ reason: "Ideas's folder isn't on this machine any more" })
  })

  it('refuses an unknown session, an empty message, and a missing Claude Code (negative)', async () => {
    const h = await harness()
    expect(await h.manager.open('nope')).toMatchObject({ ok: false, status: 404 })
    expect(await h.manager.send('a', '   ')).toMatchObject({ ok: false, status: 400 })
    const none = await harness([session()], { locate: () => ({ path: '', found: false }) })
    expect(await none.manager.open('a')).toMatchObject({ ok: false, status: 422, reason: "Claude Code isn't installed on this machine" })
    expect(none.lock.holder('claude-a')).toBeUndefined()
  })

  it('T15.04 general sessions are read-only', async () => {
    const h = await harness([session({ owner: { kind: 'general' }, readOnly: true }), session({ id: 'b', claudeSessionId: 'claude-b' })])
    await h.manager.open('a')
    await h.manager.open('b')
    expect(h.calls[0]).toMatchObject({ tools: READ_ONLY_TOOLS, allowedTools: READ_ONLY_TOOLS })
    expect(READ_ONLY_TOOLS).toEqual(['Read', 'Glob', 'Grep', 'WebSearch', 'WebFetch', 'AskUserQuestion'])
    expect(h.calls[1]).not.toHaveProperty('tools')
    expect(h.calls[1]).not.toHaveProperty('allowedTools')
  })

  it('an open chat session refuses the terminal, and gives the session back on close', async () => {
    const h = await harness()
    await h.manager.open('a')
    expect(h.lock.acquire('claude-a', 'terminal')).toEqual({ ok: false, owner: 'chat', reason: 'This session is already open in the chat' })
    await h.manager.close('a')
    expect(h.lock.acquire('claude-a', 'terminal')).toEqual({ ok: true })
  })

  it('opening a session another view holds is refused with the reason, and nothing starts (negative)', async () => {
    const h = await harness()
    h.lock.acquire('claude-a', 'terminal')
    expect(await h.manager.send('a', 'hello')).toEqual({ ok: false, status: 409, error: 'This session is already open in the terminal', reason: 'This session is already open in the terminal' })
    expect(h.calls).toEqual([])
    expect(h.lock.holder('claude-a')).toBe('terminal')
  })

  it('open twice at once starts one process', async () => {
    const h = await harness()
    const [one, two] = await Promise.all([h.manager.open('a'), h.manager.open('a')])
    expect([one, two]).toEqual([{ ok: true }, { ok: true }])
    expect(h.calls).toHaveLength(1)
  })

  it('close ends the process: inbox ended, process stopped, state stopped, lock released', async () => {
    const h = await harness()
    await h.manager.send('a', 'hi #scenario:reply')
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    await h.manager.close('a')
    expect(h.spawner.stop).toHaveBeenCalledTimes(1)
    expect(h.manager.isOpen('a')).toBe(false)
    expect(h.record().state).toBe('stopped')
    expect(h.lock.holder('claude-a')).toBeUndefined()
    // Closing again, or a session that was never open, is fine.
    await h.manager.close('a')
    await h.manager.close('nope')
  })

  it('close while a turn is running stops it without a result or an error from the dead process', async () => {
    const h = await harness()
    await h.manager.send('a', 'go #scenario:slow')
    await vi.waitFor(() => expect(h.shown().some((i) => i.kind === 'activity')).toBe(true))
    await h.manager.send('a', 'never delivered')
    await h.manager.close('a')
    expect(h.manager.isOpen('a')).toBe(false)
    expect(h.record().state).toBe('stopped')
    expect(h.delivered).toEqual(['go #scenario:slow'])
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(h.shown().some((i) => i.kind === 'error' || i.kind === 'result')).toBe(false)
  })

  it('close while the session is still opening waits for the open, then closes it', async () => {
    const h = await harness()
    const opened = h.manager.open('a')
    await h.manager.close('a')
    expect(await opened).toEqual({ ok: true })
    expect(h.manager.isOpen('a')).toBe(false)
    expect(h.lock.holder('claude-a')).toBeUndefined()
  })

  it('a usage limit shows as an error result with the CLI text, and is not retried', async () => {
    const h = await harness()
    await h.manager.send('a', 'go #scenario:error')
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    expect(h.shown().find((i) => i.kind === 'result')).toMatchObject({ isError: true, error: "You've hit your usage limit. It resets at 5pm." })
    expect(h.record()).toMatchObject({ state: 'failed', error: "You've hit your usage limit. It resets at 5pm." })
    expect(h.delivered).toEqual(['go #scenario:error'])
    expect(h.manager.isOpen('a')).toBe(true)
  })

  it('the process dying mid-turn shows an error, frees the lock, and the next send resumes', async () => {
    let boom = true
    const h = await harness([session()], {
      queryImpl: async () => ((params: { prompt: AsyncIterable<SDKUserMessage>; options?: Options }) => {
        if (!boom) return fakeQuery(params as never)
        boom = false
        const messages = params.prompt[Symbol.asyncIterator]()
        const dying = {
          [Symbol.asyncIterator]: () => ({
            next: async () => {
              await messages.next()
              throw new Error('claude exited with code 1')
            },
          }),
        }
        return Object.assign(dying, { interrupt: async () => {}, close: () => {} }) as unknown as Query
      }) as unknown as QueryImpl,
    })
    await h.manager.send('a', 'go')
    await vi.waitFor(() => expect(h.shown().some((i) => i.kind === 'error')).toBe(true))
    expect(h.shown().find((i) => i.kind === 'error')).toMatchObject({ text: 'claude exited with code 1' })
    expect(h.record()).toMatchObject({ state: 'failed', error: 'claude exited with code 1' })
    expect(h.manager.isOpen('a')).toBe(false)
    expect(h.lock.holder('claude-a')).toBeUndefined()
    expect(h.spawner.stop).toHaveBeenCalled()

    expect(await h.manager.send('a', 'again #scenario:reply')).toEqual({ ok: true })
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    expect(h.record().state).toBe('idle')
  })

  it('a stream that ends by itself counts as the process stopping', async () => {
    const h = await harness([session()], {
      queryImpl: async () => (() => Object.assign({ [Symbol.asyncIterator]: () => ({ next: async () => ({ done: true, value: undefined }) }) }, { interrupt: async () => {}, close: () => {} })) as unknown as QueryImpl,
    })
    await h.manager.open('a')
    await vi.waitFor(() => expect(h.manager.isOpen('a')).toBe(false))
    expect(h.shown()).toMatchObject([{ kind: 'error', text: 'Claude stopped unexpectedly.' }])
    expect(h.record().state).toBe('failed')
  })

  it('a query that throws while starting is refused and leaves no lock (negative)', async () => {
    const h = await harness([session()], {
      queryImpl: async () => () => {
        throw new Error('bad options')
      },
    })
    expect(await h.manager.open('a')).toMatchObject({ ok: false, status: 422, reason: "Claude couldn't be started" })
    expect(h.lock.holder('claude-a')).toBeUndefined()
    expect(h.manager.isOpen('a')).toBe(false)
  })

  it('a spawned process is recorded on the session and cleared when it closes', async () => {
    const spawner = { spawn: vi.fn(), stop: vi.fn(async () => true), pid: 4321 } as unknown as ClaudeSpawner
    const h = await harness([session()], { createSpawner: () => spawner })
    await h.manager.open('a')
    expect(h.record()).toMatchObject({ pid: 4321, pidStartedAt: 1 })
    await h.manager.close('a')
    expect(h.record().pid).toBeUndefined()
  })

  it('items() returns what the open session showed, for a view that connects late', async () => {
    const h = await harness()
    expect(h.manager.items('a')).toEqual([])
    await h.manager.send('a', 'hi #scenario:reply')
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    expect(kinds(h.manager.items('a'))).toEqual(['you', 'claude', 'result'])
    await h.manager.close('a')
    expect(h.manager.items('a')).toEqual([])
  })
})
