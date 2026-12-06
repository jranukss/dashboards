import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ChatItem } from '../../shared/chat.ts'
import { cache } from './cache.ts'
import { answerPrompt, createSession, deleteSession, editMessage, fetchHistory, holdMessage, patchSession, releaseHold, removeAllPaused, removeMessage, resumeSession, sendMessage, sendPausedMessage, useSessionStream } from './sessions.ts'

/** The browser's EventSource, driven by the test. */
class FakeEventSource {
  static last: FakeEventSource
  readonly listeners = new Map<string, ((event: Event) => void)[]>()
  constructor() {
    FakeEventSource.last = this
  }
  addEventListener(name: string, listener: (event: Event) => void) {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), listener])
  }
  close() {}
  emit(name: string, data: object = {}) {
    this.listeners.get(name)?.forEach((listener) => listener(new MessageEvent(name, { data: JSON.stringify(data) })))
  }
}

const you = (id: string, text: string, flags: Partial<Extract<ChatItem, { kind: 'you' }>> = {}): ChatItem => ({ kind: 'you', id, at: 1, text, ...flags })

/** What `GET /api/sessions/s-1/live` answers next. */
let liveAnswer: { live: object; prompts: object[]; items: ChatItem[]; turn?: { startedAt: number; items: ChatItem[] } }
const fetchMock = vi.fn(async (url: string) => {
  if (url === '/api/state') return new Response(JSON.stringify({ store: { projects: [], tasks: [], sessions: [] }, rev: 1 }))
  if (url === '/api/sessions/s-1/live') return new Response(JSON.stringify(liveAnswer))
  return new Response(JSON.stringify({ ok: true }))
})
vi.stubGlobal('EventSource', FakeEventSource)
vi.stubGlobal('fetch', fetchMock)

function Probe() {
  const stream = useSessionStream('s-1')
  return (
    <div>
      <p data-testid="items">{JSON.stringify(stream.items.map((i) => [i.kind, i.id, 'text' in i ? i.text : '', 'queued' in i && i.queued ? 'q' : 'paused' in i && i.paused ? 'p' : '']))}</p>
      <p data-testid="live">{stream.live?.state ?? 'unknown'}</p>
      <p data-testid="prompts">{stream.prompts.length}</p>
      <p data-testid="turn">{stream.turnStartedAt ?? 'none'}</p>
      <p data-testid="lift">{stream.lift ? `${stream.lift.by}:${stream.lift.count}` : 'none'}</p>
      <button onClick={stream.takeLift}>take</button>
    </div>
  )
}

const emit = (data: object) => act(() => FakeEventSource.last.emit('chat', data))
const items = () => JSON.parse(screen.getByTestId('items').textContent!) as string[][]

beforeEach(() => {
  liveAnswer = { live: { state: 'none' }, prompts: [], items: [] }
  fetchMock.mockClear()
  cache.connect()
})
afterEach(() => cache.stop())

test('T15.07 useSessionStream merges items and live state of its own session, replaces by id, drops a removed row and ignores other sessions', async () => {
  render(<Probe />)
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/sessions/s-1/live'))
  emit({ sessionId: 's-1', items: [you('a', 'first'), { kind: 'claude', id: 'c', at: 2, text: 'Hel', streaming: true }], live: { state: 'working', startedAt: 1, lastActivityAt: 2 } })
  emit({ sessionId: 's-2', items: [you('other', 'not mine')], live: { state: 'working', startedAt: 1, lastActivityAt: 2 }, prompts: [{ promptId: 'x' }] })
  emit({ sessionId: 's-1', items: [{ kind: 'claude', id: 'c', at: 2, text: 'Hello' }, you('b', 'second', { queued: true })], prompts: [{ promptId: 'p' }] })
  expect(items()).toEqual([['you', 'a', 'first', ''], ['claude', 'c', 'Hello', ''], ['you', 'b', 'second', 'q']])
  expect(screen.getByTestId('live')).toHaveTextContent('working')
  expect(screen.getByTestId('prompts')).toHaveTextContent('1')

  emit({ sessionId: 's-1', items: [{ kind: 'removed', id: 'b', at: 3 }], live: { state: 'none' }, prompts: [] })
  expect(items().map((i) => i[1])).toEqual(['a', 'c'])
  expect(screen.getByTestId('live')).toHaveTextContent('none')
  expect(screen.getByTestId('prompts')).toHaveTextContent('0')
})

