import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer, get } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Project, Store as StoreData, Task } from '../../shared/model.ts'
import type { ChatItem } from '../../shared/chat.ts'
import type { LiveEntry } from '../../shared/live.ts'
import { createApp } from '../app.ts'
import type { App } from '../app.ts'
import type { StoreBackend } from '../store/backend.ts'
import { runCommand } from '../store/commands/index.ts'
import { emptyStore, openStore } from '../store/store.ts'
import type { Store } from '../store/store.ts'
import { createSse } from './sse.ts'
import type { Sse, SseOptions } from './sse.ts'

const project = (id: string): Project => ({ id, name: id, color: 'cobalt', folder: `C:\\work\\${id}`, createdAt: 1, rev: 1 })
const task = (id: string, fields: Partial<Task> = {}): Task => ({
  id,
  title: id,
  details: '',
  status: 'pending',
  priority: 'none',
  order: 1024,
  createdAt: 1,
  updatedAt: 1,
  history: [],
  rev: 1,
  ...fields,
})

interface Message {
  name: string
  data: Record<string, unknown>
}

/** One open `GET /api/events`: the messages so far, and a way to wait for the next one by name. */
class Stream {
  readonly messages: Message[] = []
  private waiting: { name: string; resolve: (m: Message) => void }[] = []
  private buffer = ''
  private readonly res: IncomingMessage
  constructor(res: IncomingMessage) {
    this.res = res
    res.setEncoding('utf8')
    res.on('data', (chunk: string) => this.read(chunk))
  }
  private read(chunk: string) {
    this.buffer += chunk
    for (let end = this.buffer.indexOf('\n\n'); end >= 0; end = this.buffer.indexOf('\n\n')) {
      const block = this.buffer.slice(0, end)
      this.buffer = this.buffer.slice(end + 2)
      const name = /^event: (.*)$/m.exec(block)?.[1]
      const data = /^data: (.*)$/m.exec(block)?.[1]
      if (!name || data === undefined) continue
      const message = { name, data: JSON.parse(data) as Record<string, unknown> }
      this.messages.push(message)
      this.waiting = this.waiting.filter((w) => (w.name === name ? (w.resolve(message), false) : true))
    }
  }
  /** The first message with this name not yet returned by an earlier call. */
  private taken = new Set<Message>()
  next(name: string): Promise<Message> {
    const found = this.messages.find((m) => m.name === name && !this.taken.has(m))
    if (found) return Promise.resolve(this.taken.add(found) && found)
    return new Promise((resolve) => this.waiting.push({ name, resolve: (m) => resolve(this.taken.add(m) && m) }))
  }
  close() {
    this.res.destroy()
  }
}

function open(port: number, connId?: string): Promise<Stream> {
  return new Promise((resolve, reject) => {
    get({ host: '127.0.0.1', port, path: connId ? `/api/events?conn=${connId}` : '/api/events', headers: { host: `127.0.0.1:${port}` } }, (res) => resolve(new Stream(res))).on('error', reject)
  })
}

const until = async (check: () => boolean | Promise<boolean>) => {
  for (let i = 0; i < 200 && !(await check()); i++) await new Promise((r) => setTimeout(r, 10))
  expect(await check()).toBe(true)
}

const stores: Store[] = []
const servers: Server[] = []
const streams: Stream[] = []
const apps: App[] = []
const dirs: string[] = []
afterEach(async () => {
  streams.splice(0).forEach((s) => s.close())
  await Promise.all(servers.splice(0).map((s) => new Promise((resolve) => (s.closeAllConnections(), s.close(resolve)))))
  await Promise.all(apps.splice(0).map((a) => a.close()))
  await Promise.all(stores.splice(0).map((s) => s.close()))
  dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true }))
})

const memory = (data: StoreData, watchers: ((next: StoreData) => void)[] = []): StoreBackend => ({
  load: async () => structuredClone(data),
  save: async () => undefined,
  watch: (listener) => (watchers.push(listener), () => undefined),
})

