import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ClaudeSession, Store, Task } from '../../../shared/model.ts'
import { project, store as makeStore, task as makeTask } from '../../../tests/store-builders.ts'
import { cache } from '../../data/cache.ts'
import { resetDrafts } from './drafts.ts'
import { NewConversationRoute, NewSessionRoute } from './NewSessionPage.tsx'
import { SessionRoute } from './SessionPage.tsx'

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

const NOW = new Date('2026-11-23T12:00:00').getTime()
const made: ClaudeSession = {
  id: 's-new',
  claudeSessionId: 'c-new',
  accountId: 'system',
  owner: { kind: 'project', projectId: 'alpha' },
  cwd: 'C:/fixtures/alpha',
  title: 'What does this folder do?',
  view: 'chat',
  permissionMode: 'acceptEdits',
  state: 'working',
  createdAt: NOW,
  updatedAt: NOW,
  rev: 1,
}

let data: Store
let created: { status: number; body: object }
let calls: { method: string; url: string; body?: unknown }[]

vi.stubGlobal('EventSource', FakeEventSource)
vi.stubGlobal(
  'fetch',
  vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ method: init?.method ?? 'GET', url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined })
    const json = (body: object, status = 200) => new Response(JSON.stringify(body), { status })
    if (url === '/api/sessions' && init?.method === 'POST') return json(created.body, created.status)
    if (url.endsWith('/models')) return json({ models: [] })
    if (url.endsWith('/history')) return json({ items: [] })
    if (url.endsWith('/live')) return json({ live: { state: 'working', startedAt: NOW }, prompts: [], items: [] })
    if (url === '/api/folders/check') return json({ ok: true, path: 'C:/fixtures/alpha' })
    if (url === '/api/machine') return json({ rows: [{ id: 'claude-cli', label: 'Claude CLI', state: 'found', path: '', reason: '' }], checkedAt: '' })
    return json({ store: structuredClone(data), rev: 1 })
  }),
)

const posts = () => calls.filter((c) => c.method === 'POST' && c.url === '/api/sessions')

async function open(at = '/sessions/new?project=alpha', projects = [project('alpha')], tasks: Task[] = [], sessions: ClaudeSession[] = []) {
  data = { ...makeStore(projects, tasks), sessions }
  const view = render(
    <MemoryRouter initialEntries={['/projects/alpha/sessions', at]} initialIndex={1}>
      <Routes>
        <Route path="projects/:id/sessions" element={<p>The tab</p>} />
        <Route path="conversations/new" element={<NewConversationRoute />} />
        <Route path="sessions/new" element={<NewSessionRoute />} />
        <Route path="sessions/:id" element={<SessionRoute />} />
      </Routes>
    </MemoryRouter>,
  )
  await act(async () => {
    FakeEventSource.last.emit('hello', { connId: 'c', rev: 1 })
    await vi.advanceTimersByTimeAsync(0)
  })
  return view
}

const box = () => screen.getByRole('textbox', { name: 'Message to Claude' })

async function say(text: string) {
  await act(async () => {
    fireEvent.change(box(), { target: { value: text } })
  })
  await act(async () => {
    fireEvent.keyDown(box(), { key: 'Enter' })
    await vi.advanceTimersByTimeAsync(0)
  })
}

beforeEach(() => {
  calls = []
  created = { status: 201, body: { sessionId: made.id, session: made } }
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: NOW })
})
afterEach(() => {
  cache.stop()
  resetDrafts()
  vi.useRealTimers()
})