test('T15.07 the last pauseLifted is kept as a one-shot signal, never as a row', async () => {
  render(<Probe />)
  await waitFor(() => expect(fetchMock).toHaveBeenCalled())
  expect(screen.getByTestId('lift')).toHaveTextContent('none')
  emit({ sessionId: 's-1', items: [{ kind: 'pauseLifted', id: 'l1', at: 1, count: 2, by: 'message' }] })
  emit({ sessionId: 's-1', items: [{ kind: 'pauseLifted', id: 'l2', at: 2, count: 1, by: 'resume' }] })
  expect(screen.getByTestId('lift')).toHaveTextContent('resume:1')
  expect(items()).toEqual([])
  act(() => screen.getByRole('button', { name: 'take' }).click())
  expect(screen.getByTestId('lift')).toHaveTextContent('none')
})

test('T15.07 it fills from GET /live on mount, and again after the stream reconnects: a queued row that was sent meanwhile goes', async () => {
  liveAnswer = { live: { state: 'working', startedAt: 1, lastActivityAt: 2 }, prompts: [{ promptId: 'p' }], items: [you('q1', 'one', { queued: true }), you('q2', 'two', { queued: true })] }
  render(<Probe />)
  await waitFor(() => expect(items()).toHaveLength(2))
  expect(screen.getByTestId('live')).toHaveTextContent('working')
  expect(screen.getByTestId('prompts')).toHaveTextContent('1')

  emit({ sessionId: 's-1', items: [you('a', 'sent text')] })
  // The stream is lost and comes back: what happened meanwhile is fetched. q1 was delivered, q2 is still queued.
  fetchMock.mockClear()
  liveAnswer = { live: { state: 'none' }, prompts: [], items: [you('q2', 'two', { queued: true })] }
  act(() => FakeEventSource.last.emit('error'))
  await waitFor(() => expect(cache.connection()).toBe('unreachable'))
  // The tab coming back to the foreground opens the stream again at once (R-DATA-4); its hello starts a sync.
  act(() => void window.dispatchEvent(new Event('focus')))
  await act(async () => FakeEventSource.last.emit('hello', { connId: 'c1', rev: 1 }))
  await waitFor(() => expect(cache.connection()).toBe('connected'))
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/sessions/s-1/live'))
  await waitFor(() => expect(items().map((i) => i[1])).toEqual(['q2', 'a']))
  expect(screen.getByTestId('live')).toHaveTextContent('none')
  expect(screen.getByTestId('prompts')).toHaveTextContent('0')
})

