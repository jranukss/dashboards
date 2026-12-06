import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ChatItem } from '../../../shared/chat.ts'
import { cache } from '../../data/cache.ts'
import { useConversation } from './useConversation.ts'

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

const at = (n: number) => 1000 + n
let history: ChatItem[]
let endedTurns: number | undefined
/** While set, the history answer waits for it. */
let holdHistory: Promise<void> | undefined
let live: { live: object; prompts: object[]; items: ChatItem[]; turn?: { startedAt: number; items: ChatItem[] } }
const fetchMock = vi.fn(async (url: string) => {
  if (url === '/api/state') return new Response(JSON.stringify({ store: { projects: [], tasks: [] }, rev: 1 }))
  if (url === '/api/sessions/s-1/history') {
    await holdHistory
    return new Response(JSON.stringify({ items: history, ...(endedTurns === undefined ? {} : { endedTurns }) }))
  }
  if (url === '/api/sessions/s-1/live') return new Response(JSON.stringify(live))
  return new Response(JSON.stringify({ ok: true }))
})
vi.stubGlobal('EventSource', FakeEventSource)
vi.stubGlobal('fetch', fetchMock)

function Probe({ view }: { view?: 'chat' | 'terminal' }) {
  const conversation = useConversation('s-1', view)
  return (
    <div>
      <p data-testid="loaded">{String(conversation.loaded)}</p>
      <p data-testid="earlier">{conversation.earlierCount}</p>
      <p data-testid="items">{JSON.stringify(conversation.items.map((i) => [i.id, 'text' in i ? i.text : '', 'done' in i && i.done ? 'done' : '']))}</p>
    </div>
  )
}

const rows = () => JSON.parse(screen.getByTestId('items').textContent!) as string[][]
const ids = () => rows().map((row) => row[0])

beforeEach(() => {
  fetchMock.mockClear()
  history = []
  endedTurns = undefined
  holdHistory = undefined
  live = { live: { state: 'none' }, prompts: [], items: [] }
  cache.connect()
})
afterEach(() => cache.stop())

test('T16.19 history items at or after turn.startedAt give way to turn.items; later chat items replace by id (AC 1, AC 2)', async () => {
  history = [
    { kind: 'you', id: 'h:0', at: at(1), text: 'Earlier question' },
    { kind: 'claude', id: 'h:1', at: at(2), text: 'Earlier answer' },
    { kind: 'you', id: 'h:2', at: at(10), text: 'Fix it' },
    { kind: 'activity', id: 'h:3', at: at(11), tool: 'Read', text: 'Read a.ts', done: true },
  ]
  live = {
    live: { state: 'working', startedAt: at(10), lastActivityAt: at(12) },
    prompts: [],
    items: [],
    turn: { startedAt: at(10), items: [{ kind: 'you', id: 's:1', at: at(10), text: 'Fix it' }, { kind: 'activity', id: 'tu1', at: at(11), tool: 'Read', text: 'Reading a.ts' }] },
  }
  render(<Probe />)
  await waitFor(() => expect(screen.getByTestId('loaded').textContent).toBe('true'))
  expect(ids()).toEqual(['h:0', 'h:1', 's:1', 'tu1'])
  expect(screen.getByTestId('earlier').textContent).toBe('2')

  act(() => FakeEventSource.last.emit('chat', { sessionId: 's-1', items: [{ kind: 'activity', id: 'tu1', at: at(11), tool: 'Read', text: 'Reading a.ts', done: true }] }))
  expect(rows()).toEqual([['h:0', 'Earlier question', ''], ['h:1', 'Earlier answer', ''], ['s:1', 'Fix it', ''], ['tu1', 'Reading a.ts', 'done']])
})

test('T16.19 no turn on /live: the transcript shows as it is (AC 3, negative)', async () => {
  history = [
    { kind: 'you', id: 'h:0', at: at(1), text: 'Question' },
    { kind: 'claude', id: 'h:1', at: at(20), text: 'Answer' },
  ]
  render(<Probe />)
  await waitFor(() => expect(screen.getByTestId('loaded').textContent).toBe('true'))
  expect(ids()).toEqual(['h:0', 'h:1'])
  expect(screen.getByTestId('earlier').textContent).toBe('2')
})