async function setup(data: Partial<StoreData> = {}, options: SseOptions = {}) {
  const watchers: ((next: StoreData) => void)[] = []
  const store = await openStore(memory({ ...emptyStore(), ...data }, watchers))
  stores.push(store)
  const sse: Sse = createSse(store, { graceMs: 20, ...options })
  const server = createServer((req, res) => sse.connect(req, res))
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = (server.address() as AddressInfo).port
  const connect = async () => {
    const stream = await open(port)
    streams.push(stream)
    const hello = await stream.next('hello')
    return { stream, connId: hello.data.connId as string }
  }
  return { store, sse, watchers, connect, port }
}

describe('GET /api/events', () => {
  it('opens with the connection id and the store revision', async () => {
    const { connect, store } = await setup()
    const { stream, connId } = await connect()
    expect(connId).toMatch(/^[0-9a-f-]{36}$/)
    expect(stream.messages[0]).toEqual({ name: 'hello', data: { connId, rev: store.rev() } })
  })

  it('gives each connection its own id', async () => {
    const { connect, sse } = await setup()
    const a = await connect()
    const b = await connect()
    expect(a.connId).not.toBe(b.connId)
    expect(sse.has(a.connId) && sse.has(b.connId)).toBe(true)
  })

  it('sends every change to every open tab', async () => {
    const { connect, store } = await setup({ tasks: [task('t-1')] })
    const a = await connect()
    const b = await connect()
    runCommand(store, { type: 'task.patch', payload: { id: 't-1', set: { title: 'New' } }, expect: { title: 't-1' } })
    for (const { stream } of [a, b]) {
      const message = await stream.next('changes')
      expect(message.data).toMatchObject({ type: 'changes', rev: 1, tasks: [{ id: 't-1', title: 'New', rev: 2 }] })
    }
  })

  it('announces a hand edit of the file as reload', async () => {
    const { connect, watchers } = await setup({ tasks: [task('t-1')] })
    const { stream } = await connect()
    watchers[0]({ ...emptyStore(), tasks: [task('t-1', { title: 'Edited' })] })
    expect((await stream.next('reload')).data).toEqual({ rev: 1 })
  })

  it('sends a heartbeat on its interval', async () => {
    const { connect } = await setup({}, { heartbeatMs: 20 })
    const { stream } = await connect()
    await stream.next('heartbeat')
    await stream.next('heartbeat')
  })

  it('relays live and event messages', async () => {
    const { connect, sse } = await setup()
    const { stream } = await connect()
    sse.publish('live', { taskId: 't-1', activity: 'Reading' })
    sse.publish('event', { kind: 'question', taskId: 't-1' })
    expect((await stream.next('live')).data).toEqual({ taskId: 't-1', activity: 'Reading' })
    expect((await stream.next('event')).data).toEqual({ kind: 'question', taskId: 't-1' })
  })

  it('sends live.all() to a tab on connect, not to other tabs', async () => {
    const entries: Record<string, LiveEntry> = {
      't-1': { state: 'working', activity: 'Editing calc.py', startedAt: 1, lastActivityAt: 2 },
      't-2': { state: 'waiting', startedAt: 3, lastActivityAt: 4 },
    }
    const { connect } = await setup({}, { live: () => entries })
    const a = await connect()
    await until(() => a.stream.messages.filter((m) => m.name === 'live').length === 2)
    const before = a.stream.messages.length
    const b = await connect()
    await until(() => b.stream.messages.filter((m) => m.name === 'live').length === 2)
    expect(b.stream.messages.map((m) => m.name)).toEqual(['hello', 'live', 'live'])
    expect(b.stream.messages.slice(1).map((m) => m.data)).toEqual([
      { taskId: 't-1', ...entries['t-1'], snapshot: true },
      { taskId: 't-2', ...entries['t-2'], snapshot: true },
    ])
    expect(a.stream.messages).toHaveLength(before)
  })

  it('stops its heartbeat timer when the connection closes', async () => {
    const { store } = await setup()
    const sse = createSse(store, { heartbeatMs: 10 })
    const writes: string[] = []
    const res = Object.assign(new EventEmitter(), { writableEnded: false, destroyed: false, writeHead: () => res, write: (chunk: string) => writes.push(chunk), end: () => undefined })
    sse.connect({ socket: { setTimeout: () => undefined, setNoDelay: () => undefined } } as unknown as IncomingMessage, res as unknown as ServerResponse)
    await until(() => writes.some((w) => w.startsWith('event: heartbeat')))
    res.emit('close')
    const after = writes.length
    await new Promise((r) => setTimeout(r, 80))
    expect(writes).toHaveLength(after)
    sse.close()
  })

  it('stops knowing a connection once it closes', async () => {
    const { connect, sse } = await setup()
    const { stream, connId } = await connect()
    stream.close()
    await until(() => !sse.has(connId))
  })
})