test('T15.07 the client calls name their route and method, answer with the refusal text and never reject', async () => {
  const calls: [string, string, unknown][] = []
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    calls.push([init?.method ?? 'GET', url, init?.body ? JSON.parse(String(init.body)) : undefined])
    if (url.endsWith('/messages/gone')) return new Response(JSON.stringify({ error: 'That message was already sent or removed.' }), { status: 409 })
    if (url.endsWith('/history?before=70')) return new Response(JSON.stringify({ items: [], earlier: 20 }))
    if (url.endsWith('/paused')) return new Response(JSON.stringify({ ok: true, removed: 3 }))
    if (url === '/api/sessions') return new Response(JSON.stringify({ sessionId: 's-9', session: {} }), { status: 201 })
    return new Response(JSON.stringify({ ok: true }))
  })
  expect(await createSession({ owner: { kind: 'general' }, prompt: 'Hi' })).toMatchObject({ ok: true, sessionId: 's-9' })
  expect(await sendMessage('s-1', 'hello')).toEqual({ ok: true })
  expect(await answerPrompt('s-1', 'p 1', { allow: 'once' })).toEqual({ ok: true })
  expect(await sendPausedMessage('s-1', 'm1')).toEqual({ ok: true })
  expect(await editMessage('s-1', 'm1', 'new')).toEqual({ ok: true })
  expect(await removeMessage('s-1', 'gone')).toEqual({ ok: false, status: 409, error: 'That message was already sent or removed.' })
  expect(await resumeSession('s-1')).toEqual({ ok: true })
  expect(await removeAllPaused('s-1')).toMatchObject({ ok: true, removed: 3 })
  expect(await fetchHistory('s-1', 70)).toMatchObject({ ok: true, earlier: 20 })
  expect(calls).toEqual([
    ['POST', '/api/sessions', { owner: { kind: 'general' }, prompt: 'Hi' }],
    ['POST', '/api/sessions/s-1/send', { text: 'hello' }],
    ['POST', '/api/sessions/s-1/prompts/p%201', { reply: { allow: 'once' } }],
    ['POST', '/api/sessions/s-1/messages/m1/send', {}],
    ['PATCH', '/api/sessions/s-1/messages/m1', { text: 'new' }],
    ['DELETE', '/api/sessions/s-1/messages/gone', undefined],
    ['POST', '/api/sessions/s-1/resume', {}],
    ['DELETE', '/api/sessions/s-1/paused', undefined],
    ['GET', '/api/sessions/s-1/history?before=70', undefined],
  ])

  fetchMock.mockImplementation(async () => {
    throw new TypeError('network')
  })
  expect(await sendMessage('s-1', 'x')).toEqual({ ok: false, error: "Command Center's server isn't reachable." })
})

test('T15.11 the hold calls name their route and method and answer with the server words, and the refusal code', async () => {
  const calls: [string, string][] = []
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    calls.push([init?.method ?? 'GET', url])
    if (url.includes('/messages/late/')) return new Response(JSON.stringify({ error: 'Claude already has this message.', code: 'taken' }), { status: 409 })
    return new Response(JSON.stringify({ ok: true, until: 5 }))
  })
  expect(await holdMessage('s-1', 'm 1')).toEqual({ ok: true, until: 5 })
  expect(await releaseHold('s-1', 'm 1')).toMatchObject({ ok: true })
  expect(await holdMessage('s-1', 'late')).toEqual({ ok: false, status: 409, error: 'Claude already has this message.', code: 'taken' })
  expect(calls).toEqual([
    ['POST', '/api/sessions/s-1/messages/m%201/hold'],
    ['DELETE', '/api/sessions/s-1/messages/m%201/hold'],
    ['POST', '/api/sessions/s-1/messages/late/hold'],
  ])
})

test('T16.02 a queued message that Claude takes moves to the end, where the turn starts; a paused one that is queued again keeps its place', async () => {
  fetchMock.mockImplementation(async (url: string) => new Response(JSON.stringify(url === '/api/sessions/s-1/live' ? liveAnswer : url === '/api/state' ? { store: { projects: [], tasks: [], sessions: [] }, rev: 1 } : { ok: true })))
  render(<Probe />)
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/sessions/s-1/live'))
  emit({ sessionId: 's-1', items: [you('a', 'first'), you('q', 'later', { queued: true }), { kind: 'claude', id: 'c', at: 2, text: 'Done' }, you('p', 'held', { paused: true })] })
  emit({ sessionId: 's-1', items: [you('p', 'held', { queued: true })] })
  expect(items().map((i) => i[1])).toEqual(['a', 'q', 'c', 'p'])
  emit({ sessionId: 's-1', items: [you('q', 'later')] })
  expect(items().map((i) => i[1])).toEqual(['a', 'c', 'p', 'q'])
})

test('T16.02 a refusal keeps its status and reason (negative: never rejects)', async () => {
  fetchMock.mockImplementation(async () => new Response(JSON.stringify({ error: "Couldn't start Claude: Acme's folder isn't on this machine any more", reason: "Acme's folder isn't on this machine any more" }), { status: 422 }))
  expect(await sendMessage('s-1', 'x')).toMatchObject({ ok: false, status: 422, reason: "Acme's folder isn't on this machine any more" })
})

