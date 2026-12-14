import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Options, Query, SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import { IDLE_MS, watchIdle } from '../../../host/idle.ts'
import type { ChatItem } from '../../../shared/chat.ts'
import type { SessionEvent } from '../../../shared/live.ts'
import type { ClaudeSession, Project, Task } from '../../../shared/model.ts'
import { fakeQuery } from '../../../tests/fixtures/fake-sdk.ts'
import { task as taskOf } from '../../../tests/store-builders.ts'
import { hostEnv } from '../../host/paths.ts'
import type { StoreBackend } from '../../store/backend.ts'
import { emptyStore, openStore } from '../../store/store.ts'
import type { Store } from '../../store/store.ts'
import { createLiveMap } from '../live.ts'
import { createOwned } from '../owned.ts'
import { createSessionLock } from '../sessions/lock.ts'
import { chatIdleMsFromEnv, createChatManager, IDLE_CLOSE_MS, READ_ONLY_TOOLS } from './manager.ts'
import type { ManagerDeps } from './manager.ts'
import type { PromptReply } from './prompts.ts'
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
  accountId: 'system',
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
  const manager = createChatManager({ store, lock, owned, live, host, dataDir: path.join(home, 'data'), onItem: (_id, item) => items.push(item), queryImpl, createSpawner, locate: () => ({ path: '/fake/claude', found: true }), ...extra })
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
  it('T18.01 AC 5: a task session gets no NEEDS INPUT instruction in its options, on its first turn or when resumed (negative)', async () => {
    const h = await harness([session({ owner: { kind: 'task', taskId: 't1' } })])
    await h.manager.send('a', 'Hello #scenario:reply')
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    await h.manager.close('a')
    await h.manager.send('a', 'Again #scenario:reply')
    await vi.waitFor(() => expect(h.calls).toHaveLength(2))
    for (const options of h.calls) {
      expect(options.systemPrompt).toEqual({ type: 'preset', preset: 'claude_code' })
      expect(JSON.stringify(options)).not.toContain('NEEDS INPUT')
    }
  })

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
    // The first turn ends normally (a Stop would pause the queue, T15.10): its first tool call is held back until the messages are queued.
    const fake = gated()
    let release = () => {}
    fake.end.hold = new Promise<void>((resolve) => (release = resolve))
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    await h.manager.send('a', 'first #scenario:tools')
    await vi.waitFor(() => expect(fake.delivered).toEqual(['first #scenario:tools']))
    await h.manager.send('a', 'second')
    await h.manager.send('a', 'third')
    const youItems = () => h.shown().filter((i) => i.kind === 'you')
    expect(youItems().map((i) => [i.kind === 'you' && i.text, i.kind === 'you' && i.queued])).toEqual([
      ['first #scenario:tools', undefined],
      ['second', true],
      ['third', true],
    ])
    // Nothing waiting has reached Claude while the first turn runs.
    expect(fake.delivered).toEqual(['first #scenario:tools'])

    release()
    await vi.waitFor(() => expect(ended(h.shown())).toBe(3))
    expect(fake.delivered).toEqual(['first #scenario:tools', 'second', 'third'])
    expect(youItems().every((i) => i.kind === 'you' && !i.queued)).toBe(true)
    // Their turns follow the first one's, in order.
    expect(kinds(h.shown())).toEqual(['you', 'you', 'you', 'activity', 'activity', 'activity', 'claude', 'result', 'claude', 'result', 'claude', 'result'])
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

  it('T20.04 AC 5: a pending prompt blocks the chat idle close and the helper idle exit, and the clocks start when it is answered (negative)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
    const h = await harness()
    expect(h.manager.pendingPrompts()).toBe(0)
    await h.manager.send('a', 'run it #scenario:permission')
    await vi.waitFor(() => expect(h.manager.prompts('a')).toHaveLength(1))
    expect(h.manager.pendingPrompts()).toBe(1)

    // The wiring of the helper (`held`) counts the prompt.
    const onIdle = vi.fn()
    const stop = watchIdle({ idleMs: IDLE_MS, clients: () => 0, processes: () => 0, held: () => h.manager.heldMessages() + h.manager.pendingPrompts(), onIdle })
    await vi.advanceTimersByTimeAsync(IDLE_CLOSE_MS * 2)
    expect(h.manager.isOpen('a')).toBe(true)
    expect(h.manager.prompts('a')).toHaveLength(1)
    expect(h.spawner.stop).not.toHaveBeenCalled()
    expect(onIdle).not.toHaveBeenCalled()

    await h.manager.answer('a', h.manager.prompts('a')[0]!.promptId, { allow: 'once' })
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    expect(h.manager.pendingPrompts()).toBe(0)
    await vi.advanceTimersByTimeAsync(IDLE_CLOSE_MS - 1000)
    expect(h.manager.isOpen('a')).toBe(true)
    await vi.advanceTimersByTimeAsync(2000)
    expect(h.manager.isOpen('a')).toBe(false)
    await vi.advanceTimersByTimeAsync(IDLE_MS)
    expect(onIdle).toHaveBeenCalledTimes(1)
    stop()
  })

  it('T20.04 chatIdleMsFromEnv is ten minutes unless CC_CHAT_IDLE_MS names a positive whole number', () => {
    expect(chatIdleMsFromEnv({})).toBe(IDLE_CLOSE_MS)
    expect(chatIdleMsFromEnv({ CC_CHAT_IDLE_MS: '2000' })).toBe(2000)
    expect(chatIdleMsFromEnv({ CC_CHAT_IDLE_MS: '0' })).toBe(IDLE_CLOSE_MS)
    expect(chatIdleMsFromEnv({ CC_CHAT_IDLE_MS: 'soon' })).toBe(IDLE_CLOSE_MS)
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

  it('T16.19 turnItems: only the running turn\'s items; empty when idle', async () => {
    const h = await harness()
    expect(h.manager.turnItems('a')).toEqual([])
    await h.manager.send('a', 'first #scenario:reply')
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    expect(h.manager.turnItems('a')).toEqual([])

    await h.manager.send('a', 'second #scenario:permission')
    await vi.waitFor(() => expect(h.manager.prompts('a')).toHaveLength(1))
    const turn = h.manager.turnItems('a')
    expect(kinds(turn)).toEqual(['you', 'activity'])
    expect(turn[0]).toMatchObject({ text: 'second #scenario:permission' })
    expect(kinds(h.manager.items('a'))).toEqual(['you', 'claude', 'result', 'you', 'activity'])
    expect(h.manager.liveOf('a')!.startedAt).toBeLessThanOrEqual(turn[0]!.at)

    await h.manager.answer('a', h.manager.prompts('a')[0]!.promptId, { allow: 'once' })
    await vi.waitFor(() => expect(ended(h.shown())).toBe(2))
    expect(h.manager.turnItems('a')).toEqual([])
  })

  it('T16.19 turnItems: a queued message that Claude takes starts the turn, and the turn before it is left out', async () => {
    const h = await harness()
    await h.manager.send('a', 'first #scenario:permission')
    await vi.waitFor(() => expect(h.manager.prompts('a')).toHaveLength(1))
    await h.manager.send('a', 'third #scenario:permission')
    expect(h.manager.turnItems('a').map((i) => i.kind)).toEqual(['you', 'activity'])
    await h.manager.answer('a', h.manager.prompts('a')[0]!.promptId, { allow: 'once' })
    await vi.waitFor(() => expect(h.manager.turnItems('a')[0]).toMatchObject({ text: 'third #scenario:permission' }))
    const turn = h.manager.turnItems('a')
    expect(kinds(turn)).toEqual(['you', 'activity'])
    expect(turn[0]).not.toHaveProperty('queued')
    expect(turn.some((i) => i.kind === 'claude' || i.kind === 'result')).toBe(false)
  })

  it("T16.21 every item of a turn carries its turn start; held you items carry none until taken; endedTurns is the last ended turn's start, never the running one's", async () => {
    // A frozen clock: two turns in the same millisecond still get different starts.
    const h = await harness([session()], { now: () => 5000 })
    expect(h.manager.endedTurns('a')).toBe(0)
    await h.manager.send('a', 'first #scenario:tools')
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    const first = h.shown()
    expect(first.filter((i) => i.kind !== 'result').every((i) => 'turn' in i && i.turn === 5000)).toBe(true)
    // A normal result is not in the transcript: the page keeps it, so it is not keyed to a turn.
    expect(first.find((i) => i.kind === 'result')).not.toHaveProperty('turn')
    expect(h.manager.endedTurns('a')).toBe(5000)

    await h.manager.send('a', 'second #scenario:permission')
    await vi.waitFor(() => expect(h.manager.prompts('a')).toHaveLength(1))
    await h.manager.send('a', 'third #scenario:reply')
    const held = h.shown().find((i) => i.kind === 'you' && i.text === 'third #scenario:reply')
    expect(held).toMatchObject({ queued: true })
    expect(held).not.toHaveProperty('turn')
    expect(h.manager.endedTurns('a')).toBe(5000)

    await h.manager.answer('a', h.manager.prompts('a')[0]!.promptId, { allow: 'once' })
    await vi.waitFor(() => expect(ended(h.shown())).toBe(3))
    const taken = h.shown().find((i) => i.kind === 'you' && i.text === 'third #scenario:reply')
    expect(taken).not.toHaveProperty('queued')
    expect(taken).toMatchObject({ turn: expect.any(Number) })
    expect((taken as { turn: number }).turn).toBe(5002)
    expect(h.manager.endedTurns('a')).toBe((taken as { turn: number }).turn)

    await h.manager.close('a')
    expect(h.manager.endedTurns('a')).toBe(0)
  })
})

