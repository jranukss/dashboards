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
let live: { live: object; prompts: object[]; items: ChatItem[]; turn?: { startedAt: number; items: ChatItem[] } }
const fetchMock = vi.fn(async (url: string) => {
  if (url === '/api/state') return new Response(JSON.stringify({ store: { projects: [], tasks: [] }, rev: 1 }))
  if (url === '/api/sessions/s-1/history') return new Response(JSON.stringify({ items: history }))
  if (url === '/api/sessions/s-1/live') return new Response(JSON.stringify(live))
  return new Response(JSON.stringify({ ok: true }))
})
vi.stubGlobal('EventSource', FakeEventSource)
vi.stubGlobal('fetch', fetchMock)

function Probe() {
  const conversation = useConversation('s-1')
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
  history = []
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