test('T16.19 /live turn items join the stream and its start time is kept; later chat items replace them by id (AC 1, AC 2)', async () => {
  fetchMock.mockImplementation(async (url: string) => new Response(JSON.stringify(url === '/api/sessions/s-1/live' ? liveAnswer : url === '/api/state' ? { store: { projects: [], tasks: [], sessions: [] }, rev: 1 } : { ok: true })))
  liveAnswer = {
    live: { state: 'working', startedAt: 500, lastActivityAt: 600 },
    prompts: [],
    items: [you('q1', 'next', { queued: true })],
    turn: { startedAt: 500, items: [you('s:1', 'Fix it'), { kind: 'activity', id: 'tu1', at: 510, tool: 'Read', text: 'Reading a.ts' }] },
  }
  render(<Probe />)
  await waitFor(() => expect(screen.getByTestId('turn').textContent).toBe('500'))
  expect(items().map((row) => row[1])).toEqual(['q1', 's:1', 'tu1'])

  await emit({ sessionId: 's-1', items: [{ kind: 'activity', id: 'tu1', at: 510, tool: 'Read', text: 'Reading a.ts', done: true }, { kind: 'claude', id: 's:2', at: 520, text: 'Done' }] })
  expect(items().map((row) => row[1])).toEqual(['q1', 's:1', 'tu1', 's:2'])

  // The turn ends and the next /live (an event stream that came back) has none: the start time stays, so the transcript's lines of that turn stay out.
  liveAnswer = { live: { state: 'none' }, prompts: [], items: [] }
  act(() => FakeEventSource.last.emit('error'))
  await waitFor(() => expect(cache.connection()).toBe('unreachable'))
  act(() => void window.dispatchEvent(new Event('focus')))
  await act(async () => FakeEventSource.last.emit('hello', { connId: 'c1', rev: 1 }))
  await waitFor(() => expect(screen.getByTestId('live')).toHaveTextContent('none'))
  expect(screen.getByTestId('turn').textContent).toBe('500')
})

test('T16.19 without a turn on /live there is no start time (AC 3)', async () => {
  fetchMock.mockImplementation(async (url: string) => new Response(JSON.stringify(url === '/api/sessions/s-1/live' ? liveAnswer : url === '/api/state' ? { store: { projects: [], tasks: [], sessions: [] }, rev: 1 } : { ok: true })))
  render(<Probe />)
  await waitFor(() => expect(screen.getByTestId('live').textContent).toBe('none'))
  expect(screen.getByTestId('turn').textContent).toBe('none')
})

test('T16.13 a session delete names its route, carries the stream id of this tab and answers with the pending delete; a rename sends the title it started from', async () => {
  const calls: { method: string; url: string; headers: unknown; body: unknown }[] = []
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
    calls.push({ method: init?.method ?? 'GET', url, headers: init?.headers, body: init?.body ? JSON.parse(String(init.body)) : undefined })
    if (url === '/api/state') return new Response(JSON.stringify({ store: { projects: [], tasks: [], sessions: [] }, rev: 1 }))
    return new Response(JSON.stringify(init?.method === 'DELETE' ? { pendingDeleteId: 'pd-1' } : { session: {} }))
  })
  expect(await deleteSession('s 1')).toEqual({ ok: true, pendingDeleteId: 'pd-1' })
  act(() => FakeEventSource.last.emit('hello', { connId: 'c9', rev: 1 }))
  await deleteSession('s-1')
  await patchSession('s-1', { title: 'New', expectTitle: 'Old' })
  expect(calls.filter((c) => c.method !== 'GET')).toEqual([
    { method: 'DELETE', url: '/api/sessions/s%201', headers: {}, body: undefined },
    { method: 'DELETE', url: '/api/sessions/s-1', headers: { 'x-cc-conn': 'c9' }, body: undefined },
    { method: 'PATCH', url: '/api/sessions/s-1', headers: { 'content-type': 'application/json' }, body: { title: 'New', expectTitle: 'Old' } },
  ])
})