/** The fake SDK, with a way to kill its process and to count how often each query was closed. */
function killable() {
  const made: Array<{ kill: (reason: string) => void; close: ReturnType<typeof vi.fn> }> = []
  /** The texts the SDK pulled from the inbox, in order. */
  const delivered: string[] = []
  const queryImpl = async (): Promise<QueryImpl> =>
    ((params: { prompt: AsyncIterable<SDKUserMessage>; options?: Options }) => {
      async function* tap() {
        for await (const message of params.prompt) {
          delivered.push(message.message.content as string)
          yield message
        }
      }
      const inner = fakeQuery({ prompt: tap(), options: params.options })
      let kill!: (error: Error) => void
      const dead = new Promise<never>((_, reject) => (kill = reject))
      dead.catch(() => {})
      const close = vi.fn(() => inner.close())
      async function* messages() {
        const it = inner[Symbol.asyncIterator]()
        for (;;) {
          const next = await Promise.race([it.next(), dead])
          if (next.done) return
          yield next.value
        }
      }
      made.push({ kill: (reason) => kill(new Error(reason)), close })
      return Object.assign(messages(), { interrupt: () => inner.interrupt(), setPermissionMode: (m: never) => inner.setPermissionMode(m), setModel: (m?: string) => inner.setModel(m), close }) as unknown as Query
    }) as unknown as QueryImpl
  return { made, delivered, queryImpl }
}

describe('session status drives the task (T15.06)', () => {
  const taskSession = { kind: 'app', folder: '/work', prompt: 'Go', startedAt: 1, appSessionId: 'a' } as const

  async function taskHarness(over: { owner?: ClaudeSession['owner'] } = {}, extra: Partial<ManagerDeps> = {}) {
    const events: SessionEvent[] = []
    const h = await harness([session({ owner: over.owner ?? { kind: 'task', taskId: 't1' } })], { publishEvent: (e) => events.push(e), ...extra })
    h.store.apply((draft) => {
      draft.tasks[0] = taskOf({ id: 't1', projectId: 'p1', title: 'Fix it', status: 'pending', session: { ...taskSession } })
    })
    const t = () => h.store.get().tasks[0]!
    const answerFirst = (reply: PromptReply) => h.manager.answer('a', h.manager.prompts('a')[0]!.promptId, reply)
    return { ...h, events, t, answerFirst }
  }

  it('AC 1 to AC 3: a turn moves the task to In progress, a permission request to Waiting, the answer and the end to In review', async () => {
    const h = await taskHarness()
    await h.manager.send('a', 'go #scenario:permission')
    await vi.waitFor(() => expect(h.t().status).toBe('waiting'))
    expect(h.t().session).toMatchObject({ question: 'Run `npm test`?' })
    // T16.14: the record says what the request is, so Home tags it Permission.
    expect(h.store.get().sessions[0]).toMatchObject({ state: 'waiting', question: 'Run `npm test`?', asking: 'permission' })
    expect(h.t().history.map((e) => e.text)).toEqual(['Moved to In progress by Claude', 'Moved to Waiting for you by Claude'])
    expect(h.events).toEqual([{ kind: 'question', taskId: 't1', askedAt: expect.any(Number) }])
    expect(h.live.get('t1')).toMatchObject({ state: 'waiting', activity: 'Waiting for your answer' })

    expect(await h.answerFirst({ allow: 'once' })).toEqual({ ok: true })
    await vi.waitFor(() => expect(h.t().status).toBe('review'))
    expect(h.t().session?.finalText).toEqual(expect.any(String))
    expect(h.t().session).not.toHaveProperty('question')
    expect(h.store.get().sessions[0]).not.toHaveProperty('asking')
    expect(h.t().history.map((e) => e.status)).toEqual(['progress', 'waiting', 'progress', 'review'])
    expect(h.events.map((e) => e.kind)).toEqual(['question', 'finished'])
    expect(h.events[1]).toMatchObject({ taskId: 't1' })
  })

  it('T16.14: a question card is recorded as asking a question, and the record forgets it when the session closes', async () => {
    const h = await taskHarness()
    await h.manager.send('a', 'go #scenario:question')
    await vi.waitFor(() => expect(h.store.get().sessions[0]?.state).toBe('waiting'))
    expect(h.store.get().sessions[0]).toMatchObject({ asking: 'question' })
    await h.manager.close('a')
    expect(h.store.get().sessions[0]).not.toHaveProperty('asking')
  })

  it('AC 1: a turn moves a Pending task to the top of In progress with the live activity', async () => {
    const h = await taskHarness()
    h.store.apply((d) => void d.tasks.push(taskOf({ id: 'other', projectId: 'p1', status: 'progress', order: 5 })))
    await h.manager.send('a', 'go #scenario:slow')
    await vi.waitFor(() => expect(h.live.get('t1')?.activity).toBe('Running sleep 600'))
    expect(h.t()).toMatchObject({ status: 'progress' })
    expect(h.t().order).toBeLessThan(5)
    expect(h.t().history.at(-1)).toMatchObject({ text: 'Moved to In progress by Claude' })
    expect(h.events).toEqual([])
    await h.manager.close('a')
  })

  it('AC 4: a final message that asks something moves the task to Waiting for you with that text', async () => {
    const h = await taskHarness()
    await h.manager.send('a', 'go #scenario:ask-text')
    await vi.waitFor(() => expect(h.t().status).toBe('waiting'))
    expect(h.t().session?.question).toMatch(/\?$/)
    expect(h.events).toEqual([{ kind: 'question', taskId: 't1', askedAt: expect.any(Number) }])
  })

  it('AC 5: an error result moves the task to Waiting for you with the reason (TQ-006 A)', async () => {
    const h = await taskHarness()
    await h.manager.send('a', 'go #scenario:error')
    await vi.waitFor(() => expect(h.t().status).toBe('waiting'))
    expect(h.t().session?.question).toBe("Claude stopped with an error: You've hit your usage limit. It resets at 5pm. Respond to continue.")
  })

  it('T18.01 AC 4: Stop ends the turn and moves the task to the top of Waiting for you with "Stopped by you", with no question and no event', async () => {
    const h = await taskHarness()
    h.store.apply((draft) => void draft.tasks.push(taskOf({ id: 't-waiting', projectId: 'p1', title: 'Other', status: 'waiting', order: 500 })))
    await h.manager.send('a', 'go #scenario:slow')
    await vi.waitFor(() => expect(h.shown().some((i) => i.kind === 'activity')).toBe(true))
    expect(h.t().status).toBe('progress')
    expect(await h.manager.interrupt('a')).toBe(true)
    await vi.waitFor(() => expect(h.t().status).toBe('waiting'))
    expect(h.t()).toMatchObject({ order: 500 - 1024 })
    expect(h.t().history.map((e) => e.text)).toEqual(['Moved to In progress by Claude', 'Stopped by you'])
    expect(h.t().session).toMatchObject({ stopped: { by: 'you', at: expect.any(Number) } })
    expect(h.t().session).not.toHaveProperty('question')
    expect(h.events).toEqual([])
    expect(h.live.get('t1')).toBeUndefined()
    // The conversation is never closed (sessions.md rule 12): the record is idle and the process stays.
    expect(h.record().state).toBe('idle')
    expect(h.manager.isOpen('a')).toBe(true)
  })

  it('T18.01 a Stop by Juan moves the task even when he had dragged it, and his next message follows the status again', async () => {
    const h = await taskHarness()
    await h.manager.send('a', 'go #scenario:slow')
    await vi.waitFor(() => expect(h.shown().some((i) => i.kind === 'activity')).toBe(true))
    h.store.apply((d) => {
      d.tasks[0]!.status = 'pending'
      d.tasks[0]!.session!.manualMoveAt = Date.now()
    })
    await h.manager.interrupt('a')
    await vi.waitFor(() => expect(h.t().status).toBe('waiting'))
    expect(h.t().session).not.toHaveProperty('manualMoveAt')
    await h.manager.send('a', 'again #scenario:reply')
    await vi.waitFor(() => expect(h.t().status).toBe('review'))
    expect(h.t().session).not.toHaveProperty('stopped')
  })

  it('T18.01 a Stop of a session that belongs to a project changes no task (negative)', async () => {
    const h = await taskHarness({ owner: { kind: 'project', projectId: 'p1' } })
    await h.manager.send('a', 'go #scenario:slow')
    await vi.waitFor(() => expect(h.shown().some((i) => i.kind === 'activity')).toBe(true))
    await h.manager.interrupt('a')
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    expect(h.t().status).toBe('pending')
    expect(h.t().session).not.toHaveProperty('stopped')
  })

  it("AC 7: an archived project's task still moves, and no event is raised (negative; Q-039)", async () => {
    const h = await taskHarness()
    await h.manager.send('a', 'go #scenario:permission')
    // A send to an archived project's session is refused (BUG-093), so the project is archived right after it, while the turn starts.
    h.store.apply((draft) => void (draft.projects[0]!.closedAt = 5))
    await vi.waitFor(() => expect(h.t().status).toBe('waiting'))
    await h.answerFirst({ allow: 'once' })
    await vi.waitFor(() => expect(h.t().status).toBe('review'))
    expect(h.events).toEqual([])
  })

  it('a queued message does not announce the turn it follows', async () => {
    const fake = gated()
    let release = () => {}
    fake.end.hold = new Promise<void>((resolve) => (release = resolve))
    const h = await taskHarness({}, { queryImpl: fake.queryImpl })
    await h.manager.send('a', 'first #scenario:tools')
    await vi.waitFor(() => expect(h.t().status).toBe('progress'))
    await h.manager.send('a', 'second #scenario:reply')
    release()
    await vi.waitFor(() => expect(h.t().status).toBe('review'))
    expect(h.events.map((e) => e.kind)).toEqual(['finished'])
    expect(h.t().history.map((e) => e.status)).toEqual(['progress', 'review'])
  })

  it('AC 8: a project session changes no task and raises one question event with its sessionId, then a finished one', async () => {
    const h = await taskHarness({ owner: { kind: 'project', projectId: 'p1' } })
    await h.manager.send('a', 'go #scenario:permission')
    await vi.waitFor(() => expect(h.manager.prompts('a')).toHaveLength(1))
    expect(h.events).toEqual([{ kind: 'question', sessionId: 'a', owner: { kind: 'project', projectId: 'p1' }, askedAt: expect.any(Number) }])
    await h.answerFirst({ allow: 'once' })
    await vi.waitFor(() => expect(h.events).toHaveLength(2))
    expect(h.events[1]).toEqual({ kind: 'finished', sessionId: 'a', owner: { kind: 'project', projectId: 'p1' }, at: expect.any(Number) })
    expect(h.t()).toMatchObject({ status: 'pending', history: [] })
  })

  it('AC 8: a general session raises its events too, and a question in its final text counts as a question', async () => {
    const h = await taskHarness({ owner: { kind: 'general' } })
    await h.manager.send('a', 'go #scenario:ask-text')
    await vi.waitFor(() => expect(h.events).toHaveLength(1))
    expect(h.events[0]).toEqual({ kind: 'question', sessionId: 'a', owner: { kind: 'general' }, askedAt: expect.any(Number) })
  })

  it('AC 8: a session of an archived project raises no event (negative; Q-039)', async () => {
    const h = await taskHarness({ owner: { kind: 'project', projectId: 'p1' } })
    await h.manager.send('a', 'go #scenario:permission')
    // A send to an archived project's session is refused (BUG-093), so the project is archived right after it, while the turn starts.
    h.store.apply((draft) => void (draft.projects[0]!.closedAt = 5))
    await vi.waitFor(() => expect(h.manager.prompts('a')).toHaveLength(1))
    await h.answerFirst({ allow: 'once' })
    await vi.waitFor(() => expect(h.record().state).toBe('idle'))
    expect(h.events).toEqual([])
  })
})