describe('T16.05 the empty session page', () => {
  it('opens titled New session with the box focused, and creates nothing on its own (AC 2)', async () => {
    await open()
    expect(screen.getByRole('heading', { level: 1, name: 'New session' })).toBeInTheDocument()
    expect(box()).toHaveFocus()
    expect(screen.getByText(', permission mode').parentElement).toHaveTextContent('Accept edits')
    expect(posts()).toEqual([])
  })

  it('after create, the page reads the settled record before any changes event (AC 1a)', async () => {
    await open()
    await say('What does this folder do?')
    expect(posts()).toHaveLength(1)
    expect(posts()[0].body).toEqual({ owner: { kind: 'project', projectId: 'alpha' }, prompt: 'What does this folder do?' })
    // The state the cache holds has no such session and no event came: only the create reply can have put it there.
    expect(cache.session('s-new')).toMatchObject({ title: 'What does this folder do?' })
    expect(screen.getByRole('heading', { level: 1, name: 'What does this folder do?' })).toBeInTheDocument()
    expect(screen.queryByText("That session isn't here any more")).toBeNull()
    expect(box()).toHaveFocus()
  })

  it('the session replaces the empty page in history, so Back does not return to it', async () => {
    await open()
    await say('Hello')
    expect(screen.getByRole('heading', { level: 1, name: 'What does this folder do?' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: 'New session' })).toBeNull()
  })

  it('a failed create keeps the typed text with Try again, and Try again sends it once more (C-CHAT-5)', async () => {
    created = { status: 500, body: { error: 'The helper is busy' } }
    await open()
    await say('Look around')
    expect(screen.getByText("Couldn't send: The helper is busy.")).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'New session' })).toBeInTheDocument()
    created = { status: 201, body: { sessionId: made.id, session: made } }
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(posts().map((c) => (c.body as { prompt: string }).prompt)).toEqual(['Look around', 'Look around'])
    expect(screen.getByRole('heading', { level: 1, name: 'What does this folder do?' })).toBeInTheDocument()
  })

  it('a folder that is gone at the first message shows C-START-19 with Change folder and keeps the words (AC 7)', async () => {
    created = { status: 400, body: { error: "Couldn't start Claude: alpha's folder isn't on this machine any more", reason: "alpha's folder isn't on this machine any more" } }
    await open()
    await say('Look around')
    expect(screen.getByText("Couldn't start Claude: alpha's folder isn't on this machine any more.")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Change folder' })).toBeInTheDocument()
    expect(box()).toHaveValue('Look around')
    expect(box()).toBeDisabled()
  })

  it('an archived project disables the box with its reason and sends nothing (AC 5, negative)', async () => {
    await open('/sessions/new?project=alpha', [project('alpha', { closedAt: NOW - 1000 })])
    expect(screen.getByText('This project is archived. Unarchive it to continue.')).toBeInTheDocument()
    expect(box()).toBeDisabled()
    expect(posts()).toEqual([])
  })

  it('a project that is not there says so instead of an empty page (negative)', async () => {
    await open('/sessions/new?project=nope')
    expect(screen.getByRole('heading', { name: "That project isn't here any more" })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Message to Claude' })).toBeNull()
  })

  it('what was typed and not sent stays for the next New session in the same project', async () => {
    const first = await open()
    await act(async () => void fireEvent.change(box(), { target: { value: 'half a thought' } }))
    expect(posts()).toEqual([])
    first.unmount()
    cache.stop()
    await open()
    expect(box()).toHaveValue('half a thought')
  })
})

describe('T16.12 the empty conversation page', () => {
  const talk: ClaudeSession = { ...made, id: 's-talk', owner: { kind: 'general' }, cwd: 'C:/data/conversations', title: 'Edit README', permissionMode: 'default', readOnly: true }

  it('opens titled New conversation with the box focused and Read-only instead of a mode pill, creating nothing (AC 2)', async () => {
    await open('/conversations/new')
    expect(screen.getByRole('heading', { level: 1, name: 'New conversation' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'General conversations' })).toHaveAttribute('href', '/conversations')
    expect(box()).toHaveFocus()
    expect(screen.getByText('Read-only')).toBeInTheDocument()
    expect(screen.queryByText(', permission mode')).toBeNull()
    expect(posts()).toEqual([])
  })

  it('the first message creates a general session, and the page reads the settled record before any changes event (AC 4a)', async () => {
    created = { status: 201, body: { sessionId: talk.id, session: talk } }
    await open('/conversations/new')
    await say('Edit README')
    expect(posts()).toHaveLength(1)
    expect(posts()[0].body).toEqual({ owner: { kind: 'general' }, prompt: 'Edit README' })
    expect(cache.session('s-talk')).toMatchObject({ title: 'Edit README' })
    expect(screen.getByRole('heading', { level: 1, name: 'Edit README' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'General conversations' })).toHaveAttribute('href', '/conversations')
    expect(screen.queryByText("That session isn't here any more")).toBeNull()
    expect(screen.getByText('Read-only')).toBeInTheDocument()
  })

  it('a failed create keeps the typed text with Try again', async () => {
    created = { status: 500, body: { error: 'The helper is busy' } }
    await open('/conversations/new')
    await say('Look around')
    expect(screen.getByText("Couldn't send: The helper is busy.")).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'New conversation' })).toBeInTheDocument()
  })
})

