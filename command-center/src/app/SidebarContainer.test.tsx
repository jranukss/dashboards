import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigationType } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MachineReport } from '../../shared/machine.ts'
import type { Store } from '../../shared/model.ts'
import { claudeSession, project, store as makeStore, task } from '../../tests/store-builders.ts'
import { cache } from '../data/cache.ts'
import { SidebarContainer } from './SidebarContainer.tsx'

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
  hello() {
    this.listeners.get('hello')?.forEach((l) => l(new MessageEvent('hello', { data: JSON.stringify({ connId: 'c', rev: 1 }) })))
  }
}

const report = (cli: 'found' | 'not-found'): MachineReport => ({
  checkedAt: '2026-10-20T09:00:00Z',
  rows: [
    { id: 'claude-cli', label: 'Claude CLI', state: cli, path: '', reason: '' },
    { id: 'calendar', label: 'Google Calendar', state: 'pending', path: '', reason: '' },
  ],
})

let data: Store
let machine: MachineReport | 'down'

vi.stubGlobal('EventSource', FakeEventSource)
vi.stubGlobal(
  'fetch',
  vi.fn(async (url: string) => {
    if (url === '/api/machine') {
      if (machine === 'down') throw new TypeError('Failed to fetch')
      return new Response(JSON.stringify(machine))
    }
    return new Response(JSON.stringify({ store: structuredClone(data), rev: 1 }))
  }),
)

function Where() {
  return <p data-testid="where" data-how={useNavigationType()}>{useLocation().pathname}</p>
}

async function open(store: Store, path = '/') {
  data = store
  render(
    <MemoryRouter initialEntries={[path]}>
      <SidebarContainer />
      <Where />
    </MemoryRouter>,
  )
  await act(async () => {
    FakeEventSource.last.hello()
    await vi.advanceTimersByTimeAsync(0)
  })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: new Date(2026, 9, 20, 23, 59, 0) })
  machine = report('found')
})

afterEach(() => {
  cache.stop()
  vi.useRealTimers()
})