describe('process death (CR15.04-01 to CR15.04-03, T15.06)', () => {
  const withPid = () => ({ spawn: vi.fn(), stop: vi.fn(async () => true), pid: 4321 }) as unknown as ClaudeSpawner
  const linkedTask = (status: 'pending' | 'review') => taskOf({ id: 't1', projectId: 'p1', status, session: { kind: 'app', folder: '/work', prompt: 'Go', startedAt: 1, appSessionId: 'a' } })

  it('AC 9: register throwing stops the spawner, closes the query and frees the lock', async () => {
    const fake = killable()
    const spawners: ClaudeSpawner[] = []
    const h = await harness([session()], {
      queryImpl: fake.queryImpl,
      createSpawner: () => {
        const spawner = withPid()
        spawners.push(spawner)
        return spawner
      },
    })
    vi.spyOn(h.owned, 'register').mockRejectedValueOnce(new Error('no start time'))
    expect(await h.manager.open('a')).toMatchObject({ ok: false, reason: "Claude couldn't be started" })
    expect(spawners[0]!.stop).toHaveBeenCalledTimes(1)
    expect(fake.made[0]!.close).toHaveBeenCalledTimes(1)
    expect(h.lock.holder('claude-a')).toBeUndefined()
    expect(h.manager.isOpen('a')).toBe(false)

    // A second start works, with exactly one live process: the first was closed, the second is not.
    expect(await h.manager.send('a', 'again #scenario:reply')).toEqual({ ok: true })
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    expect(fake.made).toHaveLength(2)
    expect(fake.made.map((m) => m.close.mock.calls.length)).toEqual([1, 0])
    expect(spawners[1]!.stop).not.toHaveBeenCalled()
    expect(h.record().pid).toBe(4321)
  })

  it('AC 10 (unsent marking superseded, Q-069 C): queued messages are never delivered when the process dies, and the task waits with the reason', async () => {
    const fake = killable()
    const events: SessionEvent[] = []
    const h = await harness([session({ owner: { kind: 'task', taskId: 't1' } })], { queryImpl: fake.queryImpl, publishEvent: (e) => events.push(e) })
    h.store.apply((d) => void (d.tasks[0] = linkedTask('pending')))
    await h.manager.send('a', 'go #scenario:slow')
    await vi.waitFor(() => expect(h.shown().some((i) => i.kind === 'activity')).toBe(true))
    await h.manager.send('a', 'second')
    await h.manager.send('a', 'third')
    const queued = h.shown().filter((i) => i.kind === 'you' && i.queued)
    expect(queued).toHaveLength(2)

    fake.made[0]!.kill('claude exited with code 1')
    await vi.waitFor(() => expect(h.manager.isOpen('a')).toBe(false))
    expect(fake.delivered).toEqual(['go #scenario:slow'])
    expect(h.store.get().tasks[0]).toMatchObject({ status: 'waiting', session: { question: 'Claude stopped with an error: claude exited with code 1. Respond to continue.' } })
    expect(events.map((e) => e.kind)).toEqual(['question'])

    // Nothing sent them by itself: Juan's next message starts a new process and goes first, then they follow (Q-070 A).
    expect(await h.manager.send('a', 'later #scenario:reply')).toEqual({ ok: true })
    await vi.waitFor(() => expect(fake.delivered).toEqual(['go #scenario:slow', 'later #scenario:reply', 'second', 'third']))
    await vi.waitFor(() => expect(h.record().state).toBe('idle'))
    expect(h.createSpawner).toHaveBeenCalledTimes(2)
  })

  it('AC 11: died closes the query', async () => {
    const fake = killable()
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    await h.manager.send('a', 'go #scenario:slow')
    await vi.waitFor(() => expect(h.shown().some((i) => i.kind === 'activity')).toBe(true))
    fake.made[0]!.kill('gone')
    await vi.waitFor(() => expect(h.manager.isOpen('a')).toBe(false))
    expect(fake.made[0]!.close).toHaveBeenCalledTimes(1)
  })

  it('a process that dies while a request waits moves the task to Waiting with the reason', async () => {
    const fake = killable()
    const h = await harness([session({ owner: { kind: 'task', taskId: 't1' } })], { queryImpl: fake.queryImpl })
    h.store.apply((d) => void (d.tasks[0] = linkedTask('pending')))
    await h.manager.send('a', 'go #scenario:permission')
    await vi.waitFor(() => expect(h.manager.prompts('a')).toHaveLength(1))
    fake.made[0]!.kill('gone')
    await vi.waitFor(() => expect(h.manager.isOpen('a')).toBe(false))
    expect(h.store.get().tasks[0]).toMatchObject({ status: 'waiting', session: { question: 'Claude stopped with an error: gone. Respond to continue.' } })
  })

  it('a process that dies while idle leaves the task alone (negative)', async () => {
    const fake = killable()
    const h = await harness([session({ owner: { kind: 'task', taskId: 't1' } })], { queryImpl: fake.queryImpl })
    h.store.apply((d) => void (d.tasks[0] = linkedTask('review')))
    await h.manager.open('a')
    fake.made[0]!.kill('gone')
    await vi.waitFor(() => expect(h.manager.isOpen('a')).toBe(false))
    expect(h.store.get().tasks[0]).toMatchObject({ status: 'review' })
  })
})

/** The fake SDK, with the end of every turn rewritten to an error while `end.error` is set, the inbox ended at a turn's end while `end.sever` is set, tool calls held back until `end.hold` settles, and the texts the SDK pulled recorded. */
function gated() {
  const delivered: string[] = []
  const end: { error?: string; sever?: true; hold?: Promise<void> } = {}
  const queryImpl = async (): Promise<QueryImpl> =>
    ((params: { prompt: AsyncIterable<SDKUserMessage>; options?: Options }) => {
      async function* tap() {
        for await (const message of params.prompt) {
          delivered.push(message.message.content as string)
          yield message
        }
      }
      const inner = fakeQuery({ prompt: tap(), options: params.options })
      async function* messages() {
        for await (const message of inner) {
          if (message.type !== 'result') {
            // A tool call is held back until `end.hold` settles.
            if (message.type === 'assistant' && JSON.stringify(message.message.content).includes('"tool_use"')) await end.hold
            yield message
          }
          else {
            // The SDK giving up on the prompt stream: the inbox is ended, so the next delivery is refused.
            if (end.sever) await params.prompt[Symbol.asyncIterator]().return?.()
            yield end.error !== undefined ? ({ ...message, is_error: true, subtype: 'error_during_execution', result: end.error } as unknown as typeof message) : message
          }
        }
      }
      return Object.assign(messages(), { interrupt: () => inner.interrupt(), setPermissionMode: (m: never) => inner.setPermissionMode(m), setModel: (m?: string) => inner.setModel(m), close: () => inner.close() }) as unknown as Query
    }) as unknown as QueryImpl
  return { delivered, end, queryImpl }
}

type You = Extract<ChatItem, { kind: 'you' }>
const youOf = (list: ChatItem[]) => list.filter((i): i is You => i.kind === 'you')

type Harness = Awaited<ReturnType<typeof harness>>

/** A turn that is running (waiting for permission), with `texts` queued behind it. */
async function running(h: Harness, texts: string[]) {
  await h.manager.send('a', 'first #scenario:permission')
  await vi.waitFor(() => expect(h.manager.prompts('a')).toHaveLength(1))
  for (const text of texts) await h.manager.send('a', text)
}
const answerFirst = (h: Harness) => h.manager.answer('a', h.manager.prompts('a')[0]!.promptId, { allow: 'once' })

