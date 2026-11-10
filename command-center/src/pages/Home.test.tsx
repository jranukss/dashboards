import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Store } from '../../shared/model.ts'
import { DAY, project, store as makeStore, task } from '../../tests/store-builders.ts'
import { cache } from '../data/cache.ts'
import { Home } from './Home.tsx'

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

const cliRow = (state: string) => ({ rows: [{ id: 'claude-cli', label: 'Claude CLI', state, path: '', reason: '' }], checkedAt: '' })

let data: Store
let machine: unknown = cliRow('found')
vi.stubGlobal('EventSource', FakeEventSource)
vi.stubGlobal(
  'fetch',
  vi.fn(async (url: string) => new Response(JSON.stringify(url === '/api/machine' ? machine : { store: structuredClone(data), rev: 1 }))),
)

const NOON = new Date(2026, 9, 17, 12, 0, 0)

async function open(store: Store, at = '/') {
  data = store
  render(<MemoryRouter initialEntries={[at]}><Home /></MemoryRouter>)
  await act(async () => {
    FakeEventSource.last.listeners.get('hello')?.forEach((l) => l(new MessageEvent('hello', { data: JSON.stringify({ connId: 'c', rev: 1 }) })))
    await vi.advanceTimersByTimeAsync(0)
  })
}

const tile = (name: string) => screen.getByText(name).closest('.cc-stat') as HTMLElement

beforeEach(() => {
  machine = cliRow('found')
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: NOON })
})
afterEach(() => {
  cache.stop()
  vi.useRealTimers()
})

const asking = (n: number, over = {}) =>
  Array.from({ length: n }, (_, i) =>
    task({ projectId: 'alpha', status: 'waiting', title: `Question ${i + 1}`, session: { kind: 'background', folder: 'C:/x', prompt: 'p', startedAt: 0, question: `Which ${i + 1}?`, askedAt: NOON.getTime() - (n - i) * 60_000 }, ...over }),
  )

