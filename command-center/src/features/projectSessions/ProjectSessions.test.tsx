import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ClaudeSession, Store } from '../../../shared/model.ts'
import { project, store as makeStore, task } from '../../../tests/store-builders.ts'
import { cache } from '../../data/cache.ts'
import { ProjectTabs } from '../../pages/ProjectTabs.tsx'
import { ProjectSessionsPage } from '../../pages/ProjectSessionsPage.tsx'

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
  emit(name: string, data: object) {
    this.listeners.get(name)?.forEach((l) => l(new MessageEvent(name, { data: JSON.stringify(data) })))
  }
}

const NOON = new Date('2026-11-23T12:00:00')
const MIN = 60_000
let data: Store
let folderOk = true
vi.stubGlobal('EventSource', FakeEventSource)
vi.stubGlobal(
  'fetch',
  vi.fn(async (url: string) => {
    if (url === '/api/folders/check') return new Response(JSON.stringify(folderOk ? { ok: true, path: 'C:/fixtures/alpha' } : { ok: false, reason: 'missing' }))
    if (url.startsWith('/api/claude-md') || url.includes('/claude-md')) return new Response(JSON.stringify({ exists: false, folderMissing: !folderOk }))
    return new Response(JSON.stringify({ store: structuredClone(data), rev: 1 }))
  }),
)

const session = (id: string, over: Partial<ClaudeSession> = {}): ClaudeSession => ({
  id,
  claudeSessionId: `c-${id}`,
  accountId: 'system',
  owner: { kind: 'project', projectId: 'alpha' },
  cwd: 'C:/fixtures/alpha',
  title: `Session ${id}`,
  view: 'chat',
  permissionMode: 'default',
  state: 'idle',
  createdAt: NOON.getTime() - 60 * MIN,
  updatedAt: NOON.getTime() - 60 * MIN,
  lastActivityAt: NOON.getTime() - 60 * MIN,
  rev: 1,
  ...over,
})

function Where() {
  const { pathname, search } = useLocation()
  return <p data-testid="where">{pathname + search}</p>
}

async function open(sessions: ClaudeSession[], { archived = false, tasks = [] as ReturnType<typeof task>[], at = '/projects/alpha/sessions' } = {}) {
  data = { ...makeStore([project('alpha', archived ? { closedAt: NOON.getTime() - 1000 } : {})], tasks), sessions }
  render(
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route path="projects/:id/sessions" element={<ProjectSessionsPage />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
  await act(async () => {
    FakeEventSource.last.emit('hello', { connId: 'c', rev: 1 })
    await vi.advanceTimersByTimeAsync(0)
  })
}

beforeEach(() => {
  folderOk = true
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: NOON })
})
afterEach(() => {
  cache.stop()
  vi.useRealTimers()
})

const rows = () => within(screen.getByRole('region', { name: 'Claude sessions' })).getAllByRole('link')
const titles = () => rows().map((row) => row.querySelector('.cc-srow__title')?.textContent)
/** A click, then the timers and promises it set going (user-event waits on a real timer, which fake timers stop). */
const press = (element: HTMLElement) =>
  act(async () => {
    fireEvent.click(element)
    await vi.advanceTimersByTimeAsync(0)
  })