describe('paused queue (T15.10)', () => {
  it('Stop pauses the queue; nothing is delivered (AC 1)', async () => {
    const fake = gated()
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    await running(h, ['second'])
    expect(await h.manager.interrupt('a')).toBe(true)
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    const second = youOf(h.shown()).find((i) => i.text === 'second')!
    expect(second).toMatchObject({ paused: true })
    expect(second).not.toHaveProperty('queued')
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(fake.delivered).toEqual(['first #scenario:permission'])
    expect(h.record().state).toBe('idle')
  })

  it('error and usage-limit ends pause the queue in order; the error turn settles (AC 2)', async () => {
    for (const reason of ['Something broke.', "You've hit your usage limit. It resets at 5pm."]) {
      const fake = gated()
      const h = await harness([session({ owner: { kind: 'task', taskId: 't1' } })], { queryImpl: fake.queryImpl })
      h.store.apply((d) => void (d.tasks[0] = taskOf({ id: 't1', projectId: 'p1', status: 'pending', session: { kind: 'app', folder: '/work', prompt: 'Go', startedAt: 1, appSessionId: 'a' } })))
      await running(h, ['second', 'third'])
      fake.end.error = reason
      await answerFirst(h)
      await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
      expect(youOf(h.shown()).filter((i) => i.paused).map((i) => i.text)).toEqual(['second', 'third'])
      expect(youOf(h.shown()).some((i) => i.queued)).toBe(false)
      await new Promise((resolve) => setTimeout(resolve, 30))
      expect(fake.delivered).toEqual(['first #scenario:permission'])
      expect(h.store.get().tasks[0]).toMatchObject({ status: 'waiting', session: { question: `Claude stopped with an error: ${reason.replace(/\.$/, '')}. Respond to continue.` } })
    }
  })

  /** Stop on a running turn with `texts` queued behind it: they turn paused, and the process stays open. */
  async function pausedByStop(h: Harness, texts: string[]) {
    await running(h, texts)
    await h.manager.interrupt('a')
    await vi.waitFor(() => expect(h.manager.paused('a')).toHaveLength(texts.length))
    return h.manager.paused('a')
  }
  /** The same through a close: no process is left, so a send has to open one. */
  async function pausedByClose(h: Harness, texts: string[]) {
    await running(h, texts)
    await h.manager.close('a')
    return h.manager.paused('a')
  }
  /** A fake SDK whose next start throws once `breakNow` is called. */
  function breakable() {
    const fake = gated()
    let broken = false
    const queryImpl = async (): Promise<QueryImpl> => {
      const make = await fake.queryImpl()
      return ((params: Parameters<QueryImpl>[0]) => {
        if (broken) throw new Error('boom')
        return make(params)
      }) as QueryImpl
    }
    return { ...fake, queryImpl, breakNow: () => void (broken = true) }
  }
  const settled = () => new Promise((resolve) => setTimeout(resolve, 30))
  const GONE = { ok: false, status: 409, error: 'That message was already sent or removed.' }
  const ARCHIVED = { ok: false, status: 409, error: 'This project is archived. Unarchive it to continue.' }

  it('process death pauses the queue; the task still goes to Waiting (AC 3)', async () => {
    const fake = killable()
    const h = await harness([session({ owner: { kind: 'task', taskId: 't1' } })], { queryImpl: fake.queryImpl })
    h.store.apply((d) => void (d.tasks[0] = taskOf({ id: 't1', projectId: 'p1', status: 'pending', session: { kind: 'app', folder: '/work', prompt: 'Go', startedAt: 1, appSessionId: 'a' } })))
    await h.manager.send('a', 'go #scenario:slow')
    await vi.waitFor(() => expect(h.shown().some((i) => i.kind === 'activity')).toBe(true))
    await h.manager.send('a', 'second')
    await h.manager.send('a', 'third')
    fake.made[0]!.kill('claude exited with code 1')
    await vi.waitFor(() => expect(h.manager.isOpen('a')).toBe(false))
    expect(h.manager.paused('a').map((i) => i.text)).toEqual(['second', 'third'])
    expect(youOf(h.shown()).some((i) => i.queued)).toBe(false)
    expect(fake.delivered).toEqual(['go #scenario:slow'])
    expect(h.store.get().tasks[0]).toMatchObject({ status: 'waiting', session: { question: 'Claude stopped with an error: claude exited with code 1. Respond to continue.' } })
  })

  it('close pauses the queue; reopening does not deliver (AC 4)', async () => {
    const fake = gated()
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    await running(h, ['second'])
    await h.manager.close('a')
    expect(h.manager.paused('a').map((i) => i.text)).toEqual(['second'])
    expect(youOf(h.shown()).find((i) => i.text === 'second')).toMatchObject({ paused: true })
    expect(await h.manager.open('a')).toEqual({ ok: true })
    await settled()
    expect(fake.delivered).toEqual(['first #scenario:permission'])
    expect(h.manager.paused('a')).toHaveLength(1)

    // The new process numbers its items above the paused message's id: nothing it shows replaces that row.
    const pausedId = h.manager.paused('a')[0]!.id
    await h.manager.send('a', 'later #scenario:reply')
    await vi.waitFor(() => expect(fake.delivered).toEqual(['first #scenario:permission', 'later #scenario:reply', 'second']))
    const others = h.items.filter((i) => i.kind !== 'pauseLifted' && !(i.kind === 'you' && i.text === 'second'))
    expect(others.length).toBeGreaterThan(3)
    expect(others.map((i) => i.id)).not.toContain(pausedId)
  })

  it('normal end and an answered request keep delivering without settling (AC 5)', async () => {
    const fake = gated()
    const events: SessionEvent[] = []
    const h = await harness([session({ owner: { kind: 'task', taskId: 't1' } })], { queryImpl: fake.queryImpl, publishEvent: (e) => events.push(e) })
    h.store.apply((d) => void (d.tasks[0] = taskOf({ id: 't1', projectId: 'p1', status: 'pending', session: { kind: 'app', folder: '/work', prompt: 'Go', startedAt: 1, appSessionId: 'a' } })))
    await running(h, ['second #scenario:slow'])
    await answerFirst(h)
    await vi.waitFor(() => expect(fake.delivered).toEqual(['first #scenario:permission', 'second #scenario:slow']))
    expect(h.manager.paused('a')).toEqual([])
    expect(youOf(h.shown()).find((i) => i.text === 'second #scenario:slow')).not.toHaveProperty('queued')
    expect(h.store.get().tasks[0]!.status).toBe('progress')
    expect(h.store.get().tasks[0]!.history.map((e) => e.status)).toEqual(['progress', 'waiting', 'progress'])
    expect(events.map((e) => e.kind)).toEqual(['question'])
    await h.manager.close('a')
  })

  it('sendPaused lifts the pause: the others queue and follow (AC 6)', async () => {
    const fake = gated()
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    const [a, b] = await pausedByStop(h, ['A #scenario:reply', 'B #scenario:reply'])
    expect(await h.manager.sendPaused('a', b!.id)).toEqual({ ok: true })
    expect(h.shown().find((i) => i.id === b!.id)).toMatchObject({ kind: 'you', text: 'B #scenario:reply' })
    expect(h.shown().find((i) => i.id === b!.id)).not.toHaveProperty('paused')
    expect(h.shown().find((i) => i.id === a!.id)).toMatchObject({ queued: true, text: 'A #scenario:reply' })
    expect(h.shown().find((i) => i.id === a!.id)).not.toHaveProperty('paused')
    expect(h.items.filter((i) => i.kind === 'pauseLifted')).toEqual([expect.objectContaining({ count: 1, by: 'send-one' })])
    await vi.waitFor(() => expect(fake.delivered).toEqual(['first #scenario:permission', 'B #scenario:reply', 'A #scenario:reply']))
    await vi.waitFor(() => expect(h.record().state).toBe('idle'))
    expect(h.manager.paused('a')).toEqual([])
  })

  it('a message from the box lifts the pause; Stop re-pauses (AC 7)', async () => {
    const normal = gated()
    const h = await harness([session()], { queryImpl: normal.queryImpl })
    await pausedByStop(h, ['A #scenario:reply', 'B #scenario:reply'])
    expect(await h.manager.send('a', 'C #scenario:reply')).toEqual({ ok: true })
    expect(h.items.filter((i) => i.kind === 'pauseLifted')).toEqual([expect.objectContaining({ count: 2, by: 'message' })])
    await vi.waitFor(() => expect(normal.delivered).toEqual(['first #scenario:permission', 'C #scenario:reply', 'A #scenario:reply', 'B #scenario:reply']))

    const stopped = gated()
    const g = await harness([session()], { queryImpl: stopped.queryImpl })
    await pausedByStop(g, ['A #scenario:reply', 'B #scenario:reply'])
    await g.manager.send('a', 'C #scenario:slow')
    await vi.waitFor(() => expect(g.shown().some((i) => i.kind === 'activity' && !i.done)).toBe(true))
    expect(g.manager.paused('a')).toEqual([])
    await g.manager.interrupt('a')
    await vi.waitFor(() => expect(g.manager.paused('a').map((i) => i.text)).toEqual(['A #scenario:reply', 'B #scenario:reply']))
    await settled()
    expect(stopped.delivered).toEqual(['first #scenario:permission', 'C #scenario:slow'])
  })

  it('resume sends in order; Stop pauses the rest again (AC 8)', async () => {
    const normal = gated()
    const h = await harness([session()], { queryImpl: normal.queryImpl })
    await pausedByStop(h, ['A #scenario:reply', 'B #scenario:reply', 'C #scenario:reply'])
    expect(await h.manager.resume('a')).toEqual({ ok: true })
    expect(h.items.filter((i) => i.kind === 'pauseLifted')).toEqual([expect.objectContaining({ count: 2, by: 'resume' })])
    await vi.waitFor(() => expect(normal.delivered).toEqual(['first #scenario:permission', 'A #scenario:reply', 'B #scenario:reply', 'C #scenario:reply']))

    const stopped = gated()
    const g = await harness([session()], { queryImpl: stopped.queryImpl })
    await pausedByStop(g, ['A #scenario:slow', 'B #scenario:reply', 'C #scenario:reply'])
    await g.manager.resume('a')
    await vi.waitFor(() => expect(g.shown().some((i) => i.kind === 'activity' && !i.done)).toBe(true))
    await g.manager.interrupt('a')
    await vi.waitFor(() => expect(g.manager.paused('a').map((i) => i.text)).toEqual(['B #scenario:reply', 'C #scenario:reply']))
    await settled()
    expect(stopped.delivered).toEqual(['first #scenario:permission', 'A #scenario:slow'])
  })

  it('resume with nothing paused sends nothing (negative)', async () => {
    const fake = gated()
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    expect(await h.manager.resume('a')).toEqual({ ok: true })
    expect(h.manager.isOpen('a')).toBe(false)
    expect(fake.delivered).toEqual([])
  })

  it('a failed send lifts nothing (AC 9)', async () => {
    const fake = breakable()
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    const [a, b] = await pausedByClose(h, ['A', 'B'])
    fake.breakNow()
    expect(await h.manager.sendPaused('a', a!.id)).toMatchObject({ ok: false, status: 422, reason: "Claude couldn't be started" })
    expect(h.manager.paused('a').map((i) => [i.id, i.text])).toEqual([[a!.id, 'A'], [b!.id, 'B']])
    expect(h.manager.paused('a')[0]).toMatchObject({ paused: true, sendError: "Claude couldn't be started" })
    expect(h.manager.paused('a')[1]).not.toHaveProperty('sendError')
    expect(await h.manager.send('a', 'from the box')).toMatchObject({ ok: false, status: 422 })
    expect(h.manager.paused('a')).toHaveLength(2)
    expect(h.items.some((i) => i.kind === 'pauseLifted')).toBe(false)
    expect(fake.delivered).toEqual(['first #scenario:permission'])
    // Editing clears the failure note.
    await h.manager.editMessage('a', a!.id, 'A again')
    expect(h.manager.paused('a')[0]).not.toHaveProperty('sendError')
  })

  it('a send that finds the folder missing leaves every message paused without a send error (AC 9, R-OS-11)', async () => {
    const fake = gated()
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    const [a] = await pausedByClose(h, ['A'])
    rmSync(folder, { recursive: true, force: true })
    expect(await h.manager.sendPaused('a', a!.id)).toMatchObject({ ok: false, status: 422, reason: "Playground's folder isn't on this machine any more" })
    expect(h.manager.paused('a')).toHaveLength(1)
    expect(h.manager.paused('a')[0]).not.toHaveProperty('sendError')
    expect(await h.manager.resume('a')).toMatchObject({ ok: false, status: 422 })
    expect(h.manager.paused('a')[0]).not.toHaveProperty('sendError')
  })

  it('editMessage replaces text in place for paused and queued; blank refused; sent refused (AC 10)', async () => {
    const fake = gated()
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    await running(h, ['second', 'third'])
    const second = youOf(h.shown()).find((i) => i.text === 'second')!
    expect(await h.manager.editMessage('a', second.id, 'second, edited')).toEqual({ ok: true })
    expect(h.shown().find((i) => i.id === second.id)).toMatchObject({ text: 'second, edited', queued: true })
    expect(fake.delivered).toEqual(['first #scenario:permission'])
    expect(await h.manager.editMessage('a', second.id, '   ')).toEqual({ ok: false, status: 400, error: 'Write a message first.' })
    expect(h.shown().find((i) => i.id === second.id)).toMatchObject({ text: 'second, edited' })

    await h.manager.interrupt('a')
    await vi.waitFor(() => expect(h.manager.paused('a')).toHaveLength(2))
    expect(await h.manager.editMessage('a', second.id, 'second, again')).toEqual({ ok: true })
    expect(h.manager.paused('a').map((i) => i.text)).toEqual(['second, again', 'third'])
    expect(h.manager.paused('a')[0]).toMatchObject({ id: second.id, paused: true })
    await settled()
    expect(fake.delivered).toEqual(['first #scenario:permission'])

    const sent = youOf(h.shown()).find((i) => i.text === 'first #scenario:permission')!
    expect(await h.manager.editMessage('a', sent.id, 'too late')).toEqual(GONE)
    expect(await h.manager.editMessage('nope', second.id, 'x')).toMatchObject({ ok: false, status: 404 })
  })

  it('removeMessage drops paused and queued; second call 409 (AC 11)', async () => {
    const fake = gated()
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    await running(h, ['queued one', 'queued two'])
    const [one, two] = youOf(h.shown()).filter((i) => i.queued)
    expect(await h.manager.removeMessage('a', one!.id)).toEqual({ ok: true })
    expect(h.items.at(-1)).toMatchObject({ kind: 'removed', id: one!.id })
    expect(h.manager.items('a').some((i) => i.id === one!.id)).toBe(false)
    expect(await h.manager.removeMessage('a', one!.id)).toEqual(GONE)

    await h.manager.interrupt('a')
    await vi.waitFor(() => expect(h.manager.paused('a')).toHaveLength(1))
    expect(await h.manager.removeMessage('a', two!.id)).toEqual({ ok: true })
    expect(h.items.at(-1)).toMatchObject({ kind: 'removed', id: two!.id })
    expect(h.manager.paused('a')).toEqual([])
    expect(await h.manager.removeMessage('a', two!.id)).toEqual(GONE)
    await settled()
    expect(fake.delivered).toEqual(['first #scenario:permission'])
  })

  it('removeAllPaused removes all paused, once (AC 12)', async () => {
    const fake = gated()
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    const paused = await pausedByStop(h, ['A', 'B', 'C'])
    expect(await h.manager.removeAllPaused('a')).toEqual({ ok: true, removed: 3 })
    expect(h.items.filter((i) => i.kind === 'removed').map((i) => i.id)).toEqual(paused.map((i) => i.id))
    expect(h.manager.paused('a')).toEqual([])
    const emitted = h.items.length
    expect(await h.manager.removeAllPaused('a')).toEqual({ ok: true, removed: 0 })
    expect(h.items).toHaveLength(emitted)
  })

  it('failed first delivery on resume keeps all paused with sendError (AC 13)', async () => {
    const fake = breakable()
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    const paused = await pausedByClose(h, ['A', 'B', 'C'])
    fake.breakNow()
    expect(await h.manager.resume('a')).toMatchObject({ ok: false, status: 422 })
    expect(h.manager.paused('a').map((i) => i.id)).toEqual(paused.map((i) => i.id))
    expect(h.manager.paused('a')[0]).toMatchObject({ sendError: "Claude couldn't be started" })
    expect(h.manager.paused('a')[1]).not.toHaveProperty('sendError')
    expect(fake.delivered).toEqual(['first #scenario:permission'])
    expect(h.items.some((i) => i.kind === 'pauseLifted')).toBe(false)
  })

  it('double sendPaused delivers once (AC 14)', async () => {
    const fake = gated()
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    const [a] = await pausedByClose(h, ['A #scenario:reply'])
    const results = await Promise.all([h.manager.sendPaused('a', a!.id), h.manager.sendPaused('a', a!.id)])
    expect(results).toEqual([{ ok: true }, GONE])
    await vi.waitFor(() => expect(h.record().state).toBe('idle'))
    expect(fake.delivered).toEqual(['first #scenario:permission', 'A #scenario:reply'])
  })

  it('sendPaused of a message a lift already queued answers ok and leaves it in place (AC 6, race)', async () => {
    const fake = gated()
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    const [a, b] = await pausedByStop(h, ['A #scenario:reply', 'B #scenario:reply'])
    await h.manager.sendPaused('a', b!.id)
    expect(await h.manager.sendPaused('a', a!.id)).toEqual({ ok: true })
    await vi.waitFor(() => expect(fake.delivered).toEqual(['first #scenario:permission', 'B #scenario:reply', 'A #scenario:reply']))
  })

  it('two paused messages sent at once: the first starts the turn, the second joins the queue (race)', async () => {
    const fake = gated()
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    const [a, b] = await pausedByClose(h, ['A #scenario:reply', 'B #scenario:reply'])
    expect(await Promise.all([h.manager.sendPaused('a', a!.id), h.manager.sendPaused('a', b!.id)])).toEqual([{ ok: true }, { ok: true }])
    await vi.waitFor(() => expect(fake.delivered).toEqual(['first #scenario:permission', 'A #scenario:reply', 'B #scenario:reply']))
    expect(h.manager.paused('a')).toEqual([])
    expect(h.items.filter((i) => i.kind === 'pauseLifted')).toEqual([])
  })

  it('idle close keeps paused messages (AC 15)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const fake = gated()
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    const paused = await pausedByStop(h, ['A'])
    await vi.advanceTimersByTimeAsync(IDLE_CLOSE_MS)
    expect(h.manager.isOpen('a')).toBe(false)
    expect(h.manager.paused('a')).toEqual(paused)
    expect(fake.delivered).toEqual(['first #scenario:permission'])
  })

  it('archived project refuses every paused operation; unarchive allows (AC 16)', async () => {
    const fake = gated()
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    const [a] = await pausedByStop(h, ['A'])
    h.store.apply((d) => void (d.projects[0]!.closedAt = 5))
    expect(await h.manager.sendPaused('a', a!.id)).toEqual(ARCHIVED)
    expect(await h.manager.resume('a')).toEqual(ARCHIVED)
    expect(await h.manager.editMessage('a', a!.id, 'x')).toEqual(ARCHIVED)
    expect(await h.manager.removeMessage('a', a!.id)).toEqual(ARCHIVED)
    expect(await h.manager.removeAllPaused('a')).toEqual(ARCHIVED)
    expect(h.manager.paused('a')).toHaveLength(1)
    h.store.apply((d) => void delete d.projects[0]!.closedAt)
    expect(await h.manager.editMessage('a', a!.id, 'edited')).toEqual({ ok: true })
    expect(await h.manager.removeMessage('a', a!.id)).toEqual({ ok: true })
  })

  it("T15.13 an archived project's session refuses send, interrupt and reopen; nothing queued (BUG-093 AC 1, 2)", async () => {
    const fake = gated()
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    await running(h, [])
    const before = h.shown().length
    h.store.apply((d) => void (d.projects[0]!.closedAt = 5))
    expect(await h.manager.send('a', 'y')).toEqual(ARCHIVED)
    expect(h.manager.archivedRefusal('a')).toEqual(ARCHIVED)
    expect(h.shown()).toHaveLength(before)
    expect(fake.delivered).toEqual(['first #scenario:permission'])

    await h.manager.close('a')
    expect(h.manager.isOpen('a')).toBe(false)
    expect(await h.manager.send('a', 'z')).toEqual(ARCHIVED)
    expect(await h.manager.open('a')).toEqual(ARCHIVED)
    await settled()
    expect(h.manager.isOpen('a')).toBe(false)
    expect(fake.delivered).toEqual(['first #scenario:permission'])
  })

  it('T15.13 unarchived works again; a general conversation and an unknown session are not refused (AC 5, 6)', async () => {
    const fake = gated()
    const h = await harness([session(), session({ id: 'g', owner: { kind: 'general' } })], { queryImpl: fake.queryImpl })
    h.store.apply((d) => void (d.projects[0]!.closedAt = 5))
    expect(await h.manager.send('a', 'blocked')).toEqual(ARCHIVED)
    expect(h.manager.archivedRefusal('g')).toBeUndefined()
    expect(h.manager.archivedRefusal('nope')).toBeUndefined()
    expect(await h.manager.send('g', 'hello #scenario:reply')).toEqual({ ok: true })
    h.store.apply((d) => void delete d.projects[0]!.closedAt)
    expect(h.manager.archivedRefusal('a')).toBeUndefined()
    expect(await h.manager.send('a', 'ok #scenario:reply')).toEqual({ ok: true })
  })

  it("heldMessages counts an archived project's messages and drops a deleted session's (AC 17)", async () => {
    const fake = gated()
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    expect(h.manager.heldMessages()).toBe(0)
    await pausedByStop(h, ['A', 'B'])
    h.store.apply((d) => void (d.projects[0]!.closedAt = 5))
    expect(h.manager.heldMessages()).toBe(2)

    // The helper's idle watch stays put while one is held, and the project is archived.
    const onIdle = vi.fn()
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    const stop = watchIdle({ idleMs: IDLE_MS, clients: () => 0, processes: () => 0, held: () => h.manager.heldMessages(), onIdle })
    await vi.advanceTimersByTimeAsync(30 * 60_000)
    expect(onIdle).not.toHaveBeenCalled()
    h.store.apply((d) => void delete d.projects[0]!.closedAt)
    for (const { id } of h.manager.paused('a')) await h.manager.removeMessage('a', id)
    await vi.advanceTimersByTimeAsync(11 * 60_000)
    expect(onIdle).toHaveBeenCalledTimes(1)
    stop()
  })

  it("a deleted session's paused messages are dropped, not counted (AC 17)", async () => {
    const fake = gated()
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    await pausedByStop(h, ['A', 'B'])
    expect(h.manager.heldMessages()).toBe(2)
    h.store.apply((d) => void (d.sessions = []))
    expect(h.manager.paused('a')).toHaveLength(2)
    expect(h.manager.heldMessages()).toBe(0)
    expect(h.manager.paused('a')).toEqual([])
  })

  it('messages being sent while the process opens still count as held (CR15.10-03)', async () => {
    const fake = gated()
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    const [a] = await pausedByClose(h, ['A #scenario:reply', 'B #scenario:reply'])
    expect(h.manager.heldMessages()).toBe(2)
    const sending = h.manager.sendPaused('a', a!.id)
    expect(h.manager.heldMessages()).toBe(2)
    await sending
    expect(h.manager.heldMessages()).toBe(0)
  })

  it('failed delivery after a normal end settles the skipped result (AC 18)', async () => {
    const fake = gated()
    const h = await harness([session({ owner: { kind: 'task', taskId: 't1' } })], { queryImpl: fake.queryImpl })
    h.store.apply((d) => void (d.tasks[0] = taskOf({ id: 't1', projectId: 'p1', status: 'pending', session: { kind: 'app', folder: '/work', prompt: 'Go', startedAt: 1, appSessionId: 'a' } })))
    await running(h, ['second'])
    fake.end.sever = true
    await answerFirst(h)
    await vi.waitFor(() => expect(h.store.get().tasks[0]!.status).toBe('review'))
    expect(h.manager.paused('a')).toHaveLength(1)
    expect(h.manager.paused('a')[0]).toMatchObject({ text: 'second', paused: true, sendError: expect.any(String) })
  })

  it('a tool start after Juan moved the card releases it (wiring, CR15.06-03)', async () => {
    const fake = gated()
    let release: () => void = () => {}
    fake.end.hold = new Promise<void>((resolve) => (release = resolve))
    const h = await harness([session({ owner: { kind: 'task', taskId: 't1' } })], { queryImpl: fake.queryImpl })
    h.store.apply((d) => void (d.tasks[0] = taskOf({ id: 't1', projectId: 'p1', status: 'pending', session: { kind: 'app', folder: '/work', prompt: 'Go', startedAt: 1, appSessionId: 'a' } })))
    await h.manager.send('a', 'go #scenario:slow')
    await vi.waitFor(() => expect(h.store.get().tasks[0]!.status).toBe('progress'))
    h.store.apply((d) => {
      d.tasks[0]!.status = 'pending'
      d.tasks[0]!.session!.manualMoveAt = Date.now()
    })
    await settled()
    expect(h.store.get().tasks[0]!.status).toBe('pending')
    release()
    await vi.waitFor(() => expect(h.store.get().tasks[0]!.status).toBe('progress'))
    await h.manager.close('a')
  })
})