describe('onConnections (T09.04)', () => {
  it('says how many tabs are open each time one opens or closes', async () => {
    const seen: [number, string][] = []
    const { connect } = await setup({}, { onConnections: (open, change) => seen.push([open, change]) })
    const a = await connect()
    const b = await connect()
    expect(seen).toEqual([[1, 'opened'], [2, 'opened']])
    b.stream.close()
    await until(() => seen.length === 3)
    a.stream.close()
    await until(() => seen.length === 4)
    expect(seen.slice(2)).toEqual([[1, 'closed'], [0, 'closed']])
  })

  it('a tab that reconnects with its own id replaces its old stream: still one tab open, no closed report for the old one', async () => {
    const seen: [number, string][] = []
    const { connect, port } = await setup({}, { onConnections: (open, change) => seen.push([open, change]) })
    const first = await connect()
    const again = await open(port, first.connId)
    streams.push(again)
    await again.next('hello')
    await new Promise((r) => setTimeout(r, 50))
    expect(seen).toEqual([[1, 'opened'], [1, 'opened']])
  })
})

describe('pending deletes and their connection (T02.06 AC 5)', () => {
  const deleteTask = (store: Store, id: string, connId?: string) =>
    runCommand(store, { type: 'task.delete', payload: { id }, expect: { rev: 1 } }, Date.now(), undefined, connId)

  it('finalizes a delete when the connection that made it closes', async () => {
    const { connect, store } = await setup({ tasks: [task('t-1')] })
    const { stream, connId } = await connect()
    deleteTask(store, 't-1', connId)
    expect(store.get().pendingDeletes).toMatchObject([{ recordId: 't-1', connId }])
    stream.close()
    await until(() => store.get().pendingDeletes.length === 0)
    expect(store.get().tasks).toEqual([])
  })

  it("finalizes a project delete too, so its folder is never imported again (R-PROJ-3)", async () => {
    const { connect, store } = await setup({ projects: [project('p-1')] })
    const { stream, connId } = await connect()
    runCommand(store, { type: 'project.delete', payload: { id: 'p-1' }, expect: { rev: 1 } }, Date.now(), undefined, connId)
    stream.close()
    await until(() => store.get().pendingDeletes.length === 0)
    expect(store.get().deletedFolders).toEqual(['C:\\work\\p-1'])
  })

  it("leaves another connection's delete alone (negative)", async () => {
    const { connect, store } = await setup({ tasks: [task('t-1'), task('t-2')] })
    const a = await connect()
    const b = await connect()
    deleteTask(store, 't-1', a.connId)
    deleteTask(store, 't-2', b.connId)
    a.stream.close()
    await until(() => store.get().pendingDeletes.length === 1)
    expect(store.get().pendingDeletes).toMatchObject([{ recordId: 't-2', connId: b.connId }])
  })

  it('keeps a delete that Undo already took back out of the picture', async () => {
    const { connect, store } = await setup({ tasks: [task('t-1')] })
    const { stream, connId } = await connect()
    const answer = deleteTask(store, 't-1', connId)
    runCommand(store, { type: 'task.undoDelete', payload: { id: (answer.body as { pendingDeleteId: string }).pendingDeleteId } })
    stream.close()
    await new Promise((r) => setTimeout(r, 50))
    expect(store.get().tasks.map((t) => t.id)).toEqual(['t-1'])
  })

  it('keeps a delete when the same connection id comes back over HTTP before the grace period ends', async () => {
    const { store, sse, connect } = await setup({ tasks: [task('t-1')] }, { graceMs: 300 })
    const { stream, connId } = await connect()
    deleteTask(store, 't-1', connId)
    stream.close()
    await until(() => sse.has(connId) && store.get().pendingDeletes.length === 1)
    const back = await open((servers[0].address() as AddressInfo).port, connId)
    streams.push(back)
    expect((await back.next('hello')).data.connId).toBe(connId)
    await new Promise((r) => setTimeout(r, 450))
    expect(store.get().pendingDeletes).toHaveLength(1)
  })

  it('finalizes what is left when the server closes', async () => {
    const { connect, store, sse } = await setup({ tasks: [task('t-1')] })
    const { connId } = await connect()
    deleteTask(store, 't-1', connId)
    sse.close()
    expect(store.get().pendingDeletes).toEqual([])
  })
})