describe('T16.05 the project Claude sessions tab', () => {
  it('order waiting, working, then newest (AC 3)', async () => {
    const t = (n: number) => NOON.getTime() - n * MIN
    await open([
      session('idle-old', { lastActivityAt: t(50) }),
      session('working', { state: 'working', lastActivityAt: t(9) }),
      session('idle-new', { lastActivityAt: t(2) }),
      session('waiting', { state: 'waiting', question: 'Run `npm test`?', lastActivityAt: t(30) }),
    ])
    expect(titles()).toEqual(['Session waiting', 'Session working', 'Session idle-new', 'Session idle-old'])
    const first = rows()[0]
    expect(first).toHaveAccessibleName(/^Session waiting.*alpha.*Run `npm test`\?.*Waiting for you.*Last active 30 min ago.*Chat$/)
    expect(first).toHaveAttribute('href', '/sessions/waiting')
    expect(screen.getByText('1 waiting for you · 1 working')).toBeInTheDocument()
  })

  it('lists only this project\'s own sessions: no task sessions, no other project\'s, no general (negative)', async () => {
    await open(
      [
        session('mine'),
        session('of-task', { owner: { kind: 'task', taskId: 't1' } }),
        session('other', { owner: { kind: 'project', projectId: 'beta' } }),
        session('talk', { owner: { kind: 'general' } }),
      ],
      { tasks: [task({ id: 't1', projectId: 'alpha' })] },
    )
    expect(titles()).toEqual(['Session mine'])
  })

  it('20 then Show older, which shows the rest (AC 4)', async () => {
    const many = Array.from({ length: 25 }, (_, i) => session(`s${String(i).padStart(2, '0')}`, { lastActivityAt: NOON.getTime() - (i + 1) * MIN }))
    await open(many)
    expect(rows()).toHaveLength(20)
    const more = screen.getByRole('button', { name: 'Show older (5)' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    await press(more)
    expect(rows()).toHaveLength(25)
    expect(screen.getByRole('button', { name: 'Hide older (5)' })).toHaveAttribute('aria-expanded', 'true')
    // Exactly 20 sessions show no button (negative).
  })

  it('exactly 20 sessions have no Show older (negative)', async () => {
    await open(Array.from({ length: 20 }, (_, i) => session(`s${i}`)))
    expect(rows()).toHaveLength(20)
    expect(screen.queryByRole('button', { name: /Show older/ })).toBeNull()
  })

  it('empty state with New session, and three skeleton rows while loading', async () => {
    data = { ...makeStore([project('alpha')], []), sessions: [] }
    render(
      <MemoryRouter initialEntries={['/projects/alpha/sessions']}>
        <Routes>
          <Route path="projects/:id/sessions" element={<ProjectSessionsPage />} />
        </Routes>
      </MemoryRouter>,
    )
    const card = screen.getByRole('region', { name: 'Claude sessions' })
    expect(card).toHaveAttribute('aria-busy', 'true')
    expect(card.querySelectorAll('.cc-skel')).toHaveLength(3)
    expect(screen.queryByRole('button', { name: 'New session' })).toBeNull()
    await act(async () => {
      FakeEventSource.last.emit('hello', { connId: 'c', rev: 1 })
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByRole('heading', { name: 'No Claude sessions in this project yet.' })).toBeInTheDocument()
    expect(screen.getByText('Start one to ask Claude about this folder without making a task.')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'New session' })).toHaveLength(1)
  })

  it('archived: the list is read-only with no New session, and the rows still open (AC 5)', async () => {
    await open([session('a'), session('b')], { archived: true })
    expect(screen.queryByRole('button', { name: 'New session' })).toBeNull()
    expect(rows()).toHaveLength(2)
    expect(rows()[0]).toHaveAttribute('href', '/sessions/a')
  })

  it('archived and empty: no New session either (negative)', async () => {
    await open([], { archived: true })
    expect(screen.queryByRole('button', { name: 'New session' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'No Claude sessions in this project yet.' })).toBeInTheDocument()
  })

  it('New session opens the empty page for this project, with no request to make a session (AC 2)', async () => {
    await open([session('a')])
    await press(screen.getByRole('button', { name: 'New session' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/sessions/new?project=alpha')
    const posts = vi.mocked(fetch).mock.calls.filter(([, init]) => init?.method === 'POST' && String(init.body).includes('owner'))
    expect(posts).toEqual([])
  })

  it('a missing folder shows C-START-19 with Change folder and opens nothing (AC 7, negative)', async () => {
    await open([session('a')])
    folderOk = false
    await press(screen.getByRole('button', { name: 'New session' }))
    const alert = screen.getByText("Couldn't start Claude: alpha's folder isn't on this machine any more.").closest('[role="alert"]') as HTMLElement
    expect(within(alert).getByRole('button', { name: 'Change folder' })).toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent('/projects/alpha/sessions')
    await press(within(alert).getByRole('button', { name: 'Change folder' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/projects/alpha/context')
  })
})

describe('T16.05 the tab count (AC 6)', () => {
  const tabs = (count?: number) => (
    <MemoryRouter>
      <ProjectTabs id="alpha" active="sessions" count={count} ready />
    </MemoryRouter>
  )

  async function load(sessions: ClaudeSession[]) {
    data = { ...makeStore([project('alpha')], []), sessions }
    render(tabs())
    await act(async () => {
      FakeEventSource.last.emit('hello', { connId: 'c', rev: 1 })
      await vi.advanceTimersByTimeAsync(0)
    })
  }

  it('two waiting sessions: "Claude sessions 2", named with what the number means', async () => {
    await load([session('a', { state: 'waiting' }), session('b', { state: 'waiting' }), session('c', { state: 'working' }), session('d', { state: 'waiting', owner: { kind: 'project', projectId: 'beta' } })])
    const link = screen.getByRole('link', { name: /^Claude sessions/ })
    expect(link).toHaveAccessibleName('Claude sessions 2 waiting for you')
    expect(link).toHaveAttribute('aria-current', 'page')
    expect(link).toHaveAttribute('href', '/projects/alpha/sessions')
  })

  it('none waiting: no number (negative)', async () => {
    await load([session('a', { state: 'working' }), session('b')])
    expect(screen.getByRole('link', { name: 'Claude sessions' })).toBeInTheDocument()
    expect(document.querySelector('.cc-tab__count')).toBeNull()
  })
})