describe('what the routes need from the manager (T15.07)', () => {
  /** The fake SDK with its mode and model calls recorded. */
  function recording() {
    const calls: string[] = []
    const queryImpl = async (): Promise<QueryImpl> =>
      ((params: { prompt: AsyncIterable<SDKUserMessage>; options?: Options }) => {
        const inner = fakeQuery({ prompt: params.prompt, options: params.options })
        return Object.assign(inner, {
          setPermissionMode: async (mode: string) => void calls.push(`mode:${mode}`),
          setModel: async (model?: string) => void calls.push(`model:${model}`),
        }) as unknown as Query
      }) as unknown as QueryImpl
    return { calls, queryImpl }
  }

  it('retune hands an open process the new mode and model, and a session with no process nothing (AC 4)', async () => {
    const fake = recording()
    const h = await harness([session(), session({ id: 'b', claudeSessionId: 'claude-b' })], { queryImpl: fake.queryImpl })
    expect(await h.manager.retune('b', { permissionMode: 'plan' })).toEqual({ ok: true })
    expect(fake.calls).toEqual([])

    await h.manager.open('a')
    expect(await h.manager.retune('a', { permissionMode: 'plan' })).toEqual({ ok: true })
    expect(await h.manager.retune('a', { model: 'claude-opus-4-5' })).toEqual({ ok: true })
    expect(await h.manager.retune('a', { model: undefined })).toEqual({ ok: true })
    expect(fake.calls).toEqual(['mode:plan', 'model:claude-opus-4-5', 'model:undefined'])
  })

  it('retune answers with the reason the process gave when it refuses the change (negative, T16.06 AC 7)', async () => {
    const h = await harness([session()], {
      queryImpl: async () =>
        ((params: { prompt: AsyncIterable<SDKUserMessage>; options?: Options }) =>
          Object.assign(fakeQuery({ prompt: params.prompt, options: params.options }), {
            setPermissionMode: async () => {
              throw new Error('closed')
            },
          })) as unknown as QueryImpl,
    })
    await h.manager.open('a')
    expect(await h.manager.retune('a', { permissionMode: 'plan' })).toEqual({ ok: false, reason: 'closed' })
  })

  it('models lists what the open process supports, and nothing for a session with no process (T16.06)', async () => {
    const h = await harness([session(), session({ id: 'b', claudeSessionId: 'claude-b' })], {
      queryImpl: async () =>
        ((params: { prompt: AsyncIterable<SDKUserMessage>; options?: Options }) =>
          Object.assign(fakeQuery({ prompt: params.prompt, options: params.options }), {
            supportedModels: async () => [
              { value: 'default', displayName: 'Default (recommended)', description: 'Use the default model' },
              { value: 'opus', displayName: 'Opus', description: 'Most capable' },
            ],
          })) as unknown as QueryImpl,
    })
    expect(await h.manager.models('a')).toEqual([])
    await h.manager.open('a')
    expect(await h.manager.models('a')).toEqual([
      { value: 'default', label: 'Default (recommended)', desc: 'Use the default model' },
      { value: 'opus', label: 'Opus', desc: 'Most capable' },
    ])
    expect(await h.manager.models('b')).toEqual([])
  })

  it('models answers nothing when the process cannot say (negative, T16.06)', async () => {
    const h = await harness([session()], {
      queryImpl: async () =>
        ((params: { prompt: AsyncIterable<SDKUserMessage>; options?: Options }) =>
          Object.assign(fakeQuery({ prompt: params.prompt, options: params.options }), {
            supportedModels: async () => {
              throw new Error('not ready')
            },
          })) as unknown as QueryImpl,
    })
    await h.manager.open('a')
    expect(await h.manager.models('a')).toEqual([])
  })

  it('onLive tells each change of the turn (working, the activity, none at its end) and onPrompts the pending requests', async () => {
    const lives: Array<[string, string, string | undefined]> = []
    const prompts: Array<[string, string[]]> = []
    const h = await harness([session()], {
      onLive: (id, entry) => lives.push([id, entry.state, 'activity' in entry ? entry.activity : undefined]),
      onPrompts: (id, pending) => prompts.push([id, pending.map((p) => p.kind)]),
    })
    await h.manager.send('a', 'go #scenario:permission')
    await vi.waitFor(() => expect(h.manager.prompts('a')).toHaveLength(1))
    expect(prompts).toEqual([['a', ['permission']]])
    expect(lives.map((l) => l[1])).toContain('working')
    expect(lives.at(-1)).toEqual(['a', 'waiting', 'Waiting for your answer'])
    expect(h.manager.liveOf('a')).toMatchObject({ state: 'waiting' })

    await h.manager.answer('a', h.manager.prompts('a')[0]!.promptId, { allow: 'once' })
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    expect(prompts.at(-1)).toEqual(['a', []])
    expect(lives.at(-1)).toEqual(['a', 'none', undefined])
    expect(h.manager.liveOf('a')).toBeUndefined()
  })

  it('closeAll ends every open process and pauses what was queued', async () => {
    const h = await harness([session(), session({ id: 'b', claudeSessionId: 'claude-b' })])
    await h.manager.send('a', 'go #scenario:slow')
    await h.manager.send('a', 'queued')
    await h.manager.open('b')
    await h.manager.closeAll()
    expect(h.manager.isOpen('a') || h.manager.isOpen('b')).toBe(false)
    expect(h.manager.paused('a').map((i) => i.text)).toEqual(['queued'])
    expect(h.delivered).toEqual(['go #scenario:slow'])
  })

  it('T20.11 stopAll and archive close emit no interrupted result item; Juan\'s Stop still does (AC 1, AC 2, AC 3)', async () => {
    const h = await harness([session(), session({ id: 'b', claudeSessionId: 'claude-b' }), session({ id: 'c', claudeSessionId: 'claude-c' })])
    await h.manager.send('c', 'go #scenario:slow')
    await vi.waitFor(() => expect(h.shown().some((i) => i.kind === 'activity')).toBe(true))
    expect(await h.manager.interrupt('c')).toBe(true)
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    await h.manager.send('a', 'go #scenario:slow')
    await h.manager.send('b', 'go #scenario:slow')
    await vi.waitFor(() => expect(h.record('b').state).toBe('working'))
    await h.manager.close('b', { reason: 'archive' })
    await h.manager.stopAll()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(ended(h.shown())).toBe(1)
    expect(h.record('a').state).toBe('stopped')
    expect(h.record('b').state).toBe('stopped')
  })

  it('T20.03 stopAll ends every open process and every owned tree, and an idle session stays idle', async () => {
    const h = await harness([session(), session({ id: 'b', claudeSessionId: 'claude-b' })])
    const stopTrees = vi.spyOn(h.owned, 'stopAll')
    await h.manager.send('a', 'go #scenario:slow')
    await h.manager.send('a', 'queued')
    await h.manager.open('b')
    await h.manager.stopAll()
    expect(h.manager.isOpen('a') || h.manager.isOpen('b')).toBe(false)
    expect(h.record('a').state).toBe('stopped')
    expect(h.record('b').state).toBe('idle')
    expect(stopTrees).toHaveBeenCalledWith('helper-stop')
    // Nothing is written into the conversation about the pending requests: those items die with the helper.
    expect(h.items.some((item) => item.kind === 'cancelled')).toBe(false)
    expect(h.manager.paused('a').map((i) => i.text)).toEqual(['queued'])
  })
})

