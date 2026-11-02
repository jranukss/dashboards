import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cache } from './cache.ts'
import { resetLive, useLiveReadings } from './live.ts'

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

vi.stubGlobal('EventSource', FakeEventSource)
vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ store: { projects: [], tasks: [] }, rev: 1 }))))

function Probe() {
  const readings = useLiveReadings()
  return <p data-testid="live">{JSON.stringify([...readings].map(([id, r]) => [id, r.entry.state, r.seeded]))}</p>
}

const emit = (name: string, data: object) => act(() => FakeEventSource.last.emit(name, data))

beforeEach(() => cache.connect())
afterEach(() => {
  resetLive()
  cache.stop()
})

test('T07.08 live messages set and remove an entry; the ones sent on connect are seeded', () => {
  render(<Probe />)
  emit('live', { taskId: 'a', state: 'working', startedAt: 1, lastActivityAt: 2, snapshot: true })
  emit('live', { taskId: 'b', state: 'waiting', startedAt: 1, lastActivityAt: 2 })
  expect(screen.getByTestId('live')).toHaveTextContent('[["a","working",true],["b","waiting",false]]')
  emit('live', { taskId: 'a', state: 'none' })
  expect(screen.getByTestId('live')).toHaveTextContent('[["b","waiting",false]]')
})

test('T07.08 a malformed live message is ignored', () => {
  render(<Probe />)
  emit('live', { taskId: 7, state: 'working' })
  emit('live', { taskId: 'a', state: 'bogus' })
  expect(screen.getByTestId('live')).toHaveTextContent('[]')
})