const T1 = at(10)
const T2 = at(50)
const transcript: ChatItem[] = [
  { kind: 'you', id: 'h:0', at: at(10), text: 'Dup check' },
  { kind: 'claude', id: 'h:1', at: at(11), text: 'Reply' },
  { kind: 'activity', id: 'h:2', at: at(12), tool: 'Read', text: 'Read a.ts', done: true },
]
const streamed: ChatItem[] = [
  { kind: 'you', id: 's:1', at: at(10), text: 'Dup check', turn: T1 },
  { kind: 'claude', id: 'm1', at: at(11), text: 'Reply', turn: T1 },
  { kind: 'activity', id: 'tu1', at: at(12), tool: 'Read', text: 'Reading a.ts', done: true, turn: T1 },
  { kind: 'result', id: 'r1', at: at(13), durationMs: 5, costUsd: 0, isError: false },
]
const chat = (items: ChatItem[]) => act(() => FakeEventSource.last.emit('chat', { sessionId: 's-1', items }))
const settled = () => waitFor(() => expect(screen.getByTestId('loaded').textContent).toBe('true'))

test.each([
  ['history first', async () => { await settled(); chat(streamed) }],
  ['stream first', async () => { chat(streamed); release(); await settled() }],
  ['interleaved', async () => { chat(streamed.slice(0, 2)); release(); await settled(); chat(streamed.slice(2)) }],
])('T16.21 stream items of a turn that had ended give way to the transcript, %s (AC 1, AC 2, AC 3)', async (order, arrive) => {
  history = transcript
  endedTurns = T1
  if (order !== 'history first') holdHistory = new Promise((resolve) => (release = resolve))
  render(<Probe />)
  await waitFor(() => expect(FakeEventSource.last).toBeDefined())
  await arrive()
  // The transcript's items once; the result (not in the transcript) stays after them.
  expect(ids()).toEqual(['h:0', 'h:1', 'h:2', 'r1'])
})

let release: () => void = () => {}

test('T16.21 a later turn above endedTurns stays, and shows once after it ends (AC 5)', async () => {
  history = transcript
  endedTurns = T1
  render(<Probe />)
  await settled()
  chat([{ kind: 'you', id: 's:2', at: at(50), text: 'Again', turn: T2 }, { kind: 'claude', id: 'm2', at: at(51), text: 'Streaming', streaming: true, turn: T2 }])
  expect(ids()).toEqual(['h:0', 'h:1', 'h:2', 's:2', 'm2'])
  chat([{ kind: 'claude', id: 'm2', at: at(51), text: 'Done', turn: T2 }, { kind: 'result', id: 'r2', at: at(52), durationMs: 5, costUsd: 0, isError: false }])
  expect(rows().map((row) => row[1])).toEqual(['Dup check', 'Reply', 'Read a.ts', 'Again', 'Done', ''])
})

test('T16.21 the T16.19 cut still applies to a running turn; no endedTurns means nothing is dropped (AC 4, AC 6)', async () => {
  history = [{ kind: 'you', id: 'h:0', at: at(1), text: 'Earlier' }, { kind: 'you', id: 'h:1', at: at(10), text: 'Fix it' }]
  live = {
    live: { state: 'working', startedAt: at(10), lastActivityAt: at(12) },
    prompts: [],
    items: [],
    turn: { startedAt: at(10), items: [{ kind: 'you', id: 's:1', at: at(10), text: 'Fix it', turn: at(10) }] },
  }
  render(<Probe />)
  await settled()
  expect(ids()).toEqual(['h:0', 's:1'])
})

test('T17.04 back from the terminal everything is read again: the terminal turns arrive and the old streamed copy of an earlier turn is not shown twice (AC 2)', async () => {
  history = transcript
  endedTurns = T1
  const { rerender } = render(<Probe view="chat" />)
  await settled()
  chat(streamed)
  expect(ids()).toEqual(['h:0', 'h:1', 'h:2', 'r1'])

  // In the terminal the page keeps what it has; nothing is read.
  rerender(<Probe view="terminal" />)
  expect(ids()).toEqual(['h:0', 'h:1', 'h:2', 'r1'])
  const reads = () => fetchMock.mock.calls.filter(([url]) => url === '/api/sessions/s-1/history').length
  const before = reads()

  // The terminal typed a turn; the chat that comes back no longer holds a turn count (its process was closed).
  history = [...transcript, { kind: 'you', id: 'h:3', at: at(60), text: 'from the terminal' }]
  endedTurns = 0
  rerender(<Probe view="chat" />)
  expect(screen.getByTestId('loaded').textContent).toBe('false')
  await settled()
  expect(reads()).toBe(before + 1)
  expect(ids()).toEqual(['h:0', 'h:1', 'h:2', 'h:3'])
})

test('T17.04 a page that stays in the chat reads the history once (negative)', async () => {
  history = transcript
  const { rerender } = render(<Probe view="chat" />)
  await settled()
  rerender(<Probe view="chat" />)
  expect(fetchMock.mock.calls.filter(([url]) => url === '/api/sessions/s-1/history')).toHaveLength(1)
})