describe('stopAll force (T20.06)', () => {
  it('kills the owned trees first and never waits on the spawner stdin close and grace period (CR20.06-03)', async () => {
    const h = await harness([session()])
    const order: string[] = []
    vi.spyOn(h.owned, 'stopAll').mockImplementation(async () => void order.push('kill'))
    // A process that ignores stdin: the spawner would wait its 3 s grace before it killed anything.
    ;(h.spawner.stop as ReturnType<typeof vi.fn>).mockImplementation(() => new Promise<boolean>(() => order.push('spawner.stop')))
    await h.manager.send('a', 'go #scenario:slow')
    const started = Date.now()
    await h.manager.stopAll({ force: true })
    expect(order.slice(0, 1)).toEqual(['kill'])
    expect(h.spawner.stop).not.toHaveBeenCalled()
    expect(Date.now() - started).toBeLessThan(1000)
    expect(h.manager.isOpen('a')).toBe(false)
    expect(h.record('a').state).toBe('stopped')
  })

  it('a plain stopAll still gives the process its graceful stop', async () => {
    const h = await harness([session()])
    await h.manager.send('a', 'go #scenario:slow')
    await h.manager.stopAll()
    expect(h.spawner.stop).toHaveBeenCalledTimes(1)
  })
})

describe('edit hold (T15.11)', () => {
  const idOf = (h: Harness, text: string) => youOf(h.shown()).find((i) => i.text === text)!.id
  const settled = () => new Promise((resolve) => setTimeout(resolve, 30))
  const taskHarness = async (extra: Partial<ManagerDeps> = {}) => {
    const h = await harness([session({ owner: { kind: 'task', taskId: 't1' } })], extra)
    h.store.apply((d) => void (d.tasks[0] = taskOf({ id: 't1', projectId: 'p1', status: 'pending', session: { kind: 'app', folder: '/work', prompt: 'Go', startedAt: 1, appSessionId: 'a' } })))
    return h
  }

  it('a hold makes the queue wait; Save sends the new text now (AC 1)', async () => {
    const h = await taskHarness()
    await running(h, ['A', 'B'])
    const a = idOf(h, 'A')
    expect(await h.manager.holdMessage('a', a)).toMatchObject({ ok: true, until: expect.any(Number) })
    await answerFirst(h)
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    await settled()
    expect(h.delivered).toEqual(['first #scenario:permission'])
    expect(youOf(h.shown()).filter((i) => i.queued).map((i) => i.text)).toEqual(['A', 'B'])
    expect(h.store.get().tasks[0]!.status).toBe('progress')
    expect(h.manager.liveOf('a')).toBeUndefined()

    expect(await h.manager.editMessage('a', a, 'new')).toEqual({ ok: true })
    await vi.waitFor(() => expect(h.delivered).toEqual(['first #scenario:permission', 'new']))
    expect(youOf(h.shown()).find((i) => i.id === a)).toMatchObject({ text: 'new' })
    expect(youOf(h.shown()).find((i) => i.id === a)).not.toHaveProperty('queued')
    expect(youOf(h.shown()).find((i) => i.text === 'B')).toMatchObject({ queued: true })
  })

  it('messages ahead of a hold still go; Cancel lets it go (AC 2)', async () => {
    const h = await harness()
    await running(h, ['A', 'B'])
    const b = idOf(h, 'B')
    expect((await h.manager.holdMessage('a', b)).ok).toBe(true)
    await answerFirst(h)
    await vi.waitFor(() => expect(h.delivered).toEqual(['first #scenario:permission', 'A']))
    await vi.waitFor(() => expect(ended(h.shown())).toBe(2))
    await settled()
    expect(h.delivered).toEqual(['first #scenario:permission', 'A'])
    expect(youOf(h.shown()).find((i) => i.id === b)).toMatchObject({ queued: true })

    expect(await h.manager.releaseHold('a', b)).toEqual({ ok: true })
    await vi.waitFor(() => expect(h.delivered).toEqual(['first #scenario:permission', 'A', 'B']))
  })

  it('Stop drops the hold and pauses the message (AC 3, negative)', async () => {
    const fake = gated()
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    await running(h, ['A', 'B'])
    const a = idOf(h, 'A')
    expect((await h.manager.holdMessage('a', a)).ok).toBe(true)
    await h.manager.interrupt('a')
    await vi.waitFor(() => expect(h.manager.paused('a')).toHaveLength(2))
    expect(h.manager.paused('a').map((i) => i.text)).toEqual(['A', 'B'])
    expect(await h.manager.editMessage('a', a, 'new')).toEqual({ ok: true })
    await settled()
    expect(fake.delivered).toEqual(['first #scenario:permission'])
    expect(h.manager.paused('a').map((i) => i.text)).toEqual(['new', 'B'])
  })

  it('hold after Claude took it answers taken, and sets nothing (AC 4, negative)', async () => {
    const h = await harness()
    await running(h, ['A'])
    const a = idOf(h, 'A')
    await answerFirst(h)
    await vi.waitFor(() => expect(h.delivered).toEqual(['first #scenario:permission', 'A']))
    expect(await h.manager.holdMessage('a', a)).toEqual({ ok: false, status: 409, code: 'taken', error: 'Claude already has this message.' })
    expect(await h.manager.holdMessage('a', 'a:you:99')).toEqual({ ok: false, status: 409, error: 'That message was already sent or removed.' })
    expect(await h.manager.holdMessage('nope', a)).toMatchObject({ ok: false, status: 404 })
  })

  it('a hold on a paused message answers ok and changes nothing', async () => {
    const fake = gated()
    const h = await harness([session()], { queryImpl: fake.queryImpl })
    await running(h, ['A'])
    await h.manager.interrupt('a')
    await vi.waitFor(() => expect(h.manager.paused('a')).toHaveLength(1))
    const a = h.manager.paused('a')[0]!.id
    expect((await h.manager.holdMessage('a', a)).ok).toBe(true)
    expect(await h.manager.releaseHold('a', a)).toEqual({ ok: true })
    await settled()
    expect(h.manager.paused('a').map((i) => i.text)).toEqual(['A'])
    expect(fake.delivered).toEqual(['first #scenario:permission'])
  })

  it('an unrenewed hold lapses after 120 s (AC 5)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const h = await harness()
    await running(h, ['A'])
    await h.manager.holdMessage('a', idOf(h, 'A'))
    await answerFirst(h)
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    await vi.advanceTimersByTimeAsync(119_000)
    expect(h.delivered).toEqual(['first #scenario:permission'])
    await vi.advanceTimersByTimeAsync(1000)
    await vi.waitFor(() => expect(h.delivered).toEqual(['first #scenario:permission', 'A']))
  })

  it('renews every 30 s keep the hold past 5 minutes (AC 5, negative)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const h = await harness()
    await running(h, ['A'])
    const a = idOf(h, 'A')
    await h.manager.holdMessage('a', a)
    await answerFirst(h)
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    for (let i = 0; i < 12; i++) {
      await vi.advanceTimersByTimeAsync(30_000)
      expect((await h.manager.holdMessage('a', a)).ok).toBe(true)
    }
    expect(h.delivered).toEqual(['first #scenario:permission'])
    expect(h.manager.isOpen('a')).toBe(true)
  })

  it('a hold keeps the 10-minute close away and the helper count unchanged (AC 6, negative)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const h = await harness()
    await running(h, ['A'])
    const a = idOf(h, 'A')
    const before = h.manager.heldMessages()
    await h.manager.holdMessage('a', a)
    expect(h.manager.heldMessages()).toBe(before)
    await answerFirst(h)
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    // Renewed, so the hold itself does not lapse before the close would have run.
    for (let i = 0; i < 25; i++) {
      await vi.advanceTimersByTimeAsync(30_000)
      await h.manager.holdMessage('a', a)
    }
    expect(h.manager.isOpen('a')).toBe(true)
    expect(h.spawner.stop).not.toHaveBeenCalled()
  })

  it('removing the held message lets the next one go', async () => {
    const h = await harness()
    await running(h, ['A', 'B'])
    const a = idOf(h, 'A')
    await h.manager.holdMessage('a', a)
    await answerFirst(h)
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    expect(await h.manager.removeMessage('a', a)).toEqual({ ok: true })
    await vi.waitFor(() => expect(h.delivered).toEqual(['first #scenario:permission', 'B']))
  })

  it('holding another message moves the hold; the first goes on', async () => {
    const h = await harness()
    await running(h, ['A', 'B'])
    const [a, b] = [idOf(h, 'A'), idOf(h, 'B')]
    await h.manager.holdMessage('a', a)
    await answerFirst(h)
    await vi.waitFor(() => expect(ended(h.shown())).toBe(1))
    await h.manager.holdMessage('a', b)
    await vi.waitFor(() => expect(h.delivered).toEqual(['first #scenario:permission', 'A']))
    await vi.waitFor(() => expect(ended(h.shown())).toBe(2))
    await settled()
    expect(h.delivered).toHaveLength(2)
  })

  it('closing the process drops the hold timer and pauses the message', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const open = async (hold: boolean) => {
      const h = await harness()
      await running(h, ['A'])
      if (hold) await h.manager.holdMessage('a', idOf(h, 'A'))
      await h.manager.close('a')
      expect(h.manager.paused('a').map((i) => i.text)).toEqual(['A'])
      return vi.getTimerCount()
    }
    const without = await open(false)
    vi.clearAllTimers()
    expect(await open(true)).toBe(without)
  })
})