describe('SidebarContainer', () => {
  it('lists active projects alphabetically with open counts, and archived ones apart without counts (AC 1)', async () => {
    await open(
      makeStore(
        [project('p-b', { name: 'beta' }), project('p-a', { name: 'Alpha' }), project('p-old', { name: 'Old', closedAt: 1 })],
        [task({ projectId: 'p-b' }), task({ projectId: 'p-b', status: 'review' }), task({ projectId: 'p-b', status: 'done' }), task({ projectId: 'p-old' }), task({})],
      ),
    )
    const names = screen.getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(names.filter((h) => h?.startsWith('/projects/'))).toEqual(['/projects/p-a', '/projects/p-b'])
    expect(screen.getByRole('link', { name: 'Alpha 0 open tasks' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'beta 2 open tasks' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'General tasks 1 open tasks' })).toHaveAttribute('href', '/general')
    expect(screen.queryByRole('link', { name: /^Old/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Archived projects 1 archived' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('General conversations sits under General tasks with no count, even while a conversation works (T16.12 AC 1, AC 6)', async () => {
    const talk = { id: 's1', claudeSessionId: 'c1', accountId: 'system', owner: { kind: 'general' as const }, cwd: 'C:/fixtures/conversations', title: 'Talk', view: 'chat' as const, permissionMode: 'default' as const, state: 'working' as const, createdAt: 1, updatedAt: 1, rev: 1 }
    await open({ ...makeStore([project('p-a')], []), sessions: [talk] })
    const links = screen.getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(links.indexOf('/conversations')).toBe(links.indexOf('/general') + 1)
    expect(screen.getByRole('link', { name: 'General conversations' })).toHaveAttribute('href', '/conversations')
    expect(screen.getByRole('link', { name: 'General tasks 0 open tasks' })).toBeInTheDocument()
  })

  it('has no Archived projects row when nothing is archived (AC 2)', async () => {
    await open(makeStore([project('p-a')], []))
    expect(screen.queryByRole('button', { name: /Archived projects/ })).toBeNull()
  })

  it('opens the Archived projects disclosure on an archived project page', async () => {
    await open(makeStore([project('p-old', { name: 'Old', closedAt: 1 })], []), '/projects/p-old')
    expect(screen.getByRole('button', { name: /Archived projects/ })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('link', { name: 'Old' })).toHaveAttribute('aria-current', 'page')
  })

  it('hides the Due dates count at zero', async () => {
    await open(makeStore([project('p-a')], [task({ projectId: 'p-a', due: '2026-10-21' })]))
    expect(screen.getByRole('link', { name: 'Due dates' })).toBeInTheDocument()
  })

  it('turns the Due dates count red when a task becomes overdue at midnight, without a reload (AC 3)', async () => {
    await open(makeStore([project('p-a')], [task({ projectId: 'p-a', due: '2026-10-20' })]))
    const badge = () => screen.getByRole('link', { name: 'Due dates 1 due today or overdue' })
    expect(badge().querySelector('.cc-nav__meta--danger')).toBeNull()
    await act(async () => void (await vi.advanceTimersByTimeAsync(2 * 60_000)))
    expect(badge().querySelector('.cc-nav__meta--danger')).not.toBeNull()
  })

  it('says "due today" for the weekly sync notes on its due weekday', async () => {
    vi.setSystemTime(new Date(2026, 9, 20, 9, 0))
    await open(makeStore([], []))
    expect(screen.getByRole('link', { name: /Weekly sync notes/ })).toHaveTextContent('due today')
  })

  it('says "due Tue" on any other day', async () => {
    vi.setSystemTime(new Date(2026, 9, 21, 9, 0))
    await open(makeStore([], []))
    expect(screen.getByRole('link', { name: /Weekly sync notes/ })).toHaveTextContent('due Tue')
  })

  it('navigates inside the app on a row click, and marks the row active', async () => {
    await open(makeStore([project('p-a', { name: 'Alpha' })], []))
    fireEvent.click(screen.getByRole('link', { name: /Alpha/ }))
    expect(screen.getByTestId('where')).toHaveTextContent('/projects/p-a')
    expect(screen.getByRole('link', { name: /Alpha/ })).toHaveAttribute('aria-current', 'page')
  })

  it('clicking the current page replaces instead of pushing, and another page pushes (BUG-036)', async () => {
    await open(makeStore([project('p-a', { name: 'Alpha' }), project('p-b', { name: 'Beta' })], []), '/projects/p-a')
    fireEvent.click(screen.getByRole('link', { name: /Alpha/ }))
    expect(screen.getByTestId('where')).toHaveAttribute('data-how', 'REPLACE')
    fireEvent.click(screen.getByRole('link', { name: /Beta/ }))
    expect(screen.getByTestId('where')).toHaveAttribute('data-how', 'PUSH')
    expect(screen.getByTestId('where')).toHaveTextContent('/projects/p-b')
  })

  it('marks no row current on an address that belongs to none (BUG-037)', async () => {
    await open(makeStore([project('p-a')], []), '/nope')
    expect(document.querySelector('[aria-current="page"]')).toBeNull()
  })

  it('marks Home current on / (BUG-037)', async () => {
    await open(makeStore([project('p-a')], []), '/')
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
  })

  it('shows the Claude CLI status line, linking to Settings, Machine', async () => {
    await open(makeStore([], []))
    expect(screen.getByRole('link', { name: 'Claude CLI connected · saving to data/' })).toHaveAttribute('href', '/settings#machine')
  })

  it('says when the Claude CLI is not found', async () => {
    machine = report('not-found')
    await open(makeStore([], []))
    expect(screen.getByRole('link', { name: 'Claude CLI not found' })).toBeInTheDocument()
  })

  it('shows no status lines when the machine report does not arrive', async () => {
    machine = 'down'
    await open(makeStore([], []))
    expect(screen.queryByText(/Claude CLI/)).toBeNull()
  })

  it('T09.05 shows the calendar line from the cache: via connector, or unavailable with the last good time', async () => {
    const at = new Date(2026, 9, 20, 9, 40).getTime()
    await open({ ...makeStore([], []), calendar: { events: [], fetchedAt: at, state: 'ok' } })
    expect(screen.getByRole('link', { name: 'Google Calendar via connector' })).toHaveAttribute('href', '/settings#machine')
    cache.stop()
    await open({ ...makeStore([], []), calendar: { events: [], fetchedAt: at, state: 'stale', lastError: 'x' } })
    expect(screen.getAllByRole('link', { name: 'Google Calendar unavailable · last updated 09:40' }).length).toBeGreaterThan(0)
  })

  it('T09.05 says the calendar is not connected, and unavailable with no cache time', async () => {
    await open({ ...makeStore([], []), calendar: { events: [], state: 'disconnected' } })
    expect(screen.getByRole('link', { name: 'Google Calendar not connected' })).toBeInTheDocument()
    cache.stop()
    await open({ ...makeStore([], []), calendar: { events: [], state: 'unavailable' } })
    expect(screen.getAllByRole('link', { name: 'Google Calendar unavailable' }).length).toBeGreaterThan(0)
  })

  it('T20.07 shows the helper line only while sessions work or wait, linking to Settings, Machine', async () => {
    const owner = { kind: 'general' } as const
    await open({ ...makeStore([], []), sessions: [claudeSession({ owner, state: 'idle' }), claudeSession({ owner, state: 'stopped' })] })
    expect(screen.queryByText(/Background helper/)).toBeNull()
    cache.stop()
    await open({ ...makeStore([], []), sessions: [claudeSession({ owner, state: 'working' }), claudeSession({ owner, state: 'waiting' }), claudeSession({ owner, state: 'idle' })] })
    const [line] = screen.getAllByRole('link', { name: 'Background helper: 2 working' })
    expect(line).toHaveAttribute('href', '/settings#machine')
    expect(line.querySelector('.cc-live')).toBeInTheDocument()
  })
})