describe('T18.02 the empty page of a general-task conversation', () => {
  const steven = makeTask({ id: 't-steven', title: 'Help Steven understand the Agent SDK', details: 'He joins on Monday.' })
  const talk: ClaudeSession = { ...made, id: 's-steven', owner: { kind: 'task', taskId: 't-steven' }, cwd: 'C:/data/conversations', title: steven.title, permissionMode: 'default', readOnly: true }

  it('opens with the title, a blank line and the details in the box, Read-only instead of a mode pill, and creates nothing (AC 6)', async () => {
    await open('/sessions/new?for=t-steven', [], [steven])
    expect(screen.getByRole('heading', { level: 1, name: 'New conversation' })).toBeInTheDocument()
    expect(box()).toHaveValue('Help Steven understand the Agent SDK\n\nHe joins on Monday.')
    expect(box()).toHaveFocus()
    expect(screen.getByText('Read-only')).toBeInTheDocument()
    expect(screen.queryByText(', permission mode')).toBeNull()
    expect(screen.getByRole('link', { name: 'General tasks' })).toHaveAttribute('href', '/general')
    expect(screen.getByRole('link', { name: steven.title })).toHaveAttribute('href', '/general?task=t-steven')
    expect(posts()).toEqual([])
  })

  it('a task with no details starts with its title only', async () => {
    await open('/sessions/new?for=t-steven', [], [{ ...steven, details: '  ' }])
    expect(box()).toHaveValue('Help Steven understand the Agent SDK')
  })

  it('the edited message creates the session of the task, and the page becomes the session page', async () => {
    created = { status: 201, body: { sessionId: talk.id, session: talk } }
    await open('/sessions/new?for=t-steven', [], [steven])
    await say('Explain the SDK loop')
    expect(posts()).toHaveLength(1)
    expect(posts()[0].body).toEqual({ owner: { kind: 'task', taskId: 't-steven' }, prompt: 'Explain the SDK loop' })
    expect(cache.session('s-steven')).toMatchObject({ readOnly: true })
    expect(screen.getByRole('heading', { level: 1, name: steven.title })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'General tasks' })).toHaveAttribute('href', '/general')
    expect(screen.queryByText("That session isn't here any more")).toBeNull()
  })

  it('T18.07 for= a task that has a conversation opens that conversation instead of the empty page (AC 3, BUG-120)', async () => {
    await open('/sessions/new?for=t-steven', [], [steven], [talk])
    expect(screen.getByRole('heading', { level: 1, name: steven.title })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: 'New conversation' })).toBeNull()
    expect(posts()).toEqual([])
  })

  it('T18.07 refused because a conversation exists: one full stop, Open conversation, no Try again, text kept (AC 2, AC 7)', async () => {
    created = { status: 409, body: { error: 'This task already has a Claude conversation.', sessionId: 's-steven' } }
    await open('/sessions/new?for=t-steven', [], [steven])
    await say('Explain the SDK loop')
    const note = screen.getByRole('alert')
    expect(note).toHaveTextContent("Couldn't send: This task already has a Claude conversation.")
    expect(note.textContent).not.toContain('..')
    expect(screen.getByRole('link', { name: 'Open conversation' })).toHaveAttribute('href', '/sessions/s-steven')
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    expect(box()).toHaveValue('Explain the SDK loop')
    expect(screen.getByRole('heading', { level: 1, name: 'New conversation' })).toBeInTheDocument()
  })

  it('T18.07 other send failures keep Try again and end with one full stop (AC 4)', async () => {
    created = { status: 500, body: { error: "Command Center's helper isn't reachable." } }
    await open('/sessions/new?for=t-steven', [], [steven])
    await say('Explain the SDK loop')
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't send: Command Center's helper isn't reachable.")
    expect(screen.getByRole('alert').textContent).not.toContain('..')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Open conversation' })).toBeNull()
  })

  it('a task that is gone, or that moved into a project, says so instead of an empty page (negative)', async () => {
    await open('/sessions/new?for=nope', [], [steven])
    expect(screen.getByRole('heading', { name: "That task isn't here any more" })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Message to Claude' })).toBeNull()
  })
})