describe('chat manager accounts (T21.03)', () => {
  const WORK = 'acc-work0001'
  const accountsHome = (id: string) => path.join(home, 'data', 'claude-accounts', id, 'home')
  const setup = (h: Awaited<ReturnType<typeof harness>>, { signedIn = 'yes' as 'yes' | 'no', project = {} as Partial<Project> } = {}) => {
    // The fake SDK writes its transcript there; the real CLI makes the folder itself.
    mkdirSync(accountsHome(WORK), { recursive: true })
    h.store.apply((draft) => {
      draft.settings.claudeAccounts = [{ id: WORK, label: 'Work', addedAt: 1, signedIn }]
      Object.assign(draft.projects[0]!, project)
    })
  }

  it('T21.03 the chat spawn carries the session account home and still strips the API keys (AC 1, 9)', async () => {
    const host = hostEnv({ ...process.env, CC_CLAUDE_HOME: home, ANTHROPIC_API_KEY: 'sk-secret', ANTHROPIC_AUTH_TOKEN: 'tok', CLAUDE_CONFIG_DIR: 'C:\\x' })
    const h = await harness([session({ accountId: WORK })], { host })
    setup(h)
    await h.manager.open('a')
    const env = h.calls[0]!.env!
    expect(env.CLAUDE_CONFIG_DIR).toBe(accountsHome(WORK))
    expect(env).not.toHaveProperty('ANTHROPIC_API_KEY')
    expect(env).not.toHaveProperty('ANTHROPIC_AUTH_TOKEN')
    expect(h.record().accountId).toBe(WORK)
  })

  it('T21.03 System default leaves an inherited CLAUDE_CONFIG_DIR alone and adds none otherwise (AC 8)', async () => {
    const inherited = await harness([session()], { host: hostEnv({ ...process.env, CC_CLAUDE_HOME: home, CLAUDE_CONFIG_DIR: 'C:\\x' }) })
    await inherited.manager.open('a')
    expect(inherited.calls[0]!.env!.CLAUDE_CONFIG_DIR).toBe('C:\\x')
    const { CLAUDE_CONFIG_DIR: _none, ...clean } = process.env
    const none = await harness([session()], { host: hostEnv({ ...clean, CC_CLAUDE_HOME: home }) })
    await none.manager.open('a')
    expect(none.calls[0]!.env).not.toHaveProperty('CLAUDE_CONFIG_DIR')
  })

  it('T21.03 continue uses the recorded account, not the project\'s new one (AC 3)', async () => {
    const h = await harness([session({ accountId: WORK })])
    setup(h, { project: { accountId: 'system' } })
    await h.manager.open('a')
    await h.manager.close('a')
    await h.manager.open('a')
    expect(h.calls.map((c) => c.env!.CLAUDE_CONFIG_DIR)).toEqual([accountsHome(WORK), accountsHome(WORK)])
    expect(h.record().accountId).toBe(WORK)
  })

  it('T21.03 a removed account re-resolves from the project, rewrites the record and logs one line (AC 4)', async () => {
    const logged: string[] = []
    const h = await harness([session({ accountId: 'acc-old00001' })], { log: (m) => void logged.push(m) })
    setup(h, { project: { accountId: WORK } })
    await h.manager.open('a')
    expect(h.calls[0]!.env!.CLAUDE_CONFIG_DIR).toBe(accountsHome(WORK))
    expect(h.record().accountId).toBe(WORK)
    expect(logged).toEqual([`Session a was on removed account acc-old00001; now on ${WORK}`])
  })

  it('T21.03 a signed-out account spawns nothing, takes no lock and answers account-signed-out (AC 5)', async () => {
    const h = await harness([session({ accountId: WORK })])
    setup(h, { signedIn: 'no' })
    const opened = await h.manager.open('a')
    expect(opened).toMatchObject({ ok: false, status: 409, code: 'account-signed-out', accountId: WORK })
    const sent = await h.manager.send('a', 'hello')
    expect(sent).toMatchObject({ ok: false, code: 'account-signed-out', accountId: WORK })
    expect(h.createSpawner).not.toHaveBeenCalled()
    expect(h.calls).toHaveLength(0)
    expect(h.manager.isOpen('a')).toBe(false)
    expect(h.lock.acquire('claude-a', 'terminal')).toMatchObject({ ok: true })
  })

  it('T21.05 the sign-in check runs with the session account before the account is read, so a check can sign it out', async () => {
    const seen: string[] = []
    const check = async (accountId: string) => {
      seen.push(accountId)
      h.store.apply((draft) => void (draft.settings.claudeAccounts![0]!.signedIn = 'no'))
    }
    const h = await harness([session({ accountId: WORK })], { beforeLaunch: check })
    setup(h)
    expect(await h.manager.open('a')).toMatchObject({ ok: false, code: 'account-signed-out', accountId: WORK })
    expect(seen).toEqual([WORK])
    expect(h.calls).toHaveLength(0)
  })

  it('T21.03 resume is decided from the account home\'s transcripts, not System default\'s', async () => {
    const dir = path.join(accountsHome(WORK), 'projects', 'some-project')
    mkdirSync(dir, { recursive: true })
    writeFileSync(path.join(dir, 'claude-a.jsonl'), '')
    const h = await harness([session({ accountId: WORK })])
    setup(h)
    await h.manager.open('a')
    expect(h.calls[0]).toMatchObject({ resume: 'claude-a' })
  })
})