describe('the grace period (T02.06 AC 7)', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  /** A stream request and response that need no socket: the tests drive close() themselves. */
  function fakeStream(sse: Sse, connId?: string) {
    const writes: string[] = []
    const res = Object.assign(new EventEmitter(), { writableEnded: false, destroyed: false, writeHead: () => res, write: (chunk: string) => writes.push(chunk), end: () => void (res.writableEnded = true) })
    const req = { url: connId ? `/api/events?conn=${connId}` : '/api/events', socket: { setTimeout: () => undefined, setNoDelay: () => undefined } }
    sse.connect(req as unknown as IncomingMessage, res as unknown as ServerResponse)
    const hello = JSON.parse(/^data: (.*)$/m.exec(writes[0])![1]) as { connId: string }
    return { connId: hello.connId, close: () => res.emit('close') }
  }

  async function setupFake() {
    const store = await openStore(memory({ ...emptyStore(), tasks: [task('t-1')] }))
    stores.push(store)
    const sse = createSse(store, { heartbeatMs: 1e9 })
    const first = fakeStream(sse)
    const answer = runCommand(store, { type: 'task.delete', payload: { id: 't-1' }, expect: { rev: 1 } }, Date.now(), undefined, first.connId)
    return { store, sse, first, pendingId: (answer.body as { pendingDeleteId: string }).pendingDeleteId }
  }

  it('finalize waits 30 s and a reconnect with the same id cancels it', async () => {
    const { store, sse, first, pendingId } = await setupFake()
    first.close()
    expect(store.get().pendingDeletes).toHaveLength(1)
    vi.advanceTimersByTime(29_999)
    expect(store.get().pendingDeletes).toHaveLength(1)
    expect(sse.has(first.connId)).toBe(true)

    const again = fakeStream(sse, first.connId)
    expect(again.connId).toBe(first.connId)
    vi.advanceTimersByTime(120_000)
    expect(store.get().pendingDeletes).toHaveLength(1)
    expect(runCommand(store, { type: 'task.undoDelete', payload: { id: pendingId } }).status).toBe(200)
    expect(store.get().tasks.map((t) => t.id)).toEqual(['t-1'])
  })

  it('finalizes 30 s after the close when the connection does not come back (not at the close)', async () => {
    const { store, sse, first } = await setupFake()
    first.close()
    expect(store.get().pendingDeletes).toHaveLength(1)
    vi.advanceTimersByTime(30_000)
    expect(store.get().pendingDeletes).toEqual([])
    expect(sse.has(first.connId)).toBe(false)
  })

  it('starts the wait again each time the connection closes', async () => {
    const { store, sse, first } = await setupFake()
    first.close()
    vi.advanceTimersByTime(20_000)
    const again = fakeStream(sse, first.connId)
    again.close()
    vi.advanceTimersByTime(29_999)
    expect(store.get().pendingDeletes).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(store.get().pendingDeletes).toEqual([])
  })

  it('gives a new id to a tab that asks for one the server does not know', async () => {
    const { sse } = await setupFake()
    const stranger = fakeStream(sse, '00000000-0000-4000-8000-000000000000')
    expect(stranger.connId).not.toBe('00000000-0000-4000-8000-000000000000')
    expect(fakeStream(sse, 'not-an-id').connId).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('takes the id over from a stream the server has not seen close yet', async () => {
    const { store, sse, first } = await setupFake()
    const again = fakeStream(sse, first.connId)
    expect(again.connId).toBe(first.connId)
    first.close()
    vi.advanceTimersByTime(120_000)
    expect(store.get().pendingDeletes).toHaveLength(1)
  })

  it('clears the grace timers when the server closes, and finalizes everything at once', async () => {
    const { store, sse, first } = await setupFake()
    first.close()
    const before = vi.getTimerCount() // the grace timer, plus the store's own save timer
    sse.close()
    expect(store.get().pendingDeletes).toEqual([])
    expect(vi.getTimerCount()).toBe(before - 1)
  })
})

describe('x-cc-conn on POST /api/commands', () => {
  async function app() {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'cc-sse-'))
    dirs.push(dir)
    const holder: { port: number } = { port: 0 }
    const instance = createApp({ dataDir: dir, port: () => holder.port })
    apps.push(instance)
    const server = createServer(instance)
    servers.push(server)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    holder.port = (server.address() as AddressInfo).port
    const origin = `http://127.0.0.1:${holder.port}`
    const post = async (body: unknown, connId?: string) =>
      (await fetch(`${origin}/api/commands`, { method: 'POST', headers: { 'content-type': 'application/json', origin, ...(connId && { 'x-cc-conn': connId }) }, body: JSON.stringify(body) })).json()
    const state = async () => (await (await fetch(`${origin}/api/state`)).json()) as { store: StoreData }
    return { port: holder.port, post, state }
  }

  it('ties a delete to the open connection named by the header, and keeps it through the grace period', async () => {
    const { port, post, state } = await app()
    const stream = await open(port)
    streams.push(stream)
    const { connId } = (await stream.next('hello')).data as { connId: string }
    const created = await post({ type: 'task.create', payload: { title: 'Gone soon' } }, connId)
    await post({ type: 'task.delete', payload: { id: created.changed[0].id }, expect: { rev: created.changed[0].rev } }, connId)
    expect((await state()).store.pendingDeletes).toMatchObject([{ kind: 'task', connId }])
    stream.close()
    await new Promise((r) => setTimeout(r, 100))
    expect((await state()).store.pendingDeletes).toMatchObject([{ kind: 'task', connId }])
  })

  it('ignores a header that names no open connection', async () => {
    const { post, state } = await app()
    const created = await post({ type: 'task.create', payload: { title: 'Stays' } }, 'not-a-connection')
    await post({ type: 'task.delete', payload: { id: created.changed[0].id }, expect: { rev: created.changed[0].rev } }, 'not-a-connection')
    const [pending] = (await state()).store.pendingDeletes
    expect(pending.connId).toBeUndefined()
  })

  it('refuses the stream to a page that is not ours (R-RUN-2)', async () => {
    const { port } = await app()
    const status = await new Promise<number>((resolve, reject) =>
      get({ host: '127.0.0.1', port, path: '/api/events', headers: { host: `127.0.0.1:${port}`, origin: 'http://evil.example' } }, (res) => (res.destroy(), resolve(res.statusCode ?? 0))).on('error', reject),
    )
    expect(status).toBe(403)
  })
})

