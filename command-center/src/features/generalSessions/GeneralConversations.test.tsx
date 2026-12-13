import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ClaudeSession, Store } from '../../../shared/model.ts'
import { project, store as makeStore } from '../../../tests/store-builders.ts'
import { cache } from '../../data/cache.ts'
import { GeneralConversations } from './GeneralConversations.tsx'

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

const NOON = new Date('2026-11-24T12:00:00')
const MIN = 60_000
let data: Store
vi.stubGlobal('EventSource', FakeEventSource)
vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ store: structuredClone(data), rev: 1 }))))

const talk = (id: string, over: Partial<ClaudeSession> = {}): ClaudeSession => ({
  id,
  claudeSessionId: `c-${id}`,
  accountId: 'system',
  owner: { kind: 'general' },
  cwd: 'C:/fixtures/conversations',
  title: `Talk ${id}`,
  view: 'chat',
  permissionMode: 'default',
  readOnly: true,
  state: 'idle',
  createdAt: NOON.getTime() - 60 * MIN,
  updatedAt: NOON.getTime() - 60 * MIN,
  lastActivityAt: NOON.getTime() - 60 * MIN,
  rev: 1,
  ...over,
})

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

async function open(sessions: ClaudeSession[], hello = true) {
  data = { ...makeStore([project('alpha')], []), sessions }
  render(
    <MemoryRouter initialEntries={['/conversations']}>
      <Routes>
        <Route path="conversations" element={<GeneralConversations />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
  if (!hello) return
  await act(async () => {
    FakeEventSource.last.emit('hello', { connId: 'c', rev: 1 })
    await vi.advanceTimersByTimeAsync(0)
  })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: NOON })
})
afterEach(() => {
  cache.stop()
  vi.useRealTimers()
})

const card = () => screen.getByRole('region', { name: 'Conversations' })
const rows = () => within(card()).getAllByRole('link')
const titles = () => rows().map((row) => row.querySelector('.cc-srow__title')?.textContent)
const press = (element: HTMLElement) =>
  act(async () => {
    fireEvent.click(element)
    await vi.advanceTimersByTimeAsync(0)
  })

describe('T16.12 the General conversations page', () => {
  it('empty state with C-SES-15 and New conversation, line C-SES-16, no caption (AC 5)', async () => {
    await open([])
    expect(screen.getByRole('heading', { level: 1, name: 'General conversations' })).toBeInTheDocument()
    expect(screen.getByText("Claude can read files and search the web here. It can't change anything.")).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'No general conversations yet.' })).toBeInTheDocument()
    expect(screen.getByText('Start one to ask Claude something without making a task.')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'New conversation' })).toHaveLength(1)
    expect(screen.queryByText('Conversations of general tasks are on their cards.')).toBeNull()
  })

  it('three skeleton rows while loading', async () => {
    await open([], false)
    expect(card()).toHaveAttribute('aria-busy', 'true')
    expect(card().querySelectorAll('.cc-skel')).toHaveLength(3)
  })

  it('lists waiting, working, then newest, rows without a project, and the caption (AC 4)', async () => {
    const t = (n: number) => NOON.getTime() - n * MIN
    await open([
      talk('old', { lastActivityAt: t(50) }),
      talk('working', { state: 'working', lastActivityAt: t(9) }),
      talk('new', { lastActivityAt: t(2) }),
      talk('waiting', { state: 'waiting', question: 'Which file?', lastActivityAt: t(30) }),
    ])
    expect(titles()).toEqual(['Talk waiting', 'Talk working', 'Talk new', 'Talk old'])
    expect(rows()[0]).toHaveAccessibleName(/^Talk waiting.*Which file\?.*Waiting for you.*Last active 30 min ago.*Chat$/)
    expect(rows()[0]).not.toHaveAccessibleName(/alpha/)
    expect(rows()[0]).toHaveAttribute('href', '/sessions/waiting')
    expect(screen.getByText('Conversations of general tasks are on their cards.')).toBeInTheDocument()
  })

  it('lists only free-standing conversations: not sessions of tasks or projects (negative)', async () => {
    await open([talk('mine'), talk('of-task', { owner: { kind: 'task', taskId: 't1' } }), talk('of-project', { owner: { kind: 'project', projectId: 'alpha' } })])
    expect(titles()).toEqual(['Talk mine'])
  })

  it('20 then Show older, which shows the rest', async () => {
    await open(Array.from({ length: 25 }, (_, i) => talk(`s${String(i).padStart(2, '0')}`, { lastActivityAt: NOON.getTime() - (i + 1) * MIN })))
    expect(rows()).toHaveLength(20)
    const more = screen.getByRole('button', { name: 'Show older (5)' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    await press(more)
    expect(rows()).toHaveLength(25)
    expect(screen.getByRole('button', { name: 'Hide older (5)' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('exactly 20 have no Show older (negative)', async () => {
    await open(Array.from({ length: 20 }, (_, i) => talk(`s${i}`)))
    expect(screen.queryByRole('button', { name: /Show older/ })).toBeNull()
  })

  it('New conversation opens the empty page and makes nothing on the server (AC 2)', async () => {
    await open([talk('a')])
    await press(screen.getByRole('button', { name: 'New conversation' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/conversations/new')
    expect(vi.mocked(fetch).mock.calls.filter(([, init]) => init?.method === 'POST')).toEqual([])
  })
})
