import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cache } from '../data/cache.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../data/useCanSave.ts'
import { ConnectionBanner } from './ConnectionBanner.tsx'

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
vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ store: { projects: [], tasks: [], sessions: [] }, rev: 1 }))))

function Probe() {
  return <button disabled={!useCanSave()} title={useCanSave() ? undefined : CANNOT_SAVE_REASON}>Add task</button>
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  vi.setSystemTime(new Date(2026, 9, 26, 14, 2, 30))
})

afterEach(() => {
  cache.stop()
  vi.useRealTimers()
})

describe('ConnectionBanner (T04.03)', () => {
  it('shows nothing while the server answers', async () => {
    render(<ConnectionBanner />)
    await act(async () => {
      FakeEventSource.last.emit('hello', { connId: 'c' })
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('is an alert with the time of the last data and no Close, and goes away when the server is back', async () => {
    render(
      <>
        <ConnectionBanner />
        <Probe />
      </>,
    )
    await act(async () => {
      FakeEventSource.last.emit('hello', { connId: 'c' })
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByRole('button', { name: 'Add task' })).toBeEnabled()
    vi.setSystemTime(new Date(2026, 9, 26, 14, 9))
    await act(async () => void FakeEventSource.last.emit('error'))
    expect(screen.getByRole('alert')).toHaveTextContent("Can't reach Command Center's server. Showing the last data loaded at 14:02.")
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Add task' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Add task' })).toHaveAttribute('title', CANNOT_SAVE_REASON)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
      FakeEventSource.last.emit('hello', { connId: 'c' })
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('button', { name: 'Add task' })).toBeEnabled()
  })

  it('leaves the time out when nothing was ever loaded', async () => {
    render(<ConnectionBanner />)
    await act(async () => void FakeEventSource.last.emit('error'))
    expect(screen.getByRole('alert')).toHaveTextContent(/^Can't reach Command Center's server\.$/)
  })
})

describe('ConnectionBanner in the app (T20.02, C-HLP-15)', () => {
  afterEach(() => void delete (window as { cc?: unknown }).cc)

  it('says it is reconnecting to the background helper, with the time of the last data', async () => {
    ;(window as { cc?: unknown }).cc = { version: '1.0.0', platform: 'win32' }
    render(<ConnectionBanner />)
    await act(async () => {
      FakeEventSource.last.emit('hello', { connId: 'c' })
      await vi.advanceTimersByTimeAsync(0)
    })
    vi.setSystemTime(new Date(2026, 9, 26, 14, 9))
    await act(async () => void FakeEventSource.last.emit('error'))
    expect(screen.getByRole('alert')).toHaveTextContent('Reconnecting to the background helper… Showing the last data loaded at 14:02.')
    expect(screen.getByRole('alert')).not.toHaveTextContent("Can't reach")
  })

  it('leaves the time out when nothing was ever loaded', async () => {
    ;(window as { cc?: unknown }).cc = { version: '1.0.0', platform: 'win32' }
    render(<ConnectionBanner />)
    await act(async () => void FakeEventSource.last.emit('error'))
    expect(screen.getByRole('alert')).toHaveTextContent(/^Reconnecting to the background helper…$/)
  })
})