describe('chat events (T15.07)', () => {
  const you = (id: string, text: string, flags: Partial<Extract<ChatItem, { kind: 'you' }>> = {}): ChatItem => ({ kind: 'you', id, at: 1, text, ...flags })
  const claude = (id: string, text: string): ChatItem => ({ kind: 'claude', id, at: 2, text, streaming: true })

  /** A tab that needs no socket, so the tests can drive the clock: the `chat` events it was sent, parsed. */
  function fakeTab(sse: Sse) {
    const writes: string[] = []
    const res = Object.assign(new EventEmitter(), { writableEnded: false, destroyed: false, writeHead: () => res, write: (chunk: string) => writes.push(chunk), end: () => void (res.writableEnded = true) })
    sse.connect({ url: '/api/events', socket: { setTimeout: () => undefined, setNoDelay: () => undefined } } as unknown as IncomingMessage, res as unknown as ServerResponse)
    writes.length = 0
    return { chats: () => writes.map((w) => JSON.parse(/^data: (.*)$/m.exec(w)![1]!) as { sessionId: string; items?: ChatItem[]; live?: unknown; prompts?: unknown }) }
  }

  it('T15.07 chat events are batched at 50 ms: 200 deltas in one second make at most 20 events, and the last text is not lost (AC 8)', async () => {
    vi.useFakeTimers()
    try {
      const { sse } = await setup({}, { heartbeatMs: 1e9 })
      const tab = fakeTab(sse)
      for (let i = 0; i < 200; i++) {
        sse.chat('s-1', { items: [claude('c-1', `delta ${i}`)] })
        vi.advanceTimersByTime(5)
      }
      vi.advanceTimersByTime(60)
      const seen = tab.chats()
      expect(seen.length).toBeLessThanOrEqual(21)
      expect(seen.length).toBeGreaterThan(10)
      expect(seen.every((m) => m.sessionId === 's-1')).toBe(true)
      expect((seen.at(-1)!.items!.at(-1) as { text: string }).text).toBe('delta 199')
    } finally {
      vi.useRealTimers()
    }
  })

  it('T15.07 one batch keeps the items in order, a re-emitted item replaces its earlier version in place, and removed and pauseLifted pass through', async () => {
    vi.useFakeTimers()
    try {
      const { sse } = await setup({}, { heartbeatMs: 1e9 })
      const tab = fakeTab(sse)

      sse.chat('s-1', { items: [you('s-1:1', 'first', { queued: true }), claude('c-1', 'Hel'), you('s-1:2', 'second', { queued: true })] })
      sse.chat('s-1', { items: [you('s-1:1', 'first, edited', { queued: true }), claude('c-1', 'Hello')] })
      sse.chat('s-1', { items: [{ kind: 'removed', id: 's-1:2', at: 3 }, { kind: 'pauseLifted', id: 's-1:lift:1', at: 4, count: 1, by: 'message' }], live: { state: 'working', startedAt: 1, lastActivityAt: 2 } })
      sse.chat('s-2', { prompts: [] })
      expect(tab.chats()).toEqual([])
      vi.advanceTimersByTime(50)

      const events = tab.chats()
      expect(events.map((e) => e.sessionId).sort()).toEqual(['s-1', 's-2'])
      const one = events.find((e) => e.sessionId === 's-1')!
      expect(one.items!.map((i) => [i.kind, i.id, 'text' in i ? i.text : ''])).toEqual([
        ['you', 's-1:1', 'first, edited'],
        ['claude', 'c-1', 'Hello'],
        ['you', 's-1:2', 'second'],
        ['removed', 's-1:2', ''],
        ['pauseLifted', 's-1:lift:1', ''],
      ])
      expect(one.live).toMatchObject({ state: 'working' })
      expect(events.find((e) => e.sessionId === 's-2')).toEqual({ sessionId: 's-2', prompts: [] })
    } finally {
      vi.useRealTimers()
    }
  })

  it('T15.07 close drops what is still batched', async () => {
    vi.useFakeTimers()
    try {
      const { sse } = await setup({}, { heartbeatMs: 1e9 })
      sse.chat('s-1', { items: [you('s-1:1', 'x')] })
      sse.close()
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })
})