describe('Home panels', () => {
  it("lists the questions with the header's count, five first and then Show N more (AC 1)", async () => {
    await open(makeStore([project('alpha')], asking(7)))
    const panel = screen.getByRole('region', { name: 'Waiting for you' })
    expect(within(panel).getByText('7 questions')).toBeInTheDocument()
    expect(screen.getByText('Claude has 7 questions for you')).toBeInTheDocument()
    expect(within(panel).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Question 1', 'Question 2', 'Question 3', 'Question 4', 'Question 5'])
    expect(within(panel).getByText('Asked 7 min ago')).toBeInTheDocument()
    const more = within(panel).getByRole('button', { name: 'Show 2 more' })
    more.focus()
    fireEvent.click(more)
    expect(within(panel).getAllByRole('heading', { level: 3 })).toHaveLength(7)
    // The button is gone: focus goes to the first row that came in, not to the page.
    expect(within(panel).getByRole('button', { name: 'Question 6' })).toHaveFocus()
  })

  it('moves focus to the first revealed row after Show N more in Claude is working on (QA09.02-01)', async () => {
    const running = Array.from({ length: 7 }, (_, i) => task({ projectId: 'alpha', status: 'progress', title: `Run ${i + 1}`, session: { kind: 'background', folder: 'C:/x', prompt: 'p', startedAt: 0 } }))
    await open(makeStore([project('alpha')], running))
    await act(async () => {
      running.forEach((t, i) => {
        const data = JSON.stringify({ taskId: t.id, state: 'working', startedAt: NOON.getTime() - (i + 1) * 60_000, lastActivityAt: NOON.getTime() })
        FakeEventSource.last.listeners.get('live')?.forEach((l) => l(new MessageEvent('live', { data })))
      })
      await vi.advanceTimersByTimeAsync(0)
    })
    const panel = screen.getByRole('region', { name: 'Claude is working on' })
    expect(within(panel).getAllByRole('link')).toHaveLength(5)
    fireEvent.click(within(panel).getByRole('button', { name: 'Show 2 more' }))
    expect(within(panel).getAllByRole('link')).toHaveLength(7)
    expect(within(panel).getByRole('link', { name: /^Run 6,/ })).toHaveFocus()
  })

  it('says so when nothing waits and nothing runs (negative)', async () => {
    await open(makeStore([project('alpha')], []))
    expect(screen.getByText(/When a Claude session stops to ask you something/)).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Waiting for you' })).getByText('Nothing needs you')).toBeInTheDocument()
    expect(screen.getByText("Claude isn't working on anything right now.")).toBeInTheDocument()
  })

  it('focuses the Waiting panel at /#waiting once the data is in, and not on a plain load', async () => {
    await open(makeStore([project('alpha')], asking(1)), '/#waiting')
    expect(screen.getByRole('region', { name: 'Waiting for you' })).toHaveFocus()
  })

  it('leaves focus alone at /', async () => {
    await open(makeStore([project('alpha')], asking(1)))
    expect(screen.getByRole('region', { name: 'Waiting for you' })).not.toHaveFocus()
  })
})

describe('Home', () => {
  it('greets by the local time and writes the date and clock (AC 3)', async () => {
    await open(makeStore([], []))
    expect(screen.getByRole('heading', { level: 1, name: 'Good afternoon, Juan' })).toBeInTheDocument()
    expect(screen.getByText(/Saturday, October 17/)).toBeInTheDocument()
    expect(screen.getByText('12:00')).toBeInTheDocument()
  })

  it('moves the clock on the minute and the greeting at 18:00', async () => {
    await open(makeStore([], []))
    await act(async () => {
      vi.setSystemTime(new Date(2026, 9, 17, 17, 59, 50))
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(screen.getByText('18:00')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Good evening, Juan' })).toBeInTheDocument()
  })

  it('counts two questions in the header and the Waiting tile (AC 1)', async () => {
    await open(makeStore([project('alpha')], [task({ projectId: 'alpha', status: 'waiting' }), task({ projectId: 'alpha', status: 'waiting' })]))
    expect(screen.getByText('Claude has 2 questions for you')).toBeInTheDocument()
    expect(within(tile('Waiting for you, 2')).getByText('02')).toBeInTheDocument()
  })

  it('leaves an archived project out of the tiles, the header and the cards (AC 2)', async () => {
    const old = project('old', { closedAt: 1 })
    await open(makeStore([project('live'), old], [task({ projectId: 'old', status: 'waiting' }), task({ projectId: 'old', status: 'pending' })]))
    expect(screen.getByText('Nothing needs you right now')).toBeInTheDocument()
    expect(screen.getByText('Pending, 0')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^old/ })).toBeNull()
    expect(screen.getByRole('link', { name: /^live/ })).toBeInTheDocument()
  })

  it('shows 00 tiles and "No tasks yet" cards, and nothing made up, with no tasks (AC 4)', async () => {
    await open(makeStore([project('alpha')], []))
    for (const label of ['Pending', 'In progress', 'Waiting for you', 'In review', 'Done in the last 7 days']) expect(screen.getByText(`${label}, 0`)).toBeInTheDocument()
    expect(screen.getAllByText('00')).toHaveLength(5)
    expect(screen.getByRole('link', { name: /No tasks yet/ })).toBeInTheDocument()
  })

  it('does not count a task done 8 days ago, and counts one done 6 days ago (AC 5)', async () => {
    const now = NOON.getTime()
    await open(
      makeStore(
        [project('alpha')],
        [task({ projectId: 'alpha', status: 'done', doneAt: now - 8 * DAY }), task({ projectId: 'alpha', status: 'done', doneAt: now - 6 * DAY })],
      ),
    )
    expect(screen.getByText('Done in the last 7 days, 1')).toBeInTheDocument()
    expect(screen.getByText('Done · 7 days')).toBeInTheDocument()
  })

  it('says "All done" when a project only has old Done tasks', async () => {
    await open(makeStore([project('alpha')], [task({ projectId: 'alpha', status: 'done', doneAt: NOON.getTime() - 9 * DAY })]))
    expect(screen.getByRole('link', { name: /All done/ })).toBeInTheDocument()
  })

  it('counts a general task in the Pending, In progress and Done tiles (AC 7)', async () => {
    await open(makeStore([], [task({ status: 'pending' }), task({ status: 'progress' }), task({ status: 'done', doneAt: NOON.getTime() - DAY })]))
    expect(screen.getByText('Pending, 1')).toBeInTheDocument()
    expect(screen.getByText('In progress, 1')).toBeInTheDocument()
    expect(screen.getByText('Done in the last 7 days, 1')).toBeInTheDocument()
  })

  it('lists the cards alphabetically, ignoring case, with the last two folders', async () => {
    await open(makeStore([project('b', { name: 'zeta', folder: 'C:\\code\\one\\zeta' }), project('a', { name: 'Alpha' })], []))
    const names = screen.getAllByRole('link').map((l) => l.querySelector('.cc-proj__name')?.textContent)
    expect(names).toEqual(['Alpha', 'zeta'])
    expect(screen.getByText('one\\zeta')).toBeInTheDocument()
  })

  it('has no Run task with Claude button (AC 6)', async () => {
    await open(makeStore([project('alpha')], []))
    expect(screen.queryByRole('button', { name: /run task with claude/i })).toBeNull()
    expect(screen.getByRole('button', { name: 'Add task' })).toBeInTheDocument()
  })

  it('shows skeletons, not zeros, before the first data arrives', () => {
    data = makeStore([], [])
    render(<MemoryRouter><Home /></MemoryRouter>)
    expect(document.querySelectorAll('.cc-stat[aria-busy="true"]')).toHaveLength(5)
    expect(screen.queryByText('00')).toBeNull()
    expect(screen.queryByText('No projects yet')).toBeNull()
  })

  it('offers New project when there are no projects', async () => {
    await open(makeStore([], []))
    expect(screen.getByRole('heading', { name: 'No projects yet' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New project' })).toBeInTheDocument()
  })

  it('disables the command trigger with its reason when the Claude CLI is missing', async () => {
    machine = cliRow('not-found')
    await open(makeStore([], []))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    const trigger = screen.getByRole('button', { name: /Tell Claude what to do/ })
    expect(trigger).toBeDisabled()
    expect(trigger).toHaveAccessibleDescription('Claude CLI not found')
  })
})

describe('Home agenda (T09.05)', () => {
  const at = NOON.getTime()
  const MIN = 60_000
  const withCalendar = (calendar: Store['calendar']) => ({ ...makeStore([project('alpha')], []), calendar })
  const meetings = [
    { title: 'Client check-in', start: at + 25 * MIN, end: at + 55 * MIN, joinUrl: 'https://meet.example.test/c' },
    { title: 'Planning', start: at + 180 * MIN, end: at + 240 * MIN },
  ]

  it('says the next meeting in the header and the agenda, then Now at the start, then drops it at its end (AC 1, AC 2)', async () => {
    await open(withCalendar({ events: meetings, fetchedAt: at - 4 * MIN, state: 'ok' }))
    const panel = screen.getByRole('region', { name: 'Rest of today' })
    expect(screen.getByText('Next meeting in 25 min')).toBeInTheDocument()
    expect(within(panel).getByText('in 25 min')).toBeInTheDocument()
    expect(within(panel).getByText('From Google Calendar · updated 4 min ago · refreshes every 10 min')).toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: 'Join Client check-in' })).toHaveAttribute('target', '_blank')
    expect(within(panel).queryByRole('link', { name: 'Join Planning' })).toBeNull()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(25 * MIN)
    })
    expect(screen.getByText('Next meeting now')).toBeInTheDocument()
    expect(within(panel).getByText('Now')).toBeInTheDocument()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * MIN)
    })
    expect(within(panel).queryByText('Client check-in')).toBeNull()
    expect(screen.getByText(/^Next meeting in 2 h 5 min$/)).toBeInTheDocument()
  })

  it('says there are no more meetings when the last one is over', async () => {
    await open(withCalendar({ events: [{ title: 'Done', start: at - 60 * MIN, end: at - 30 * MIN }], fetchedAt: at, state: 'ok' }))
    expect(screen.getByText('No more meetings today')).toBeInTheDocument()
    expect(screen.getAllByText('No more meetings today.').length).toBe(1)
  })

  it('keeps a stale cache on screen with its last good time and no dialog (AC 3, negative)', async () => {
    await open(withCalendar({ events: meetings, fetchedAt: new Date(2026, 9, 17, 9, 40).getTime(), state: 'stale', lastError: 'x' }))
    const panel = screen.getByRole('region', { name: 'Rest of today' })
    expect(within(panel).getByText("Couldn't refresh from Google Calendar · last updated 09:40")).toBeInTheDocument()
    expect(within(panel).getByText('Client check-in')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('shows nothing about meetings in the header when the calendar is unavailable or not connected', async () => {
    await open(withCalendar({ events: [], state: 'disconnected' }))
    expect(screen.queryByText(/Next meeting|No more meetings today$/)).toBeNull()
    expect(screen.getByText('Connect Google Calendar to your claude.ai account to see meetings here.')).toBeInTheDocument()
  })

  it('has no prep text or action (AC 5, negative)', async () => {
    await open(withCalendar({ events: meetings, fetchedAt: at, state: 'ok' }))
    expect(screen.queryByText(/prep/i)).toBeNull()
    expect(screen.queryByRole('button', { name: /prep/i })).toBeNull()
  })

  it('Refresh calendar is busy until the server answers, keeps focus and is announced only for a manual refresh', async () => {
    let answer!: () => void
    const done = new Promise<void>((resolve) => (answer = resolve))
    const base = vi.mocked(globalThis.fetch).getMockImplementation() as (url: string, init?: RequestInit) => Promise<Response>
    const spy = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/calendar/refresh') {
        await done
        return new Response('{}')
      }
      return base(url, init)
    })
    vi.stubGlobal('fetch', spy)
    await open(withCalendar({ events: meetings, fetchedAt: at - 4 * MIN, state: 'ok' }))
    const panel = screen.getByRole('region', { name: 'Rest of today' })
    expect(panel.querySelector('.cc-panel__foot')).toHaveAttribute('aria-live', 'off')
    const refresh = within(panel).getByRole('button', { name: 'Refresh calendar' })
    refresh.focus()
    await act(async () => {
      fireEvent.click(refresh)
      fireEvent.click(refresh)
    })
    expect(refresh).toHaveAttribute('aria-busy', 'true')
    expect(panel).toHaveAttribute('aria-busy', 'true')
    expect(panel.querySelector('.cc-panel__foot')).toHaveAttribute('aria-live', 'polite')
    expect(spy.mock.calls.filter(([url]) => url === '/api/calendar/refresh')).toHaveLength(1)
    await act(async () => {
      answer()
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(refresh).not.toHaveAttribute('aria-busy')
    expect(refresh).toHaveFocus()
    // The answer itself is read; a later minute tick is not.
    expect(panel.querySelector('.cc-panel__foot')).toHaveAttribute('aria-live', 'polite')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(25 * MIN)
    })
    expect(panel.querySelector('.cc-panel__foot')).toHaveAttribute('aria-live', 'off')
  })
})
