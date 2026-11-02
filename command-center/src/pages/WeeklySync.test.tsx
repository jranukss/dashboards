import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Store } from '../../shared/model.ts'
import { store as makeStore } from '../../tests/store-builders.ts'
import { cache } from '../data/cache.ts'
import { WeeklySync } from './WeeklySync.tsx'

/** An event stream that only says hello, so the cache loads the state. */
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
}

let data: Store
vi.stubGlobal('EventSource', FakeEventSource)
vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ store: structuredClone(data), rev: 1 }))))

function notebookStore(): Store {
  const s = makeStore([], [])
  s.notebooks = [
    {
      id: 'weekly-sync',
      name: 'Weekly sync notes',
      dueWeekday: 2,
      instructions: '',
      clients: [{ id: 'a', name: 'Acme Corp' }, { id: 'u', name: 'Umbrella Health' }, { id: 'h', name: 'Hooli Old', removedAt: 1 }],
      entries: [
        { id: 'n1', clientId: 'a', text: 'Asked for a call.', raw: 'x', at: new Date(2026, 9, 16, 12).getTime(), cycle: '2026-10-20' },
        { id: 'n2', clientId: 'h', text: 'Account closed.', raw: 'x', at: new Date(2026, 9, 8, 12).getTime(), cycle: '2026-10-13' },
      ],
    },
  ]
  return s
}

async function open(store: Store) {
  data = store
  render(<WeeklySync />)
  await act(async () => {
    FakeEventSource.last.listeners.get('hello')?.forEach((l) => l(new MessageEvent('hello', { data: JSON.stringify({ connId: 'c', rev: 1 }) })))
    await vi.advanceTimersByTimeAsync(0)
  })
}

beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: new Date(2026, 9, 20, 23, 59, 0) }))
afterEach(() => {
  cache.stop()
  vi.useRealTimers()
})

describe('WeeklySync', () => {
  it('rolls the week over at Wednesday 00:00 without a reload (AC 2)', async () => {
    await open(notebookStore())
    expect(screen.getByText('This week: Wed, Oct 14 – Tue, Oct 20')).toBeInTheDocument()
    expect(screen.getByText('Due today')).toBeInTheDocument()
    expect(document.querySelector('.cc-head__meta')).toHaveTextContent('1 note')
    expect(within(screen.getByRole('region', { name: 'Acme Corp' })).getByText('Asked for a call.')).toBeInTheDocument()
    await act(async () => void (await vi.advanceTimersByTimeAsync(2 * 60_000)))
    expect(screen.getByText('This week: Wed, Oct 21 – Tue, Oct 27')).toBeInTheDocument()
    expect(screen.getByText('Due Tuesday · in 6 days')).toBeInTheDocument()
    expect(document.querySelector('.cc-head__meta')).toHaveTextContent('0 notes')
    expect(within(screen.getByRole('region', { name: 'Acme Corp' })).getByText('Nothing this week.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy this week' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Previous weeks/ })).toHaveTextContent('2')
  })

  it('lists the past weeks collapsed, newest first, with a removed client under its name (AC 4)', async () => {
    await open(notebookStore())
    expect(screen.queryByText('Account closed.')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Previous weeks/ }))
    const week = screen.getByRole('button', { name: 'Wed, Oct 7 – Tue, Oct 13 · 1 note' })
    expect(week).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(week)
    expect(within(screen.getByRole('region', { name: 'Hooli Old, Wed, Oct 7 – Tue, Oct 13' })).getByText('Account closed.')).toBeInTheDocument()
  })

  it('says No clients yet when the list is empty (AC 5)', async () => {
    await open(makeStore([], []))
    expect(screen.getByRole('heading', { name: 'No clients yet' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add client' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Previous weeks/ })).toBeNull()
  })
})
