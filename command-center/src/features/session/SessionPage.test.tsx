import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { ChatItem, ChatPrompt } from '../../../shared/chat.ts'
import type { ClaudeSession } from '../../../shared/model.ts'
import { project, store, task } from '../../../tests/store-builders.ts'
import { cache } from '../../data/cache.ts'
import { closeToast, toastStore } from '../toasts/useToast.ts'
import { resetDrafts } from './drafts.ts'
import { SessionRoute } from './SessionPage.tsx'
import type { TerminalHandle } from './terminalHandle.ts'

// The terminal view's xterm: a fake that mounts xterm's textarea and hands keys to the handler the way xterm's own listener does.
const xterm = vi.hoisted(() => ({ last: undefined as undefined | { key: (event: KeyboardEvent) => boolean } }))
vi.mock('./xtermHost.ts', () => ({
  createXterm: (): TerminalHandle => {
    const handle = {
      cols: 80,
      rows: 24,
      open(host: HTMLElement) {
        handle.host = host
        host.innerHTML = '<div class="xterm"><textarea class="xterm-helper-textarea" aria-label="Terminal input"></textarea></div>'
        host.querySelector('textarea')!.addEventListener('keydown', (event) => void handle.keyHandler(event))
      },
      host: undefined as HTMLElement | undefined,
      keyHandler: (_event: KeyboardEvent) => true,
      write() {},
      reset() {},
      focus: () => handle.host?.querySelector('textarea')?.focus(),
      fit() {},
      setTheme() {},
      selection: () => '',
      onKey(handler: (event: KeyboardEvent) => boolean) {
        handle.keyHandler = handler
        xterm.last = { key: handler }
      },
      onInput() {},
      onResize() {},
      onSelection() {},
      dispose() {},
    }
    return handle
  },
}))

class IdleSocket {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  readyState = 0
  send() {}
  close() {}
}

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
    this.listeners.get(name)?.forEach((listener) => listener(new MessageEvent(name, { data: JSON.stringify(data) })))
  }
}

const at = new Date('2026-11-22T14:02:00').getTime()
const you = (id: string, text: string, flags: Partial<Extract<ChatItem, { kind: 'you' }>> = {}): ChatItem => ({ kind: 'you', id, at, text, ...flags })
const claude = (id: string, text: string): ChatItem => ({ kind: 'claude', id, at, text })
const record = (over: Partial<ClaudeSession> = {}): ClaudeSession => ({
  id: 's-1',
  claudeSessionId: 'c-1',
  accountId: 'system',
  owner: { kind: 'project', projectId: 'p-play' },
  cwd: 'C:/fixtures/play',
  title: 'Explore the calendar',
  view: 'chat',
  permissionMode: 'default',
  state: 'idle',
  createdAt: at,
  updatedAt: at,
  rev: 1,
  ...over,
})

interface World {
  session: ClaudeSession | undefined
  /** Pages of history, newest first; the cursor of page n+1 is `before=<earlier>` of page n. */
  pages: { items: ChatItem[]; earlier?: number; gone?: true }[]
  live: { state: string; startedAt?: number; lastActivityAt?: number; activity?: string }
  held: ChatItem[]
  prompts: ChatPrompt[]
  folderOk: boolean
  cliFound: boolean
  closedProject: boolean
  sendAnswer: { status: number; body: object }
  /** What `GET /models` lists (nothing while the session has no process) and how `PATCH` answers. */
  models: { value: string; label: string; desc: string }[]
  patchAnswer: { status: number; body: object } | undefined
  deleteAnswer: { status: number; body: object } | undefined
  /** How `POST /view` answers; by default the helper moves the session to the view asked for (a `changes` event follows in the tests that want it). */
  viewAnswer: ((body: { to: ClaudeSession['view']; force?: boolean }) => { status: number; body: object } | Promise<{ status: number; body: object }>) | undefined
  /** The newest rev the server has told the page about. */
  rev: number
  /** How a call to a route of the held messages (send, remove, resume, remove all) answers; unset: `{ ok: true }`. */
  answer: ((method: string, url: string) => { status: number; body: object } | Promise<{ status: number; body: object }> | undefined) | undefined
}
let world: World
let calls: { method: string; url: string; body?: unknown }[]

const reset = () => {
  world = { session: record(), pages: [{ items: [you('h:1', 'Hello'), claude('h:2', 'Hi there')] }], live: { state: 'none' }, held: [], prompts: [], folderOk: true, cliFound: true, closedProject: false, sendAnswer: { status: 200, body: { ok: true } }, models: [], patchAnswer: undefined, deleteAnswer: undefined, viewAnswer: undefined, rev: 1, answer: undefined }
  calls = []
}

const json = (body: object, status = 200) => new Response(JSON.stringify(body), { status })
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  const method = init?.method ?? 'GET'
  calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined })
  const answered = await world.answer?.(method, url)
  if (answered) return json(answered.body, answered.status)
  if (url === '/api/state') return json({ store: { ...store([project('p-play', { name: 'Playground', color: 'teal', ...(world.closedProject && { closedAt: at }) })], [task({ id: 't-1', title: 'Fix the login copy', projectId: 'p-play' }), task({ id: 't-gen', title: 'Help Steven' })]), sessions: world.session ? [world.session] : [] }, rev: world.rev })
  if (url === '/api/machine') return json({ checkedAt: '', rows: [{ id: 'claude-cli', label: 'Claude Code', state: world.cliFound ? 'found' : 'not-found', path: '', reason: '' }] })
  if (url === '/api/folders/check') return json(world.folderOk ? { ok: true, path: 'C:/fixtures/play' } : { ok: false, reason: 'missing' })
  if (url.startsWith('/api/sessions/s-1/history')) {
    const before = /before=(\d+)/.exec(url)?.[1]
    const page = before === undefined ? world.pages[0] : world.pages[world.pages.findIndex((p) => p.earlier === Number(before)) + 1]
    return json(page ?? { items: [] })
  }
  if (url === '/api/sessions/s-1/live') return json({ live: world.live, prompts: world.prompts, items: world.held })
  if (url === '/api/sessions/s-1/send') return json(world.sendAnswer.body, world.sendAnswer.status)
  if (url === '/api/sessions/s-1/view') {
    const body = JSON.parse(String(init?.body)) as { to: ClaudeSession['view']; force?: boolean }
    const answer = world.viewAnswer ? await world.viewAnswer(body) : undefined
    if (answer) return json(answer.body, answer.status)
    world.session = { ...world.session!, view: body.to, rev: world.session!.rev + 1 }
    return json({ view: body.to, session: world.session })
  }
  if (url === '/api/sessions/s-1/models') return json({ models: world.models })
  if (url === '/api/sessions/s-1' && method === 'PATCH') return world.patchAnswer ? json(world.patchAnswer.body, world.patchAnswer.status) : json({ session: world.session })
  if (url === '/api/sessions/s-1' && method === 'DELETE') return world.deleteAnswer ? json(world.deleteAnswer.body, world.deleteAnswer.status) : json({ rev: 9, changed: [], projects: [], sessions: [], fields: {}, pendingDeleteId: 'pd-1' })
  if (url === '/api/commands') return json({ rev: 10, changed: [], projects: [], sessions: [], fields: {} })
  return json({ ok: true })
})

/** The server tells the page the session changed (a `changes` event at the next rev), the way a rename or a state change arrives. */
const serverChanges = (session: ClaudeSession) => {
  world.session = session
  return act(() => FakeEventSource.last.emit('changes', { rev: ++world.rev, tasks: [], projects: [], sessions: [session], deleted: { projects: [], tasks: [], sessions: [] }, fields: {} }))
}
const serverDeletes = (id: string) => act(() => FakeEventSource.last.emit('changes', { rev: ++world.rev, tasks: [], projects: [], sessions: [], deleted: { projects: [], tasks: [], sessions: [id] }, fields: {} }))

const hello = () => act(async () => FakeEventSource.last.emit('hello', { connId: 'c', rev: 1 }))
const chat = (data: object) => act(() => FakeEventSource.last.emit('chat', { sessionId: 's-1', ...data }))

async function open(path = '/sessions/s-1', state?: object) {
  const view = render(
    <MemoryRouter initialEntries={[{ pathname: path, state }]}>
      <Routes>
        <Route path="/sessions/:id" element={<SessionRoute />} />
        <Route path="/projects/:id/sessions" element={<p>Sessions list</p>} />
        <Route path="/conversations" element={<p>Conversations list</p>} />
        <Route path="*" element={<p>elsewhere</p>} />
      </Routes>
    </MemoryRouter>,
  )
  await hello()
  return view
}
const box = () => screen.getByRole('textbox', { name: 'Message to Claude' })
const log = () => screen.getByRole('log', { name: 'Session messages' })
const sends = () => calls.filter((c) => c.url === '/api/sessions/s-1/send')

beforeEach(() => {
  reset()
  resetDrafts()
  vi.stubGlobal('EventSource', FakeEventSource)
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockClear()
  cache.connect()
})
afterEach(() => {
  // A test may leave a dialog it added by hand in the body.
  document.querySelectorAll('[role="alertdialog"]').forEach((dialog) => dialog.remove())
  cache.stop()
  delete (window as { cc?: unknown }).cc
  vi.unstubAllGlobals()
})

/** The log's scroller with a height of its own (jsdom has no layout). */
function scroller(height = 1000, client = 300) {
  const el = log()
  Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => height })
  Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => client })
  return el
}

describe('T16.02 the page', () => {
  test('history newest last; loads older on scroll', async () => {
    world.pages = [
      { items: [you('h:5', 'Fifth'), claude('h:6', 'Sixth')], earlier: 4 },
      { items: [you('h:3', 'Third'), claude('h:4', 'Fourth')] },
    ]
    await open()
    expect(await screen.findByText('Sixth')).toBeInTheDocument()
    expect(screen.getByText('Earlier in this conversation')).toBeInTheDocument()
    expect(screen.queryByText('Third')).toBeNull()
    const el = scroller()
    el.scrollTop = 20
    fireEvent.scroll(el)
    expect(await screen.findByText('Third')).toBeInTheDocument()
    const order = screen.getAllByText(/^(Third|Fourth|Fifth|Sixth)$/).map((n) => n.textContent)
    expect(order).toEqual(['Third', 'Fourth', 'Fifth', 'Sixth'])
    expect(calls.some((c) => c.url === '/api/sessions/s-1/history?before=4')).toBe(true)
  })

  test('focus is on the h1 when an existing session opens, in the box for one just started', async () => {
    await open()
    await screen.findByRole('heading', { level: 1, name: 'Explore the calendar' })
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
  })

  test('a session just started lands in the box', async () => {
    await open('/sessions/s-1', { focus: 'composer' })
    await waitFor(() => expect(box()).toHaveFocus())
  })

  test('the header names its owner: the project, its task, and the folder', async () => {
    world.session = record({ owner: { kind: 'task', taskId: 't-1' } })
    await open()
    expect(await screen.findByRole('link', { name: 'Playground' })).toHaveAttribute('href', '/projects/p-play')
    expect(screen.getByRole('link', { name: 'Fix the login copy' })).toHaveAttribute('href', '/projects/p-play?task=t-1')
    expect(screen.getByText('play')).toBeInTheDocument()
  })

  test('a general task conversation names General tasks and the task, which link back to its drawer, and has no project or folder check (T18.02)', async () => {
    world.session = record({ owner: { kind: 'task', taskId: 't-gen' }, readOnly: true, cwd: 'C:/data/conversations' })
    await open()
    expect(await screen.findByRole('link', { name: 'General tasks' })).toHaveAttribute('href', '/general')
    expect(screen.getByRole('link', { name: 'Help Steven' })).toHaveAttribute('href', '/general?task=t-gen')
    expect(screen.getByText('Read-only')).toBeInTheDocument()
    expect(calls.filter((c) => c.url === '/api/folders/check')).toEqual([])
  })

  test('title follows a server change without a record fetch (T16.18 AC 5, negative: no GET /api/sessions/:id)', async () => {
    await open()
    await screen.findByText('Hi there')
    expect(screen.getByRole('heading', { name: 'Explore the calendar' })).toBeInTheDocument()
    await serverChanges(record({ title: 'Renamed from curl', rev: 2 }))
    expect(screen.getByRole('heading', { name: 'Renamed from curl' })).toBeInTheDocument()
    expect(calls.filter((c) => c.method === 'GET' && c.url === '/api/sessions/s-1')).toEqual([])
  })

  test('a session deleted on the server shows the not-found state (T16.18 AC 3)', async () => {
    await open()
    await screen.findByText('Hi there')
    await serverDeletes('s-1')
    expect(await screen.findByRole('heading', { name: "That session isn't here any more" })).toBeInTheDocument()
  })

  test('an unknown session shows the not-found state, not an empty log (negative)', async () => {
    world.session = undefined
    await open()
    expect(await screen.findByRole('heading', { name: "That session isn't here any more" })).toBeInTheDocument()
    expect(screen.queryByRole('log')).toBeNull()
  })

  test("header uses the record's state when there is no live process, and the live state wins over it (T16.27 AC 4, AC 5)", async () => {
    const header = () => document.querySelector<HTMLElement>('.cc-shead')!
    world.session = record({ state: 'waiting' })
    await open()
    await screen.findByText('Hi there')
    expect(within(header()).getByText('Waiting for you')).toBeInTheDocument()
    expect(document.querySelector('.cc-prompt--docked')).toBeNull()
    await chat({ live: { state: 'finished', startedAt: at, lastActivityAt: at } })
    expect(within(header()).getByText('Idle')).toBeInTheDocument()
    expect(within(header()).queryByText('Waiting for you')).toBeNull()
    await chat({ live: { state: 'working', startedAt: at, lastActivityAt: at } })
    expect(within(header()).getByText('Working')).toBeInTheDocument()
  })

  test('the View switch is a radio group named View with Chat checked and both choices open (T17.04 AC 10)', async () => {
    await open()
    const group = await screen.findByRole('radiogroup', { name: 'View' })
    expect(within(group).getByRole('radio', { name: 'Chat' })).toBeChecked()
    expect(within(group).getByRole('radio', { name: 'Terminal' })).toBeEnabled()
  })
})

describe('T16.02 sending, the queue and Stop', () => {
  test('Enter sends the text, clears the box and keeps focus in it', async () => {
    const user = userEvent.setup()
    await open()
    await screen.findByText('Hi there')
    await user.type(box(), 'Fix it{Enter}')
    await waitFor(() => expect(sends()).toHaveLength(1))
    expect(sends()[0]!.body).toEqual({ text: 'Fix it' })
    expect(box()).toHaveValue('')
    expect(box()).toHaveFocus()
  })

  test('Juan\'s message and Claude\'s reply from the stream show in order', async () => {
    await open()
    await screen.findByText('Hi there')
    await chat({ items: [you('s:1', 'Fix it'), { kind: 'activity', id: 'a1', at, tool: 'Bash', text: 'Running npm test' }, claude('s:2', 'Done **now**')], live: { state: 'working', startedAt: at, lastActivityAt: at, activity: 'Running npm test' } })
    expect(screen.getByText('Fix it')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Steps:\s*Running npm test/ })).toBeInTheDocument()
    expect(screen.getByText('now').tagName).toBe('STRONG')
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Queue message' })).toBeInTheDocument()
  })

  test('queued row and Remove: the DELETE route is called, the row goes on the removed item and the message is never sent (negative)', async () => {
    const user = userEvent.setup()
    world.live = { state: 'working', startedAt: at, lastActivityAt: at }
    world.held = [you('s:7', 'Then update the changelog', { queued: true })]
    await open()
    const queue = await screen.findByRole('list', { name: 'Queued messages' })
    expect(within(queue).getByText('Then update the changelog')).toBeInTheDocument()
    await user.click(within(within(queue).getByRole('group', { name: 'Queued: Then update the changelog' })).getByRole('button', { name: 'Remove' }))
    expect(calls).toContainEqual({ method: 'DELETE', url: '/api/sessions/s-1/messages/s%3A7', body: undefined })
    await chat({ items: [{ kind: 'removed', id: 's:7', at }] })
    expect(screen.queryByRole('list', { name: 'Queued messages' })).toBeNull()
    expect(sends()).toHaveLength(0)
    expect(screen.queryByText('Then update the changelog')).toBeNull()
  })

  test('a queued message that Claude takes joins the conversation after the reply, and leaves the queue', async () => {
    world.live = { state: 'working', startedAt: at, lastActivityAt: at }
    world.held = [you('s:7', 'Next please', { queued: true })]
    await open()
    await screen.findByRole('list', { name: 'Queued messages' })
    await chat({ items: [claude('s:8', 'First reply'), you('s:7', 'Next please')], live: { state: 'working', startedAt: at, lastActivityAt: at } })
    expect(screen.queryByRole('list', { name: 'Queued messages' })).toBeNull()
    const texts = screen.getAllByText(/^(First reply|Next please)$/).map((n) => n.textContent)
    expect(texts).toEqual(['First reply', 'Next please'])
  })

  test('Stop calls /interrupt', async () => {
    const user = userEvent.setup()
    world.live = { state: 'working', startedAt: at, lastActivityAt: at }
    await open()
    await user.click(await screen.findByRole('button', { name: 'Stop' }))
    expect(calls.filter((c) => c.url === '/api/sessions/s-1/interrupt')).toHaveLength(1)
  })

  test('a paused item leaves the queue and never shows in the conversation, also after reload (T16.16: it waits above the box, tagged Paused)', async () => {
    world.live = { state: 'working', startedAt: at, lastActivityAt: at }
    world.held = [you('s:7', 'Do the other thing', { queued: true })]
    await open()
    await screen.findByRole('list', { name: 'Queued messages' })
    // Stop: the turn ends, the queued message turns Paused.
    await chat({ items: [{ kind: 'result', id: 's:8', at, durationMs: 1000, costUsd: 0, isError: false, interrupted: true }, you('s:7', 'Do the other thing', { paused: true })], live: { state: 'none' } })
    expect(screen.queryByRole('list', { name: 'Queued messages' })).toBeNull()
    expect(within(log()).queryByText('Do the other thing')).toBeNull()
    expect(screen.getByRole('group', { name: 'Paused: Do the other thing' })).toBeInTheDocument()
    expect(within(log()).getByText('Stopped by you. Send a message to continue.')).toBeInTheDocument()
    expect(sends()).toHaveLength(0)
    // A reload reads the held list again: the message is still paused, so still in neither place.
    world.held = [you('s:7', 'Do the other thing', { paused: true })]
    document.body.replaceChildren()
    cache.stop()
    cache.connect()
    await open()
    await screen.findByText('Hi there')
    expect(within(log()).queryByText('Do the other thing')).toBeNull()
    expect(screen.getByRole('group', { name: 'Paused: Do the other thing' })).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Queued messages' })).toBeNull()
  })

  test('a failed send shows the error row with Try again, which sends the same text (negative: the text is not lost)', async () => {
    const user = userEvent.setup()
    world.sendAnswer = { status: 500, body: { error: 'The server answered 500.' } }
    await open()
    await screen.findByText('Hi there')
    await user.type(box(), 'Please retry{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't send: The server answered 500.")
    world.sendAnswer = { status: 200, body: { ok: true } }
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(sends()).toHaveLength(2))
    expect(sends()[1]!.body).toEqual({ text: 'Please retry' })
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })

  test('a refused send keeps the words in the box and its reason disables it, over the check made on open (AC 8b)', async () => {
    const user = userEvent.setup()
    world.sendAnswer = { status: 422, body: { error: "Couldn't start Claude: Playground's folder isn't on this machine any more", reason: "Playground's folder isn't on this machine any more" } }
    await open()
    await screen.findByText('Hi there')
    await user.type(box(), 'hello{Enter}')
    expect(await screen.findByText("Can't send: Playground's folder isn't on this machine any more.")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Change folder' })).toBeInTheDocument()
    expect(sends()).toHaveLength(1)
    expect(box()).toBeDisabled()
    expect(box()).toHaveValue('hello')
  })
})

describe('T16.02 what blocks the box', () => {
  test('CLI missing disables Send with the reason and a link to Settings → Machine; nothing is sent (negative)', async () => {
    world.cliFound = false
    await open()
    const reason = await screen.findByText(/Claude Code wasn't found/)
    expect(within(reason.parentElement!).getByRole('link', { name: 'Settings → Machine' })).toHaveAttribute('href', '/settings#machine')
    expect(box()).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    expect(sends()).toHaveLength(0)
  })

  test('a folder that is missing disables the box with C-CHAT-16 and Change folder, which opens the project context', async () => {
    const user = userEvent.setup()
    world.folderOk = false
    await open()
    expect(await screen.findByText("Can't send: Playground's folder isn't on this machine any more.")).toBeInTheDocument()
    expect(box()).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Change folder' }))
    expect(await screen.findByText('elsewhere')).toBeInTheDocument()
    expect(sends()).toHaveLength(0)
  })

  test('an archived project: the box says so, there is no View switch, and no Stop (negative)', async () => {
    world.closedProject = true
    world.live = { state: 'working', startedAt: at, lastActivityAt: at }
    await open()
    expect(await screen.findByText('This project is archived. Unarchive it to continue.')).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: 'View' })).toBeNull()
    expect(box()).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Edit title' })).toBeNull()
  })

  test('a helper that is unreachable disables Send with C-CHAT-15', async () => {
    await open()
    await screen.findByText('Hi there')
    await act(async () => void FakeEventSource.last.emit('error', {}))
    expect(await screen.findByText("Can't send right now: Command Center is reconnecting to its background helper.")).toBeInTheDocument()
    expect(box()).toBeDisabled()
    expect(sends()).toHaveLength(0)
  })

  test('the transcript being gone says so (C-CHAT-18)', async () => {
    world.pages = [{ items: [], gone: true }]
    await open()
    expect(await screen.findByText(/Can't show earlier messages: this conversation's transcript is gone/)).toBeInTheDocument()
  })
})

describe('T16.02 scrolling', () => {
  test('when scrolled up, new items do not move the view and "New messages" appears; pressing it goes to the end', async () => {
    const user = userEvent.setup()
    await open()
    await screen.findByText('Hi there')
    const el = scroller(1000, 300)
    el.scrollTop = 200
    fireEvent.scroll(el)
    await chat({ items: [claude('s:1', 'A new line')] })
    expect(screen.getByRole('button', { name: 'New messages' })).toBeInTheDocument()
    expect(el.scrollTop).toBe(200)
    await user.click(screen.getByRole('button', { name: 'New messages' }))
    expect(el.scrollTop).toBe(1000)
    expect(screen.queryByRole('button', { name: 'New messages' })).toBeNull()
  })

  test('at the end, new items keep the view at the end and no control shows (negative)', async () => {
    await open()
    await screen.findByText('Hi there')
    const el = scroller(1000, 300)
    el.scrollTop = 700
    fireEvent.scroll(el)
    await chat({ items: [claude('s:1', 'A new line')] })
    expect(screen.queryByRole('button', { name: 'New messages' })).toBeNull()
    expect(el.scrollTop).toBe(1000)
  })
})

describe('T16.02 the header menu and Close', () => {
  test('Close from the menu while working calls neither /interrupt nor /close, and leaves the page', async () => {
    const user = userEvent.setup()
    world.live = { state: 'working', startedAt: at, lastActivityAt: at }
    await open()
    await screen.findByText('Hi there')
    await user.click(screen.getByRole('button', { name: 'Session options' }))
    expect(screen.getByRole('menuitem', { name: /Stop/ })).toBeInTheDocument()
    await user.click(screen.getByRole('menuitem', { name: /Close/ }))
    expect(await screen.findByText('elsewhere')).toBeInTheDocument()
    expect(calls.filter((c) => /\/(interrupt|close)$/.test(c.url))).toEqual([])
  })

  test('idle: the menu has no Stop (negative)', async () => {
    const user = userEvent.setup()
    await open()
    await screen.findByText('Hi there')
    await user.click(screen.getByRole('button', { name: 'Session options' }))
    expect(screen.queryByRole('menuitem', { name: /Stop/ })).toBeNull()
    expect(screen.getByRole('menuitem', { name: /Open folder/ })).toBeInTheDocument()
  })
})

describe('T16.02 the draft', () => {
  test('draft survives remount', async () => {
    const user = userEvent.setup()
    await open()
    await screen.findByText('Hi there')
    await user.type(box(), 'half a thought')
    document.body.replaceChildren()
    cache.stop()
    cache.connect()
    await open()
    await screen.findByText('Hi there')
    expect(box()).toHaveValue('half a thought')
  })
})

describe('T16.02 area keys on the page', () => {
  const press = (init: KeyboardEventInit) => act(() => void fireEvent.keyDown(document.activeElement ?? document.body, { bubbles: true, ...init }))

  test('Ctrl+] / Ctrl+[ cycle Header, Messages, Message box and insert no character; Cmd on darwin, Ctrl ignored there', async () => {
    await open()
    await screen.findByText('Hi there')
    box().focus()
    press({ code: 'BracketRight', ctrlKey: true })
    expect(screen.getByRole('radio', { name: 'Chat' })).toHaveFocus()
    press({ code: 'BracketRight', ctrlKey: true })
    expect(log()).toHaveFocus()
    press({ code: 'BracketRight', ctrlKey: true })
    expect(box()).toHaveFocus()
    expect(box()).toHaveValue('')
    press({ code: 'BracketLeft', ctrlKey: true })
    expect(log()).toHaveFocus()
    press({ code: 'BracketLeft', ctrlKey: true })
    expect(screen.getByRole('radio', { name: 'Chat' })).toHaveFocus()
    press({ code: 'BracketLeft', ctrlKey: true })
    expect(box()).toHaveFocus()
  })

  test('on macOS the Cmd keys cycle and Ctrl does nothing (negative)', async () => {
    ;(window as { cc?: unknown }).cc = { platform: 'darwin' }
    await open()
    await screen.findByText('Hi there')
    box().focus()
    press({ code: 'BracketRight', ctrlKey: true })
    expect(box()).toHaveFocus()
    press({ code: 'BracketRight', metaKey: true })
    expect(screen.getByRole('radio', { name: 'Chat' })).toHaveFocus()
  })

  test('archived: the Header stop lands on the header\'s first link and the Message box is skipped', async () => {
    world.closedProject = true
    await open()
    await screen.findByText('This project is archived. Unarchive it to continue.')
    log().focus()
    press({ code: 'BracketRight', ctrlKey: true })
    expect(screen.getByRole('link', { name: 'Playground' })).toHaveFocus()
    press({ code: 'BracketRight', ctrlKey: true })
    expect(log()).toHaveFocus()
    press({ code: 'BracketRight', ctrlKey: true })
    expect(screen.getByRole('link', { name: 'Playground' })).toHaveFocus()
    expect(box()).not.toHaveFocus()
  })

  test('no-op while a dialog is open and during composition; Shift and Alt variants ignored (negative)', async () => {
    await open()
    await screen.findByText('Hi there')
    box().focus()
    press({ code: 'BracketRight', ctrlKey: true, shiftKey: true })
    press({ code: 'BracketRight', ctrlKey: true, altKey: true })
    expect(box()).toHaveFocus()
    press({ code: 'BracketRight', ctrlKey: true, isComposing: true })
    expect(box()).toHaveFocus()
    document.body.insertAdjacentHTML('beforeend', '<div role="alertdialog" aria-modal="true"><button id="ok">ok</button></div>')
    document.getElementById('ok')!.focus()
    press({ code: 'BracketRight', ctrlKey: true })
    expect(document.getElementById('ok')).toHaveFocus()
  })
})

function Opener() {
  const navigate = useNavigate()
  return (
    <button id="opener" onClick={() => navigate('/sessions/s-1')}>
      Open the session
    </button>
  )
}

describe('T16.02 Close and the stale refusal (round 2)', () => {
  test('Close goes back to the previous page and focus returns to the element that opened the session (AC 6, CR16.02-01)', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<Opener />} />
          <Route path="/sessions/:id" element={<SessionRoute />} />
        </Routes>
      </MemoryRouter>,
    )
    await hello()
    await user.click(screen.getByRole('button', { name: 'Open the session' }))
    await screen.findByText('Hi there')
    await user.click(screen.getByRole('button', { name: 'Session options' }))
    await user.click(screen.getByRole('menuitem', { name: /Close/ }))
    expect(await screen.findByRole('button', { name: 'Open the session' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Open the session' })).toHaveFocus())
    expect(calls.filter((c) => /\/(interrupt|close)$/.test(c.url))).toEqual([])
  })

  test('a refusal stops blocking the box once the folder changes (negative: never blocked by a stale refusal; CR16.02-05)', async () => {
    const user = userEvent.setup()
    world.sendAnswer = { status: 422, body: { error: "Couldn't start Claude: Playground's folder isn't on this machine any more", reason: "Playground's folder isn't on this machine any more" } }
    await open()
    await screen.findByText('Hi there')
    await user.type(box(), 'hello{Enter}')
    await screen.findByText("Can't send: Playground's folder isn't on this machine any more.")
    expect(box()).toBeDisabled()
    // The folder is restored elsewhere: the record now names a folder that exists, and the server says so.
    await serverChanges(record({ cwd: 'C:/fixtures/play-restored', rev: 2 }))
    await waitFor(() => expect(box()).toBeEnabled())
    expect(screen.queryByText(/Can't send: Playground's folder/)).toBeNull()
  })
})

const stopped = { kind: 'result', id: 's:90', at, durationMs: 1000, costUsd: 0, isError: false, interrupted: true } as const

describe('T16.02 where focus goes when what had it goes away (round 3)', () => {
  test('Stop from the composer: once the turn has ended, focus is in the message box, never on the body (QA16.02-01)', async () => {
    const user = userEvent.setup()
    world.live = { state: 'working', startedAt: at, lastActivityAt: at }
    await open()
    await user.click(await screen.findByRole('button', { name: 'Stop' }))
    expect(calls.filter((c) => c.url === '/api/sessions/s-1/interrupt')).toHaveLength(1)
    await chat({ items: [stopped], live: { state: 'none' } })
    await waitFor(() => expect(box()).toHaveFocus())
  })

  test('Stop from the header menu: focus is back on "Session options" (negative: not moved to the box)', async () => {
    const user = userEvent.setup()
    world.live = { state: 'working', startedAt: at, lastActivityAt: at }
    await open()
    await screen.findByText('Hi there')
    await user.click(screen.getByRole('button', { name: 'Session options' }))
    await user.click(screen.getByRole('menuitem', { name: /Stop/ }))
    await chat({ items: [stopped], live: { state: 'none' } })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Session options' })).toHaveFocus())
    expect(box()).not.toHaveFocus()
  })

  test('Remove on a queued row: the next row\'s Remove, then the previous one\'s, then the box (QA16.02-02)', async () => {
    const user = userEvent.setup()
    world.live = { state: 'working', startedAt: at, lastActivityAt: at }
    world.held = [you('s:1', 'one', { queued: true }), you('s:2', 'two', { queued: true }), you('s:3', 'three', { queued: true })]
    await open()
    const group = (name: string) => within(screen.getByRole('group', { name: `Queued: ${name}` }))
    const remove = (name: string) => group(name).getByRole('button', { name: 'Remove' })
    const edit = (name: string) => group(name).getByRole('button', { name: 'Edit' })
    await screen.findByRole('list', { name: 'Queued messages' })
    remove('one').focus()
    await user.keyboard('{Enter}')
    await chat({ items: [{ kind: 'removed', id: 's:1', at }] })
    await waitFor(() => expect(edit('two')).toHaveFocus())
    // The last row goes: the one before it takes the focus.
    remove('three').focus()
    await user.keyboard('{Enter}')
    await chat({ items: [{ kind: 'removed', id: 's:3', at }] })
    await waitFor(() => expect(edit('two')).toHaveFocus())
    remove('two').focus()
    await user.keyboard('{Enter}')
    await chat({ items: [{ kind: 'removed', id: 's:2', at }] })
    await waitFor(() => expect(box()).toHaveFocus())
  })

  test('"New messages" goes to the end and the log keeps the focus (QA16.02-03)', async () => {
    const user = userEvent.setup()
    await open()
    await screen.findByText('Hi there')
    const el = scroller(1000, 300)
    el.scrollTop = 200
    fireEvent.scroll(el)
    await chat({ items: [claude('s:1', 'A new line')] })
    await user.click(screen.getByRole('button', { name: 'New messages' }))
    expect(screen.queryByRole('button', { name: 'New messages' })).toBeNull()
    expect(log()).toHaveFocus()
  })

  test('a mouse click on the log shows no area-key ring (negative; QA16.02-04)', async () => {
    const user = userEvent.setup()
    await open()
    await screen.findByText('Hi there')
    await user.click(log())
    expect(log()).not.toHaveAttribute('data-area-focus')
    box().focus()
    fireEvent.keyDown(box(), { code: 'BracketRight', ctrlKey: true })
    fireEvent.keyDown(document.activeElement!, { code: 'BracketRight', ctrlKey: true })
    expect(log()).toHaveFocus()
    expect(log()).toHaveAttribute('data-area-focus')
  })
})

describe('T16.02 more of what the page shows and drops (round 3)', () => {
  test('a refusal stops blocking the box once the project is unarchived (CR16.02-05)', async () => {
    const user = userEvent.setup()
    world.closedProject = false
    world.sendAnswer = { status: 409, body: { error: 'This project is archived. Unarchive it to continue.' } }
    await open()
    await screen.findByText('Hi there')
    await user.type(box(), 'hello{Enter}')
    await screen.findByText('This project is archived. Unarchive it to continue.')
    expect(box()).toBeDisabled()
    // The project is archived and then unarchived in another window: the refusal made before is stale either way.
    const changed = (rev: number, projectRev: number, closedAt?: number) =>
      act(() => FakeEventSource.last.emit('changes', { rev, tasks: [], projects: [project('p-play', { name: 'Playground', color: 'teal', rev: projectRev, ...(closedAt && { closedAt }) })], deleted: { tasks: [], projects: [] }, fields: {} }))
    changed(2, 2, at)
    await screen.findByText('This project is archived. Unarchive it to continue.')
    changed(3, 3)
    await waitFor(() => expect(box()).toBeEnabled())
  })

  test('a refusal stops blocking the box once the folder check says the folder is there (CR16.02-05)', async () => {
    const user = userEvent.setup()
    world.folderOk = false
    world.sendAnswer = { status: 422, body: { error: "Couldn't start Claude: Playground's folder isn't on this machine any more", reason: "Playground's folder isn't on this machine any more" } }
    await open()
    await screen.findByText("Can't send: Playground's folder isn't on this machine any more.")
    // The check made on open already blocks; a refused send is stored too, then the folder comes back and the record's folder changes.
    world.folderOk = true
    await serverChanges(record({ cwd: 'C:/fixtures/play-back', rev: 2 }))
    await waitFor(() => expect(box()).toBeEnabled())
    expect(sends()).toHaveLength(0)
    await user.type(box(), 'back again{Enter}')
    await waitFor(() => expect(sends()).toHaveLength(1))
  })
})

describe('T20.02 why Command Center stopped the session (AC 2b, AC 2d)', () => {
  const C_CHAT_10 = 'Stopped because the background helper restarted. Send a message to continue.'
  const C_CHAT_11 = 'Stopped when the project was archived. Send a message to continue.'

  test('a session the helper restart stopped ends its log with C-CHAT-10, after the messages', async () => {
    world.session = record({ state: 'stopped', stopped: { by: 'helper-restart', at } })
    await open()
    const row = await within(log()).findByText(C_CHAT_10)
    const last = within(log()).getByText('Hi there')
    expect(last.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  test('T20.03 a session the helper stop stopped ends its log with C-CHAT-9, after the messages (AC 1a)', async () => {
    world.session = record({ state: 'stopped', stopped: { by: 'helper-stop', at, request: 'Run `npm test`?' } })
    await open()
    const row = await within(log()).findByText('Stopped when the background helper was stopped. Send a message to continue.')
    const last = within(log()).getByText('Hi there')
    expect(last.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  test('archive says C-CHAT-11; a session stopped by a delete that Undo took back says C-CHAT-8 (T16.13 AC 5)', async () => {
    world.session = record({ state: 'stopped', stopped: { by: 'archive', at } })
    await open()
    expect(await within(log()).findByText(C_CHAT_11)).toBeInTheDocument()
    await serverChanges(record({ state: 'stopped', stopped: { by: 'delete', at }, rev: 2 }))
    expect(within(log()).queryByText(C_CHAT_11)).toBeNull()
    expect(within(log()).getByText('Stopped by you. Send a message to continue.')).toBeInTheDocument()
  })

  test('the row never shows on a session that is not stopped, and goes when the next turn removes `stopped` (negative)', async () => {
    world.session = record({ state: 'idle', stopped: { by: 'helper-restart', at } })
    await open()
    await screen.findByText('Hi there')
    expect(within(log()).queryByText(C_CHAT_10)).toBeNull()
    await serverChanges(record({ state: 'stopped', stopped: { by: 'helper-restart', at }, rev: 2 }))
    expect(await within(log()).findByText(C_CHAT_10)).toBeInTheDocument()
    await serverChanges(record({ state: 'working', rev: 3 }))
    expect(within(log()).queryByText(C_CHAT_10)).toBeNull()
  })

  test('the status line says the same when a working session is stopped under the open page', async () => {
    world.session = record({ state: 'working' })
    world.live = { state: 'working', startedAt: at, lastActivityAt: at }
    await open()
    await screen.findByText('Hi there')
    await serverChanges(record({ state: 'stopped', stopped: { by: 'helper-restart', at }, rev: 2 }))
    await chat({ live: { state: 'none' } })
    expect(screen.getAllByRole('status').some((el) => el.textContent === C_CHAT_10)).toBe(true)
  })
})

describe('T16.06 the mode and model pills', () => {
  const modePill = (name = 'Ask') => screen.getByRole('button', { name: `${name}, permission mode` })
  const modelPill = (name = "Claude Code's default") => screen.getByRole('button', { name: `${name}, model` })
  const names = () => screen.getAllByRole('menuitemradio').map((i) => i.querySelector('.cc-menu__label')?.textContent)
  const patches = () => calls.filter((c) => c.method === 'PATCH' && c.url === '/api/sessions/s-1')

  test('exactly four modes, none that skips permissions (AC 3)', async () => {
    const user = userEvent.setup()
    await open()
    await screen.findByText('Hi there')
    await user.click(modePill())
    expect(names()).toEqual(['Ask', 'Accept edits', 'Auto', 'Plan'])
    expect(screen.queryByText(/bypass|skip|dangerous/i)).toBeNull()
  })

  test('picking Plan shows it at once, sends the change, and keeps it once the record catches up (AC 1)', async () => {
    const user = userEvent.setup()
    world.session = record({ permissionMode: 'acceptEdits' })
    await open()
    await screen.findByText('Hi there')
    await user.click(modePill('Accept edits'))
    await user.click(screen.getByRole('menuitemradio', { name: /^Plan/ }))
    expect(modePill('Plan')).toBeInTheDocument()
    await waitFor(() => expect(patches().map((c) => c.body)).toEqual([{ permissionMode: 'plan' }]))
    await serverChanges(record({ permissionMode: 'plan', rev: 2 }))
    expect(modePill('Plan')).toBeInTheDocument()
    await serverChanges(record({ permissionMode: 'auto', rev: 3 }))
    expect(modePill('Auto')).toBeInTheDocument()
  })

  test('a change during a turn is sent and leaves the turn running (AC 4)', async () => {
    const user = userEvent.setup()
    world.live = { state: 'working', startedAt: at, activity: 'Running a command' }
    await open()
    await chat({ live: { state: 'working', startedAt: at, activity: 'Running a command' } })
    await user.click(modelPill())
    await user.click(screen.getByRole('menuitemradio', { name: /^Opus/ }))
    await waitFor(() => expect(patches()).toHaveLength(1))
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument()
    expect(calls.some((c) => c.url.endsWith('/interrupt'))).toBe(false)
  })

  test("the models: Claude Code's default first, then the aliases while closed, and the default sends null (AC 2)", async () => {
    const user = userEvent.setup()
    world.session = record({ model: 'opus' })
    await open()
    await screen.findByText('Hi there')
    await user.click(modelPill('Opus'))
    expect(names()).toEqual(["Claude Code's default", 'Opus', 'Sonnet', 'Haiku'])
    expect(screen.getByRole('menuitemradio', { name: /^Opus/ })).toHaveAttribute('aria-checked', 'true')
    await user.click(screen.getByRole('menuitemradio', { name: /^Claude Code's default/ }))
    await waitFor(() => expect(patches().map((c) => c.body)).toEqual([{ model: null }]))
    expect(modelPill()).toBeInTheDocument()
  })

  test('an open session lists its own models, without the SDK default row, and an unlisted model of the record stays selectable', async () => {
    const user = userEvent.setup()
    world.session = record({ model: 'claude-x-1' })
    world.models = [
      { value: 'default', label: 'Default (recommended)', desc: 'Use the default model' },
      { value: 'sonnet', label: 'Sonnet 5', desc: 'Everyday tasks' },
    ]
    await open()
    await screen.findByText('Hi there')
    await user.click(modelPill('claude-x-1'))
    expect(names()).toEqual(["Claude Code's default", 'Sonnet 5', 'claude-x-1'])
    expect(screen.getByRole('menuitemradio', { name: /^claude-x-1/ })).toHaveAttribute('aria-checked', 'true')
  })

  test('the CLI refuses a model: the pill goes back and a toast gives the reason (AC 7, negative)', async () => {
    const user = userEvent.setup()
    world.session = record({ model: 'sonnet' })
    world.patchAnswer = { status: 422, body: { error: "Claude didn't take that change.", reason: "There's an issue with the selected model (opus)." } }
    await open()
    await screen.findByText('Hi there')
    await user.click(modelPill('Sonnet'))
    await user.click(screen.getByRole('menuitemradio', { name: /^Opus/ }))
    await waitFor(() => expect(toastStore.getState().current).toMatchObject({ tone: 'warning', text: "Couldn't change the model: There's an issue with the selected model (opus)." }))
    expect(modelPill('Sonnet')).toBeInTheDocument()
  })

  test('a refused mode goes back with the server words when it gave no reason', async () => {
    const user = userEvent.setup()
    world.patchAnswer = { status: 409, body: { error: 'The session changed in another window. Try again.' } }
    await open()
    await screen.findByText('Hi there')
    await user.click(modePill())
    await user.click(screen.getByRole('menuitemradio', { name: /^Auto/ }))
    await waitFor(() => expect(toastStore.getState().current?.text).toBe("Couldn't change the mode: The session changed in another window. Try again."))
    expect(modePill('Ask')).toBeInTheDocument()
  })

  test('a general conversation shows the Read-only tag and no mode pill (AC 6, negative)', async () => {
    world.session = record({ owner: { kind: 'general' }, readOnly: true, permissionMode: 'default' })
    await open()
    await screen.findByText('Hi there')
    expect(screen.getByText('Read-only').closest('.cc-tag')).toHaveAttribute('title', expect.stringContaining("can't change anything"))
    expect(screen.queryByRole('button', { name: /permission mode/ })).toBeNull()
  })

  test('both pills are disabled while the helper is unreachable (C-CHAT-15)', async () => {
    await open()
    await screen.findByText('Hi there')
    await act(async () => void FakeEventSource.last.emit('error', {}))
    await screen.findByText("Can't send right now: Command Center is reconnecting to its background helper.")
    expect(modePill()).toBeDisabled()
    expect(modelPill()).toBeDisabled()
  })
})

describe('T16.03 requests on the page', () => {
  const ask = (over: Partial<ChatPrompt> = {}): ChatPrompt => ({ promptId: 'p1', kind: 'permission', toolName: 'Bash', summary: 'npm test', input: { command: 'npm test' }, suggestions: [], allowAlways: false, line: 'Run `npm test`?', at, ...over })
  const waiting = () => {
    world.session = record({ state: 'waiting' })
    world.live = { state: 'waiting', startedAt: at, lastActivityAt: at }
  }
  const heading = (name = 'Claude wants to run a command') => screen.getAllByRole('heading', { name })[0]!

  test('Respond opens the page with focus on the oldest card heading, and Enter approves nothing (AC 8)', async () => {
    waiting()
    world.prompts = [ask(), ask({ promptId: 'p2', summary: 'ls', line: 'Run `ls`?' })]
    const user = userEvent.setup()
    await open('/sessions/s-1', { focus: 'card' })
    await waitFor(() => expect(document.querySelectorAll('.cc-session__dock .cc-prompt__title')[0]).toHaveFocus())
    await user.keyboard('{Enter}')
    expect(calls.filter((c) => c.url.includes('/prompts/'))).toEqual([])
  })

  test('Respond with no card waiting (a plain-text question, a stopped session) focuses the message box', async () => {
    world.session = record({ state: 'stopped', stopped: { by: 'archive', at } })
    await open('/sessions/s-1', { focus: 'card' })
    await waitFor(() => expect(box()).toHaveFocus())
  })

  test('without Respond the page opens on its title and no card takes focus (AC 13)', async () => {
    waiting()
    world.prompts = [ask()]
    await open()
    await screen.findByRole('heading', { name: 'Claude wants to run a command' })
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  })

  test('the log ends with Waiting for you and the box hint names the request; with two it is plural (C-CHAT-20, C-CHAT-21)', async () => {
    waiting()
    world.prompts = [ask()]
    await open()
    await screen.findByRole('heading', { name: 'Claude wants to run a command' })
    expect(within(log()).getByText('Waiting for you')).toBeInTheDocument()
    expect(screen.getByText('Answer the request above first, or your message waits in the queue.')).toBeInTheDocument()
    await chat({ prompts: [ask(), ask({ promptId: 'p2', line: 'Run `ls`?' })] })
    expect(screen.getByText('Answer the requests above first, or your message waits in the queue.')).toBeInTheDocument()
  })

  test('a card arriving announces its heading once, but not while the message box has focus (AC 13)', async () => {
    await open()
    await screen.findByText('Hi there')
    const status = () => within(screen.getByRole('status')).queryByText(/Claude wants to run a command|Claude has a plan/)
    await chat({ live: { state: 'waiting', startedAt: at, lastActivityAt: at }, prompts: [ask()] })
    await waitFor(() => expect(status()).toBeInTheDocument())

    await chat({ prompts: [] })
    expect(status()).toBeNull()
    box().focus()
    await chat({ prompts: [ask({ promptId: 'p3', kind: 'plan', toolName: 'ExitPlanMode', summary: '1. Go', input: { plan: '1. Go' }, line: "Approve Claude's plan?" })] })
    expect(status()).toBeNull()
    expect(box()).toHaveFocus()
  })

  test('answering a card moves focus to the next card, else the message box, never the page (AC 2)', async () => {
    waiting()
    world.prompts = [ask(), ask({ promptId: 'p2', summary: 'ls', line: 'Run `ls`?' })]
    const user = userEvent.setup()
    await open()
    await screen.findAllByRole('button', { name: 'Allow once' })
    await user.click(screen.getAllByRole('button', { name: 'Allow once' })[0]!)
    await chat({ prompts: [world.prompts[1]!] })
    await waitFor(() => expect(heading()).toHaveFocus())
    await user.click(screen.getByRole('button', { name: 'Allow once' }))
    await chat({ prompts: [] })
    await waitFor(() => expect(box()).toHaveFocus())
  })

  test('a card leaving while focus is elsewhere moves nothing (negative)', async () => {
    waiting()
    world.prompts = [ask()]
    await open()
    await screen.findByRole('heading', { name: 'Claude wants to run a command' })
    log().focus()
    await chat({ prompts: [] })
    expect(log()).toHaveFocus()
  })
})

describe('T16.03 the Requests area', () => {
  const ask = (id: string, line: string): ChatPrompt => ({ promptId: id, kind: 'permission', toolName: 'Bash', summary: line, input: {}, suggestions: [], allowAlways: false, line, at })
  const next = () => userEvent.keyboard('{Control>}[BracketRight]{/Control}')

  test('Ctrl+] cycles the View switch, the log, the oldest card heading, the message box; Enter on the heading approves nothing (AC 14)', async () => {
    world.session = record({ state: 'waiting' })
    world.live = { state: 'waiting', startedAt: at, lastActivityAt: at }
    world.prompts = [ask('p1', 'one'), ask('p2', 'two')]
    await open()
    await screen.findAllByRole('heading', { name: 'Claude wants to run a command' })
    box().focus()
    await next()
    expect(document.activeElement).toHaveAttribute('role', 'radio')
    await next()
    expect(log()).toHaveFocus()
    await next()
    expect(document.querySelectorAll('.cc-session__dock .cc-prompt__title')[0]).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(calls.filter((c) => c.url.includes('/prompts/'))).toEqual([])
    await next()
    expect(box()).toHaveFocus()
  })

  test('the stop is skipped when no card waits (negative)', async () => {
    await open()
    await screen.findByText('Hi there')
    box().focus()
    await next()
    await next()
    expect(log()).toHaveFocus()
    await next()
    expect(box()).toHaveFocus()
  })

  test('from a button inside the card, the next stop is the message box (the card is the area)', async () => {
    world.session = record({ state: 'waiting' })
    world.live = { state: 'waiting', startedAt: at, lastActivityAt: at }
    world.prompts = [ask('p1', 'one')]
    await open()
    await screen.findByRole('button', { name: 'Allow once' })
    screen.getByRole('button', { name: 'Allow once' }).focus()
    await next()
    expect(box()).toHaveFocus()
  })
})

describe('T16.03 receipts for a request the helper took with it', () => {
  const stopped = (over: Partial<NonNullable<ClaudeSession['stopped']>>, rev = 1) => record({ state: 'stopped', stopped: { by: 'helper-restart', at, request: 'Run `npm test`?', ...over }, rev })
  const receipt = (text: RegExp) => screen.queryByRole('group', { name: text })

  test('helper-restart draws C-PERM-13 with the request line, before the stopped row (AC 12a)', async () => {
    world.session = stopped({})
    await open()
    const shown = await screen.findByRole('group', { name: /Run `npm test`\? Cancelled because the background helper restarted\. Claude asks again when it continues\./ })
    const note = screen.getByText('Stopped because the background helper restarted. Send a message to continue.').closest('.cc-note')!
    expect(shown.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  test('helper-stop draws C-PERM-12', async () => {
    world.session = stopped({ by: 'helper-stop' })
    await open()
    expect(await screen.findByRole('group', { name: /Run `npm test`\? Cancelled when the background helper stopped\. Claude asks again when it continues\./ })).toBeInTheDocument()
  })

  test('no request on the record, or a stop by archive, draws no receipt; the next turn removes it (negative)', async () => {
    world.session = stopped({ request: undefined })
    await open()
    await screen.findByText('Hi there')
    expect(receipt(/Cancelled/)).toBeNull()
    await serverChanges(stopped({ by: 'archive' }, 2))
    expect(receipt(/Cancelled/)).toBeNull()
    await serverChanges(stopped({}, 3))
    expect(receipt(/Cancelled because the background helper restarted/)).toBeInTheDocument()
    await serverChanges(record({ state: 'working', rev: 4 }))
    expect(receipt(/Cancelled/)).toBeNull()
  })
})

describe('T17.02 the terminal view on the page', () => {
  const press = (init: KeyboardEventInit) => act(() => void fireEvent.keyDown(document.activeElement ?? document.body, { bubbles: true, cancelable: true, ...init }))
  const frame = () => screen.getByRole('region', { name: 'Claude terminal' })
  const textarea = () => frame().querySelector<HTMLTextAreaElement>('.xterm-helper-textarea')!

  beforeEach(() => {
    vi.stubGlobal('WebSocket', IdleSocket)
    Object.defineProperty(document, 'fonts', { configurable: true, value: { load: () => Promise.resolve([]) } })
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} })
    world.session = record({ view: 'terminal' })
    xterm.last = undefined
  })
  afterEach(() => void Reflect.deleteProperty(document, 'fonts'))

  test('a session saved in the terminal view shows the terminal in place of the log, the requests and the box, and the View switch says Terminal (AC 1)', async () => {
    await open()
    await waitFor(() => expect(textarea()).toBeInTheDocument())
    expect(screen.queryByRole('log')).toBeNull()
    expect(screen.queryByRole('textbox', { name: 'Message to Claude' })).toBeNull()
    expect(screen.getByRole('radio', { name: 'Terminal' })).toBeChecked()
  })

  test('Ctrl+] and Ctrl+[ toggle the View switch and the terminal, from either side, once per press (AC 5; negative: no Messages or Message box area)', async () => {
    await open()
    await waitFor(() => expect(textarea()).toBeInTheDocument())
    textarea().focus()
    fireEvent.keyDown(textarea(), { code: 'BracketRight', ctrlKey: true, cancelable: true })
    expect(screen.getByRole('radio', { name: 'Terminal' })).toHaveFocus()
    press({ code: 'BracketRight', ctrlKey: true })
    expect(textarea()).toHaveFocus()
    fireEvent.keyDown(textarea(), { code: 'BracketLeft', ctrlKey: true, cancelable: true })
    expect(screen.getByRole('radio', { name: 'Terminal' })).toHaveFocus()
    press({ code: 'BracketLeft', ctrlKey: true })
    expect(textarea()).toHaveFocus()
  })

  test('the keys do nothing while a dialog is open, and nothing moves from inside the terminal either (AC 11, negative)', async () => {
    await open()
    await waitFor(() => expect(textarea()).toBeInTheDocument())
    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'alertdialog')
    dialog.setAttribute('aria-modal', 'true')
    dialog.innerHTML = '<button>Cancel</button>'
    document.body.append(dialog)
    dialog.querySelector('button')!.focus()
    press({ code: 'BracketRight', ctrlKey: true })
    expect(dialog.querySelector('button')).toHaveFocus()
    textarea().focus()
    fireEvent.keyDown(textarea(), { code: 'BracketRight', ctrlKey: true, cancelable: true })
    expect(textarea()).toHaveFocus()
  })

  test('an archived project shows its history, not a terminal (negative)', async () => {
    world.closedProject = true
    await open()
    expect(await screen.findByText('Hi there')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Claude terminal' })).toBeNull()
  })

  test('a chat session never creates a terminal (negative)', async () => {
    world.session = record()
    await open()
    await screen.findByText('Hi there')
    expect(screen.queryByRole('region', { name: 'Claude terminal' })).toBeNull()
    expect(xterm.last).toBeUndefined()
  })
})

describe('T16.13 rename and delete', () => {
  beforeEach(() => toastStore.reset())
  const field = () => screen.getByRole('textbox', { name: 'Session title' })
  const patches = () => calls.filter((c) => c.method === 'PATCH' && c.url === '/api/sessions/s-1')
  const title = (name: string) => screen.getByRole('heading', { level: 1, name })
  const menu = async (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Session options' }))
  const pen = () => screen.getByRole('button', { name: 'Edit title' })

  test('the pen opens the field with the title; blur saves it with the title it started from (AC 1)', async () => {
    const user = userEvent.setup()
    await open()
    await screen.findByText('Hi there')
    await user.click(pen())
    expect(field()).toHaveValue('Explore the calendar')
    // The page keeps one h1 while the field stands in for it.
    expect(screen.getByRole('heading', { level: 1, name: 'Explore the calendar' })).toHaveClass('cc-sr')
    await user.clear(field())
    await user.type(field(), '  Explore auth ')
    await user.tab()
    await waitFor(() => expect(patches()).toEqual([{ method: 'PATCH', url: '/api/sessions/s-1', body: { title: 'Explore auth', expectTitle: 'Explore the calendar' } }]))
    await serverChanges(record({ title: 'Explore auth', rev: 2 }))
    expect(title('Explore auth')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Session title' })).toBeNull()
  })

  test('Enter saves and focus goes back to the pen (AC 8)', async () => {
    const user = userEvent.setup()
    await open()
    await screen.findByText('Hi there')
    await user.click(pen())
    await user.clear(field())
    await user.type(field(), 'Renamed{Enter}')
    await waitFor(() => expect(pen()).toHaveFocus())
    expect(patches()).toHaveLength(1)
  })

  test('Escape and an empty field put the old title back and call nothing (AC 8, negative)', async () => {
    const user = userEvent.setup()
    await open()
    await screen.findByText('Hi there')
    await user.click(pen())
    await user.type(field(), ' changed{Escape}')
    expect(title('Explore the calendar')).toBeInTheDocument()
    expect(pen()).toHaveFocus()
    await user.click(pen())
    await user.clear(field())
    await user.tab()
    expect(title('Explore the calendar')).toBeInTheDocument()
    expect(patches()).toEqual([])
  })

  test('a 409 keeps the typed title in the field with the message, and a second try goes against the title now stored (AC 3)', async () => {
    const user = userEvent.setup()
    world.patchAnswer = { status: 409, body: { error: 'The session changed in another window. Try again.' } }
    await open()
    await screen.findByText('Hi there')
    await user.click(pen())
    await user.clear(field())
    await user.type(field(), 'Mine')
    await user.tab()
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save: the title was changed in another window. Your change is still here; try again.")
    expect(field()).toHaveValue('Mine')

    await serverChanges(record({ title: 'Theirs', rev: 2 }))
    world.patchAnswer = undefined
    await user.click(field())
    await user.tab()
    await waitFor(() => expect(patches().at(-1)!.body).toEqual({ title: 'Mine', expectTitle: 'Theirs' }))
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Session title' })).toBeNull())
    expect(screen.queryByRole('alert')).toBeNull()
  })

  test('another refusal says its own words after "Couldn\'t save:" and keeps the field (AC 3)', async () => {
    const user = userEvent.setup()
    world.patchAnswer = { status: 400, body: { error: 'Give the session a title of up to 200 characters.' } }
    await open()
    await screen.findByText('Hi there')
    await user.click(pen())
    await user.type(field(), ' more')
    await user.tab()
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save: give the session a title of up to 200 characters. Your change is still here; try again.")
    expect(field()).toHaveValue('Explore the calendar more')
  })

  test('a task session has the pen and no Delete session (AC 6, negative)', async () => {
    const user = userEvent.setup()
    world.session = record({ owner: { kind: 'task', taskId: 't-1' } })
    await open()
    await screen.findByText('Hi there')
    expect(pen()).toBeInTheDocument()
    await menu(user)
    expect(screen.queryByRole('menuitem', { name: /Delete session/ })).toBeNull()
    expect(screen.getByRole('menuitem', { name: /Close/ })).toBeInTheDocument()
  })

  test('a project session lists Delete session after Close', async () => {
    const user = userEvent.setup()
    await open()
    await screen.findByText('Hi there')
    await menu(user)
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Open folder', 'Close', 'Delete session'])
  })

  test('an archived project offers no Delete session (negative)', async () => {
    const user = userEvent.setup()
    world.closedProject = true
    await open()
    await screen.findByText('Hi there')
    await menu(user)
    expect(screen.queryByRole('menuitem', { name: /Delete session/ })).toBeNull()
  })

  test('Delete session leaves for the sessions list with "Deleted <title>" and Undo, which restores through the command (AC 4)', async () => {
    const user = userEvent.setup()
    await open()
    await screen.findByText('Hi there')
    await menu(user)
    await user.click(screen.getByRole('menuitem', { name: /Delete session/ }))
    expect(await screen.findByText('Sessions list')).toBeInTheDocument()
    expect(calls).toContainEqual({ method: 'DELETE', url: '/api/sessions/s-1', body: undefined })
    const shown = toastStore.getState().current!
    expect(shown).toMatchObject({ tone: 'success', text: 'Deleted Explore the calendar', action: { label: 'Undo' } })

    await act(async () => void (await shown.action!.run()))
    expect(calls.filter((c) => c.url === '/api/commands').at(-1)!.body).toMatchObject({ type: 'session.undoDelete', payload: { id: 'pd-1' } })
    expect(calls.some((c) => c.url === '/api/commands' && (c.body as { type: string }).type === 'pendingDelete.finalize')).toBe(false)
  })

  test('closing the toast finalizes the delete; a general conversation goes back to Conversations', async () => {
    const user = userEvent.setup()
    world.session = record({ owner: { kind: 'general' } })
    await open()
    await screen.findByText('Hi there')
    await menu(user)
    await user.click(screen.getByRole('menuitem', { name: /Delete session/ }))
    expect(await screen.findByText('Conversations list')).toBeInTheDocument()
    expect(calls.filter((c) => c.url === '/api/commands')).toEqual([])
    act(() => closeToast())
    await waitFor(() => expect(calls.filter((c) => c.url === '/api/commands').at(-1)?.body).toEqual({ type: 'pendingDelete.finalize', payload: { id: 'pd-1' } }))
  })

  test('a delete the server refuses keeps the page and says why (negative)', async () => {
    const user = userEvent.setup()
    world.deleteAnswer = { status: 500, body: { error: "Couldn't stop Claude: busy" } }
    await open()
    await screen.findByText('Hi there')
    await menu(user)
    await user.click(screen.getByRole('menuitem', { name: /Delete session/ }))
    await waitFor(() => expect(toastStore.getState().current).toMatchObject({ tone: 'warning', text: "Couldn't delete Explore the calendar: Couldn't stop Claude: busy" }))
    expect(title('Explore the calendar')).toBeInTheDocument()
    expect(screen.queryByText('Sessions list')).toBeNull()
  })
})

describe('T17.04 switching between the chat and the terminal', () => {
  beforeEach(() => {
    toastStore.reset()
    vi.stubGlobal('WebSocket', IdleSocket)
    Object.defineProperty(document, 'fonts', { configurable: true, value: { load: () => Promise.resolve([]) } })
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} })
    xterm.last = undefined
  })
  afterEach(() => void Reflect.deleteProperty(document, 'fonts'))

  const views = () => calls.filter((c) => c.url === '/api/sessions/s-1/view')
  const switchTo = (name: 'Chat' | 'Terminal') => screen.getByRole('radio', { name })
  const dialog = () => screen.getByRole('alertdialog')
  const working = async () => {
    await chat({ live: { state: 'working', startedAt: at, lastActivityAt: at, activity: 'Reading a file' } })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument())
  }

  test('an idle chat switches at once with no confirm: the box says Switching, the group is disabled, one polite announcement, then the terminal takes focus (AC 1, AC 10)', async () => {
    const user = userEvent.setup()
    let release = (_answer: object) => {}
    world.viewAnswer = () => new Promise((resolve) => (release = (body) => resolve({ status: 200, body })))
    await open()
    await screen.findByText('Hi there')
    await user.click(switchTo('Terminal'))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(views()).toEqual([expect.objectContaining({ method: 'POST', body: { to: 'terminal' } })])
    expect(box()).toBeDisabled()
    expect(screen.getByText('Switching to the terminal…')).toBeInTheDocument()
    expect(switchTo('Terminal')).toBeDisabled()
    const announced = document.querySelector('[aria-live="polite"].cc-sr')!
    expect(announced).toHaveTextContent(/^Switching to the terminal$/)

    // The helper answers with the session moved.
    const moved = { ...world.session!, view: 'terminal' as const, rev: 2 }
    world.viewAnswer = undefined
    world.session = moved
    release({ view: 'terminal', session: moved })
    await waitFor(() => expect(screen.getByRole('region', { name: 'Claude terminal' })).toBeInTheDocument())
    await waitFor(() => expect(document.querySelector('.xterm-helper-textarea')).toHaveFocus())
    expect(announced).toHaveTextContent('')
    expect(screen.getByRole('radio', { name: 'Terminal' })).toBeChecked()
  })

  test('a running turn asks first: alertdialog named by its title, described by C-SW-2, focus on Cancel; Escape cancels, focus returns to the switch and nothing was sent (AC 3, AC 10, negative)', async () => {
    const user = userEvent.setup()
    await open()
    await screen.findByText('Hi there')
    await working()
    await user.click(switchTo('Terminal'))
    const asking = dialog()
    expect(asking).toHaveAccessibleName('Stop Claude and switch to the terminal?')
    expect(asking).toHaveAccessibleDescription('Claude is in the middle of a step. Switching stops it now. The conversation is kept, and you can ask Claude to continue.')
    expect(within(asking).getByRole('button', { name: 'Cancel' })).toHaveFocus()
    expect(within(asking).getByRole('button', { name: 'Stop and switch' })).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(switchTo('Terminal')).toHaveFocus()
    expect(views()).toEqual([])
    expect(screen.getByRole('radio', { name: 'Chat' })).toBeChecked()
  })

  test('a waiting request uses C-SW-3, even with a turn running (AC 5)', async () => {
    const user = userEvent.setup()
    await open()
    await screen.findByText('Hi there')
    await chat({ live: { state: 'waiting', startedAt: at, lastActivityAt: at, activity: 'Waiting for your answer' } })
    await user.click(switchTo('Terminal'))
    expect(dialog()).toHaveAccessibleDescription('Claude is waiting for your answer. Switching cancels the request; Claude asks again when it continues.')
  })

  test('the confirm adds the paused line for queued messages, and not when none are queued (AC 13)', async () => {
    const user = userEvent.setup()
    world.held = [you('q:1', 'first', { queued: true }), you('q:2', 'second', { queued: true })]
    await open()
    await working()
    await user.click(switchTo('Terminal'))
    await waitFor(() => expect(dialog()).toHaveAccessibleDescription(/Your 2 queued messages will be paused; they wait for you in the chat\.$/))
    await user.keyboard('{Escape}')

    await chat({ items: [{ kind: 'removed', id: 'q:2', at }] })
    await user.click(switchTo('Terminal'))
    expect(dialog()).toHaveAccessibleDescription(/Your queued message will be paused; it waits for you in the chat\.$/)
    await user.keyboard('{Escape}')

    await chat({ items: [{ kind: 'removed', id: 'q:1', at }] })
    await user.click(switchTo('Terminal'))
    expect(dialog()).toHaveAccessibleDescription(/continue\.$/)
    expect(dialog().getAttribute('aria-describedby')).toBeTruthy()
    expect(document.getElementById(dialog().getAttribute('aria-describedby')!)).not.toHaveTextContent(/queued/)
  })

  test('Stop and switch forces it; the terminal opens and the confirm leaves (AC 3, AC 4)', async () => {
    const user = userEvent.setup()
    await open()
    await working()
    await user.click(switchTo('Terminal'))
    await user.click(within(dialog()).getByRole('button', { name: 'Stop and switch' }))
    expect(views()).toEqual([expect.objectContaining({ body: { to: 'terminal', force: true } })])
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    // The page never writes a stop of its own for the switch (negative).
    expect(calls.filter((c) => c.url.endsWith('/interrupt') || c.url.endsWith('/close'))).toEqual([])
  })

  test('a helper that says a turn runs when the page did not know asks the same confirm', async () => {
    const user = userEvent.setup()
    world.viewAnswer = () => ({ status: 200, body: { needsConfirm: true, reason: 'working', queued: 0 } })
    await open()
    await screen.findByText('Hi there')
    await user.click(switchTo('Terminal'))
    expect(await screen.findByRole('alertdialog')).toHaveAccessibleName('Stop Claude and switch to the terminal?')
    expect(box()).toBeEnabled()
  })

  test('a switch that fails says C-SW-5, stays in the chat and gives the box back (AC 8)', async () => {
    const user = userEvent.setup()
    world.viewAnswer = () => ({ status: 500, body: { error: "Couldn't switch: Claude Code isn't installed on this machine", reason: "Claude Code isn't installed on this machine" } })
    await open()
    await screen.findByText('Hi there')
    await user.click(switchTo('Terminal'))
    await waitFor(() => expect(toastStore.getState().current).toMatchObject({ tone: 'warning', text: "Couldn't switch: Claude Code isn't installed on this machine. The chat is still open." }))
    expect(screen.getByRole('radio', { name: 'Chat' })).toBeChecked()
    expect(switchTo('Terminal')).toBeEnabled()
    expect(box()).toBeEnabled()
    expect(screen.queryByRole('region', { name: 'Claude terminal' })).toBeNull()
  })

  test('from the terminal: Ctrl+[ reaches the switch, an arrow picks Chat, and focus lands in the box; back to Terminal puts focus in the terminal (AC 11, keyboard only)', async () => {
    const user = userEvent.setup()
    world.session = record({ view: 'terminal' })
    await open()
    await waitFor(() => expect(document.querySelector('.xterm-helper-textarea')).toBeInTheDocument())
    document.querySelector<HTMLElement>('.xterm-helper-textarea')!.focus()
    fireEvent.keyDown(document.activeElement!, { code: 'BracketLeft', ctrlKey: true, cancelable: true })
    expect(switchTo('Terminal')).toHaveFocus()

    await user.keyboard('{ArrowLeft}')
    await waitFor(() => expect(box()).toHaveFocus())
    expect(screen.getByRole('radio', { name: 'Chat' })).toBeChecked()
    expect(views()).toEqual([expect.objectContaining({ body: { to: 'chat' } })])

    // The area list follows the view: Ctrl+] from the box goes to the header, as the chat's areas do, not to a terminal.
    fireEvent.keyDown(box(), { code: 'BracketRight', ctrlKey: true, cancelable: true })
    expect(switchTo('Chat')).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    await waitFor(() => expect(document.querySelector('.xterm-helper-textarea')).toHaveFocus())
    expect(screen.getByRole('radio', { name: 'Terminal' })).toBeChecked()
  })

  test('the area keys do nothing while the confirm is open (AC 12, negative)', async () => {
    const user = userEvent.setup()
    await open()
    await working()
    await user.click(switchTo('Terminal'))
    const cancel = within(dialog()).getByRole('button', { name: 'Cancel' })
    expect(cancel).toHaveFocus()
    fireEvent.keyDown(cancel, { code: 'BracketRight', ctrlKey: true, cancelable: true })
    expect(cancel).toHaveFocus()
    expect(dialog()).toBeInTheDocument()
  })

  test('an archived project has no View switch to use (AC 9, negative)', async () => {
    world.closedProject = true
    await open()
    await screen.findByText('Hi there')
    expect(screen.queryByRole('radiogroup', { name: 'View' })).toBeNull()
  })

  test('a request cancelled by the switch shows its C-PERM-14 receipt in the log', async () => {
    await open()
    await screen.findByText('Hi there')
    await chat({ items: [{ kind: 'cancelled', id: 'p1', at, promptKind: 'permission', reason: 'switch', line: 'Run `npm test`?' }] })
    expect(await screen.findByRole('group', { name: /Cancelled when you switched to the terminal\. Claude asks again when it continues\./ })).toBeInTheDocument()
  })
})

describe('T16.16 paused messages on the page', () => {
  const paused = (id: string, text: string, flags: Partial<Extract<ChatItem, { kind: 'you' }>> = {}) => you(id, text, { paused: true, ...flags })
  const queuedRow = (id: string, text: string) => you(id, text, { queued: true })
  const row = (kind: 'Paused' | 'Queued', text: string) => screen.getByRole('group', { name: `${kind}: ${text}` })
  const rowButton = (kind: 'Paused' | 'Queued', text: string, name: string) => within(row(kind, text)).getByRole('button', { name })
  const announced = () => document.querySelector('.cc-slog > [role="status"]')?.textContent
  const resume = (n: number) => screen.getByRole('button', { name: n > 1 ? `Resume: send ${n} paused messages in order` : 'Resume: send the paused message' })
  const removeAll = (n: number) => screen.getByRole('button', { name: n > 1 ? `Remove all: remove ${n} paused messages` : 'Remove all: remove the paused message' })
  const held = (url: string) => calls.filter((c) => c.url === `/api/sessions/s-1/${url}`)
  const stopped = { kind: 'result' as const, id: 's:stop', at, durationMs: 1000, costUsd: 0, isError: false, interrupted: true }
  const idle = { state: 'none' }
  const working = { state: 'working', startedAt: at, lastActivityAt: at }
  const THREE = [paused('p:a', 'A'), paused('p:b', 'B'), paused('p:c', 'C')]

  beforeEach(() => toastStore.reset())

  test('Stop turns the queued row Paused and starts nothing (AC 2)', async () => {
    const user = userEvent.setup()
    world.live = working
    world.held = [queuedRow('q:1', 'second')]
    await open()
    await user.click(await screen.findByRole('button', { name: 'Stop' }))
    expect(held('interrupt')).toHaveLength(1)
    await chat({ items: [stopped, paused('q:1', 'second')], live: idle })
    expect(row('Paused', 'second')).toBeInTheDocument()
    expect(within(log()).getByText('Stopped by you. Send a message to continue.')).toBeInTheDocument()
    expect(within(log()).queryByText('second')).toBeNull()
    expect(resume(1)).toBeEnabled()
    expect(removeAll(1)).toBeEnabled()
    expect(sends()).toHaveLength(0)
    expect(announced()).toBe("Claude hasn't read this message yet. It goes after your next message, or press Resume.")
  })

  test('two queued rows turn Paused in order, with the plural line and an Edit on each (AC 1; T16.17)', async () => {
    world.live = working
    world.held = [queuedRow('q:1', 'first'), queuedRow('q:2', 'second')]
    await open()
    await screen.findByRole('list', { name: 'Queued messages' })
    await chat({ items: [{ ...stopped, isError: true, interrupted: false, error: 'boom' }, paused('q:1', 'first'), paused('q:2', 'second')], live: idle })
    const groups = within(screen.getByRole('list', { name: 'Paused messages' })).getAllByRole('group')
    expect(groups.map((g) => g.getAttribute('aria-label'))).toEqual(['Paused: first', 'Paused: second'])
    expect(document.querySelector('.cc-composer__ptext')).toHaveTextContent("Claude hasn't read these 2 messages yet. They go in order after your next message, or press Resume.")
    expect(screen.getAllByRole('button', { name: 'Edit' })).toHaveLength(2)
    expect(within(log()).queryByText('first')).toBeNull()
    expect(announced()).toMatch(/^Claude hasn't read these 2 messages yet\./)
  })

  test('announces C-CHAT-26 once when the queue pauses, and nothing on reopen (AC 12)', async () => {
    world.held = [paused('p:a', 'A')]
    await open()
    await screen.findByRole('group', { name: 'Paused: A' })
    expect(announced()).toBe('')
    expect(resume(1)).toBeInTheDocument()
    // The same row coming again (a re-read) says nothing; the next pause does.
    await chat({ items: [paused('p:a', 'A')] })
    expect(announced()).toBe('')
    await chat({ items: [{ kind: 'removed', id: 'p:a', at }] })
    await chat({ items: [paused('p:d', 'D')] })
    expect(announced()).toMatch(/^Claude hasn't read this message yet/)
  })

  test('Send one while idle: delivered, the others turn Queued, the draft is untouched, focus goes to the next row (AC 4)', async () => {
    const user = userEvent.setup()
    world.held = [paused('p:a', 'A'), paused('p:b', 'B')]
    await open()
    await screen.findByRole('group', { name: 'Paused: B' })
    await user.type(box(), 'half typed')
    await user.click(rowButton('Paused', 'B', 'Send'))
    expect(held('messages/p%3Ab/send')).toEqual([expect.objectContaining({ method: 'POST' })])
    await chat({ items: [you('p:b', 'B'), queuedRow('p:a', 'A'), { kind: 'pauseLifted', id: 's:lift:1', at, count: 1, by: 'send-one' }], live: working })
    expect(within(log()).getByText('B')).toBeInTheDocument()
    expect(row('Queued', 'A')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Resume/ })).toBeNull()
    expect(box()).toHaveValue('half typed')
    expect(within(row('Queued', 'A')).getAllByRole('button')[0]).toHaveFocus()
    expect(announced()).toBe('Your paused message goes to Claude after this turn.')
  })

  test('a row that has focus and turns Queued keeps it, on its first button (AC 4)', async () => {
    world.held = [paused('p:a', 'A'), paused('p:b', 'B')]
    await open()
    await screen.findByRole('group', { name: 'Paused: A' })
    rowButton('Paused', 'A', 'Send').focus()
    await chat({ items: [queuedRow('p:a', 'A'), queuedRow('p:b', 'B'), { kind: 'pauseLifted', id: 's:lift:1', at, count: 2, by: 'message' }], live: working })
    expect(within(row('Queued', 'A')).getAllByRole('button')[0]).toHaveFocus()
  })

  test('a message from the box lifts the pause and announces once; Stop pauses the rows again (AC 5)', async () => {
    const user = userEvent.setup()
    world.held = [paused('p:a', 'A'), paused('p:b', 'B')]
    await open()
    await screen.findByRole('group', { name: 'Paused: B' })
    await user.type(box(), 'C{Enter}')
    expect(sends()).toEqual([expect.objectContaining({ body: { text: 'C' } })])
    await chat({ items: [you('s:c', 'C'), queuedRow('p:a', 'A'), queuedRow('p:b', 'B'), { kind: 'pauseLifted', id: 's:lift:1', at, count: 2, by: 'message' }], live: working })
    expect(screen.getByRole('list', { name: 'Queued messages' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Resume/ })).toBeNull()
    expect(announced()).toBe('Your paused messages go to Claude after this turn.')
    await chat({ items: [stopped, paused('p:a', 'A'), paused('p:b', 'B')], live: idle })
    expect(within(screen.getByRole('list', { name: 'Paused messages' })).getAllByRole('group')).toHaveLength(2)
    expect(resume(2)).toBeInTheDocument()
    expect(sends()).toHaveLength(1)
  })

  test('Resume: the first goes, the rest turn Queued, focus is in the box and the lift is not announced; Stop pauses the rest again (AC 6)', async () => {
    const user = userEvent.setup()
    world.held = THREE
    await open()
    await screen.findByRole('group', { name: 'Paused: C' })
    await user.click(resume(3))
    expect(held('resume')).toHaveLength(1)
    await chat({ items: [you('p:a', 'A'), queuedRow('p:b', 'B'), queuedRow('p:c', 'C'), { kind: 'pauseLifted', id: 's:lift:1', at, count: 2, by: 'resume' }], live: working })
    await waitFor(() => expect(box()).toHaveFocus())
    expect(announced()).not.toMatch(/paused message/)
    expect(within(screen.getByRole('list', { name: 'Queued messages' })).getAllByRole('group')).toHaveLength(2)
    await chat({ items: [stopped, paused('p:b', 'B'), paused('p:c', 'C')], live: idle })
    expect(resume(2)).toBeInTheDocument()
  })

  test('Remove: no confirm, focus moves to the next row, then the previous one, then the box, and nothing is sent (AC 7)', async () => {
    const user = userEvent.setup()
    world.held = THREE
    await open()
    await screen.findByRole('group', { name: 'Paused: C' })
    await user.click(rowButton('Paused', 'A', 'Remove'))
    expect(held('messages/p%3Aa')).toEqual([expect.objectContaining({ method: 'DELETE' })])
    await chat({ items: [{ kind: 'removed', id: 'p:a', at }] })
    await waitFor(() => expect(rowButton('Paused', 'B', 'Send')).toHaveFocus())
    await user.click(rowButton('Paused', 'C', 'Remove'))
    await chat({ items: [{ kind: 'removed', id: 'p:c', at }] })
    await waitFor(() => expect(rowButton('Paused', 'B', 'Send')).toHaveFocus())
    await user.click(rowButton('Paused', 'B', 'Remove'))
    await chat({ items: [{ kind: 'removed', id: 'p:b', at }] })
    await waitFor(() => expect(box()).toHaveFocus())
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(sends()).toHaveLength(0)
    expect(held('messages/p%3Ab/send')).toHaveLength(0)
  })

  test('Remove all: the rows go, one announcement, focus in the box, a queued row stays (AC 8)', async () => {
    const user = userEvent.setup()
    world.held = [...THREE, queuedRow('q:d', 'D')]
    world.answer = (method, url) => (method === 'DELETE' && url === '/api/sessions/s-1/paused' ? { status: 200, body: { ok: true, removed: 3 } } : undefined)
    await open()
    await screen.findByRole('group', { name: 'Paused: C' })
    await user.click(removeAll(3))
    expect(held('paused')).toEqual([expect.objectContaining({ method: 'DELETE' })])
    await chat({ items: THREE.map((item) => ({ kind: 'removed' as const, id: item.id, at })) })
    expect(announced()).toBe('Removed 3 paused messages.')
    await waitFor(() => expect(box()).toHaveFocus())
    expect(screen.queryByRole('group', { name: /^Paused:/ })).toBeNull()
    expect(row('Queued', 'D')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Resume/ })).toBeNull()
    expect(sends()).toHaveLength(0)
  })

  test('a failed send stays Paused with its reason, said once, and only one call is made (AC 9)', async () => {
    const user = userEvent.setup()
    world.held = [paused('p:a', 'A'), paused('p:b', 'B')]
    world.answer = (_method, url) => (url.endsWith('/resume') ? { status: 422, body: { error: 'Claude is not reachable', reason: 'Claude is not reachable' } } : undefined)
    await open()
    await screen.findByRole('group', { name: 'Paused: B' })
    await user.click(resume(2))
    await chat({ items: [paused('p:a', 'A', { sendError: 'Claude is not reachable' })] })
    expect(within(row('Paused', 'A')).getByText("Couldn't send: Claude is not reachable. Press Send to try again.")).toBeInTheDocument()
    expect(announced()).toBe("Couldn't send: Claude is not reachable. Press Send to try again.")
    expect(row('Paused', 'B')).toBeInTheDocument()
    expect(held('resume')).toHaveLength(1)
    expect(held('messages/p%3Ab/send')).toHaveLength(0)
    await waitFor(() => expect(resume(2)).toBeEnabled())
  })

  test('a send that never reached the server is said in a toast (negative: not silent)', async () => {
    const user = userEvent.setup()
    world.held = [paused('p:a', 'A')]
    world.answer = (_method, url) => (url.includes('/messages/') ? { status: 500, body: { error: 'The server answered 500.' } } : undefined)
    await open()
    await user.click(await within(await screen.findByRole('group', { name: 'Paused: A' })).findByRole('button', { name: 'Send' }))
    await waitFor(() => expect(toastStore.getState().current?.text).toBe('The server answered 500.'))
  })

  test('disabled reasons by situation: helper unreachable, folder missing, switching (AC 10)', async () => {
    const user = userEvent.setup()
    world.held = [paused('p:a', 'A')]
    await open()
    await screen.findByRole('group', { name: 'Paused: A' })
    const buttons = () => ({ send: rowButton('Paused', 'A', 'Send'), remove: rowButton('Paused', 'A', 'Remove'), resume: resume(1), removeAll: removeAll(1) })
    for (const button of Object.values(buttons())) expect(button).toBeEnabled()

    await act(async () => void FakeEventSource.last.emit('error', {}))
    const reconnecting = "Can't send right now: Command Center is reconnecting to its background helper."
    await screen.findByText(reconnecting)
    for (const button of Object.values(buttons())) expect(button).toBeDisabled()
    expect(buttons().send).toHaveAccessibleDescription(reconnecting)
    await user.click(buttons().remove)
    expect(held('messages/p%3Aa')).toHaveLength(0)
  })

  test('a missing folder turns off only Send and Resume, with C-CHAT-16 (AC 10, negative)', async () => {
    world.folderOk = false
    world.held = [paused('p:a', 'A')]
    await open()
    const why = "Can't send: Playground's folder isn't on this machine any more."
    await screen.findByText(why)
    expect(rowButton('Paused', 'A', 'Send')).toBeDisabled()
    expect(resume(1)).toBeDisabled()
    expect(resume(1)).toHaveAccessibleDescription(expect.stringContaining(why))
    expect(rowButton('Paused', 'A', 'Remove')).toBeEnabled()
    expect(removeAll(1)).toBeEnabled()
  })

  test('switching turns off Send and Resume with C-CHAT-17 and leaves Remove (AC 10, negative)', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('WebSocket', IdleSocket)
    world.held = [paused('p:a', 'A')]
    world.viewAnswer = () => new Promise(() => undefined)
    await open()
    await screen.findByRole('group', { name: 'Paused: A' })
    await user.click(screen.getByRole('radio', { name: 'Terminal' }))
    await screen.findByText('Switching to the terminal…')
    expect(rowButton('Paused', 'A', 'Send')).toBeDisabled()
    expect(resume(1)).toBeDisabled()
    expect(rowButton('Paused', 'A', 'Remove')).toBeEnabled()
  })

  test('an archived project shows the rows without buttons, and they come back after Unarchive (AC 11)', async () => {
    world.closedProject = true
    world.held = [paused('p:a', 'A')]
    await open()
    await screen.findByRole('group', { name: 'Paused: A' })
    expect(within(row('Paused', 'A')).queryAllByRole('button')).toHaveLength(0)
    expect(screen.queryByRole('button', { name: /^Resume/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Remove all/ })).toBeNull()
    world.closedProject = false
    await act(async () => FakeEventSource.last.emit('changes', { rev: ++world.rev, tasks: [], projects: [project('p-play', { name: 'Playground', color: 'teal', rev: 2 })], sessions: [], deleted: { projects: [], tasks: [], sessions: [] }, fields: {} }))
    await waitFor(() => expect(rowButton('Paused', 'A', 'Send')).toBeEnabled())
    expect(resume(1)).toBeInTheDocument()
  })

  test('a double press sends once, resumes once and removes all once (AC 13)', async () => {
    const user = userEvent.setup()
    world.held = THREE
    let release = () => {}
    world.answer = (_method, url) => (/\/(messages\/.+|resume|paused)$/.test(url) ? new Promise((resolve) => (release = () => resolve({ status: 200, body: { ok: true, removed: 3 } }))) : undefined)
    await open()
    await screen.findByRole('group', { name: 'Paused: C' })
    const send = rowButton('Paused', 'C', 'Send')
    await user.dblClick(send)
    expect(held('messages/p%3Ac/send')).toHaveLength(1)
    expect(send).toBeDisabled()
    release()
    await waitFor(() => expect(send).toBeEnabled())

    await user.dblClick(resume(3))
    expect(held('resume')).toHaveLength(1)
    expect(resume(3)).toHaveAttribute('aria-busy', 'true')
    expect(removeAll(3)).toBeDisabled()
    release()
    await waitFor(() => expect(resume(3)).toBeEnabled())

    await user.dblClick(removeAll(3))
    expect(held('paused')).toHaveLength(1)
    release()
    await waitFor(() => expect(removeAll(3)).toBeEnabled())
  })

  test('the draft in the box is untouched by Send, Remove, Resume and Remove all (AC 4)', async () => {
    const user = userEvent.setup()
    world.held = [...THREE, paused('p:d', 'D')]
    world.answer = (method, url) => (method === 'DELETE' && url.endsWith('/paused') ? { status: 200, body: { ok: true, removed: 4 } } : undefined)
    await open()
    await screen.findByRole('group', { name: 'Paused: D' })
    await user.type(box(), 'my draft')
    await user.click(rowButton('Paused', 'D', 'Remove'))
    await chat({ items: [{ kind: 'removed', id: 'p:d', at }] })
    await user.click(removeAll(3))
    expect(box()).toHaveValue('my draft')
  })
})

describe('T16.17 edit a paused or queued message in place', () => {
  const paused = (id: string, text: string) => you(id, text, { paused: true })
  const queuedRow = (id: string, text: string) => you(id, text, { queued: true })
  const rowButton = (kind: 'Paused' | 'Queued', text: string, name: string) => within(screen.getByRole('group', { name: `${kind}: ${text}` })).getByRole('button', { name })
  const editBox = (kind: 'paused' | 'queued') => screen.getByRole('textbox', { name: `Edit ${kind} message` })
  const announced = () => document.querySelector('.cc-slog > [role="status"]')?.textContent
  const held = (url: string, method?: string) => calls.filter((c) => c.url === `/api/sessions/s-1/${url}` && (method === undefined || c.method === method))
  const working = { state: 'working', startedAt: at, lastActivityAt: at }
  const stopped = { kind: 'result' as const, id: 's:stop', at, durationMs: 1000, costUsd: 0, isError: false, interrupted: true }
  const forced = 'Save or cancel your edit first.'
  /** Time passes the way it does with the helper up: its heartbeat arrives every 15 s. */
  const pass = async (ms: number) => {
    for (let left = ms; left > 0; left -= 15_000) {
      await act(() => vi.advanceTimersByTimeAsync(Math.min(15_000, left)))
      act(() => FakeEventSource.last.emit('heartbeat', {}))
    }
  }

  beforeEach(() => toastStore.reset())
  afterEach(() => vi.useRealTimers())

  test('Edit on a paused row, Enter saves in place, nothing is sent, focus goes back to Edit (AC 1)', async () => {
    const user = userEvent.setup()
    world.held = [paused('p:a', 'A'), paused('p:b', 'B')]
    await open()
    await screen.findByRole('group', { name: 'Paused: B' })
    await user.click(rowButton('Paused', 'A', 'Edit'))
    expect(editBox('paused')).toHaveFocus()
    expect(editBox('paused')).toHaveAccessibleDescription('Enter saves · Shift+Enter for a new line · Esc cancels')
    expect(held('messages/p%3Aa/hold')).toHaveLength(0)
    await user.type(editBox('paused'), ' edited')
    await user.keyboard('{Enter}')
    await waitFor(() => expect(held('messages/p%3Aa', 'PATCH')).toHaveLength(1))
    expect(held('messages/p%3Aa', 'PATCH')[0]!.body).toEqual({ text: 'A edited' })
    await chat({ items: [paused('p:a', 'A edited')] })
    expect(screen.getByRole('group', { name: 'Paused: A edited' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: /^Edit / })).toBeNull()
    await waitFor(() => expect(rowButton('Paused', 'A edited', 'Edit')).toHaveFocus())
    expect(sends()).toHaveLength(0)
    expect(held('messages/p%3Aa/send')).toHaveLength(0)
  })

  test('Escape cancels, keeps the old text and the page (AC 2, negative)', async () => {
    const user = userEvent.setup()
    world.held = [paused('p:a', 'A')]
    await open()
    await user.click(await within(await screen.findByRole('group', { name: 'Paused: A' })).findByRole('button', { name: 'Edit' }))
    await user.type(editBox('paused'), ' changed')
    await user.keyboard('{Escape}')
    expect(screen.getByRole('group', { name: 'Paused: A' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: /^Edit / })).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Explore the calendar' })).toBeInTheDocument()
    expect(held('messages/p%3Aa', 'PATCH')).toHaveLength(0)
    await waitFor(() => expect(rowButton('Paused', 'A', 'Edit')).toHaveFocus())
  })

  test('a blank box disables Save with no reason; Resume, Remove all and other rows\' Edit say why; other Send and Remove work (AC 3)', async () => {
    const user = userEvent.setup()
    world.held = [paused('p:a', 'A'), paused('p:b', 'B')]
    await open()
    await screen.findByRole('group', { name: 'Paused: B' })
    await user.click(rowButton('Paused', 'A', 'Edit'))
    await user.clear(editBox('paused'))
    const save = screen.getByRole('button', { name: 'Save' })
    expect(save).toBeDisabled()
    expect(save).not.toHaveAccessibleDescription()
    await user.type(editBox('paused'), '   ')
    expect(save).toBeDisabled()
    await user.keyboard('{Enter}')
    expect(held('messages/p%3Aa', 'PATCH')).toHaveLength(0)
    for (const button of [screen.getByRole('button', { name: /^Resume/ }), screen.getByRole('button', { name: /^Remove all/ }), rowButton('Paused', 'B', 'Edit')]) {
      expect(button).toBeDisabled()
      expect(button).toHaveAccessibleDescription(forced)
    }
    expect(rowButton('Paused', 'B', 'Send')).toBeEnabled()
    expect(rowButton('Paused', 'B', 'Remove')).toBeEnabled()
  })

  test('Edit on a queued row holds it, renews every 30 s, Save sends the new text and focus goes to the next row (AC 4)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    world.live = working
    world.held = [queuedRow('q:a', 'A'), queuedRow('q:b', 'B')]
    await open()
    await screen.findByRole('list', { name: 'Queued messages' })
    await user.click(rowButton('Queued', 'A', 'Edit'))
    expect(held('messages/q%3Aa/hold', 'POST')).toHaveLength(1)
    await waitFor(() => expect(editBox('queued')).toHaveFocus())
    await pass(30_000)
    expect(held('messages/q%3Aa/hold', 'POST')).toHaveLength(2)
    await pass(30_000)
    expect(held('messages/q%3Aa/hold', 'POST')).toHaveLength(3)
    await user.clear(editBox('queued'))
    await user.type(editBox('queued'), 'A, edited')
    await user.keyboard('{Enter}')
    await waitFor(() => expect(held('messages/q%3Aa', 'PATCH')).toHaveLength(1))
    expect(held('messages/q%3Aa', 'PATCH')[0]!.body).toEqual({ text: 'A, edited' })
    // The server sends it at once: it joins the conversation and B stays queued.
    await chat({ items: [you('q:a', 'A, edited')], live: working })
    expect(screen.getByRole('group', { name: 'Queued: B' })).toBeInTheDocument()
    await waitFor(() => expect(rowButton('Queued', 'B', 'Edit')).toHaveFocus())
    await pass(60_000)
    expect(held('messages/q%3Aa/hold', 'POST')).toHaveLength(3)
  })

  test('Cancel on a queued edit releases the hold and keeps the old text (AC 5)', async () => {
    const user = userEvent.setup()
    world.live = working
    world.held = [queuedRow('q:a', 'A'), queuedRow('q:b', 'B')]
    await open()
    await screen.findByRole('list', { name: 'Queued messages' })
    await user.click(rowButton('Queued', 'B', 'Edit'))
    await user.type(editBox('queued'), ' typed')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(held('messages/q%3Ab/hold', 'DELETE')).toHaveLength(1))
    expect(screen.getByRole('group', { name: 'Queued: B' })).toBeInTheDocument()
    expect(held('messages/q%3Ab', 'PATCH')).toHaveLength(0)
    await waitFor(() => expect(rowButton('Queued', 'B', 'Edit')).toHaveFocus())
  })

  test('a Stop while a queued row is edited keeps the box, renamed; Save keeps it Paused and sends nothing; renewing stops (AC 6, negative)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    world.live = working
    world.held = [queuedRow('q:a', 'A')]
    await open()
    await screen.findByRole('list', { name: 'Queued messages' })
    await user.click(rowButton('Queued', 'A', 'Edit'))
    await waitFor(() => expect(editBox('queued')).toHaveFocus())
    await user.type(editBox('queued'), ' more')
    await chat({ items: [stopped, paused('q:a', 'A')], live: { state: 'none' } })
    expect(editBox('paused')).toHaveValue('A more')
    expect(editBox('paused')).toHaveFocus()
    await pass(90_000)
    expect(held('messages/q%3Aa/hold', 'POST')).toHaveLength(1)
    await user.keyboard('{Enter}')
    await waitFor(() => expect(held('messages/q%3Aa', 'PATCH')).toHaveLength(1))
    await chat({ items: [paused('q:a', 'A more')] })
    expect(screen.getByRole('group', { name: 'Paused: A more' })).toBeInTheDocument()
    expect(held('messages/q%3Aa/send')).toHaveLength(0)
    expect(sends()).toHaveLength(0)
  })

  test('a pause that lifts while a paused row is open holds it from then on (AC 6 reverse)', async () => {
    const user = userEvent.setup()
    world.held = [paused('p:a', 'A')]
    await open()
    await user.click(await within(await screen.findByRole('group', { name: 'Paused: A' })).findByRole('button', { name: 'Edit' }))
    expect(held('messages/p%3Aa/hold')).toHaveLength(0)
    await chat({ items: [queuedRow('p:a', 'A'), { kind: 'pauseLifted', id: 's:lift', at, count: 1, by: 'message' }], live: working })
    expect(editBox('queued')).toBeInTheDocument()
    await waitFor(() => expect(held('messages/p%3Aa/hold', 'POST')).toHaveLength(1))
  })

  test('Edit pressed as Claude takes the message: no box, the note for 5 s, said once, focus in the message box (AC 7, negative)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    world.live = working
    world.held = [queuedRow('q:a', 'A')]
    world.answer = (_method, url) => (url.endsWith('/hold') ? { status: 409, body: { error: 'Claude already has this message.', code: 'taken' } } : undefined)
    await open()
    await screen.findByRole('list', { name: 'Queued messages' })
    await user.click(rowButton('Queued', 'A', 'Edit'))
    expect(screen.queryByRole('textbox', { name: /^Edit / })).toBeNull()
    expect(document.querySelector('.cc-composer__note')).toHaveTextContent('Claude already has this message.')
    expect(announced()).toBe('Claude already has this message.')
    expect(box()).toHaveFocus()
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(document.querySelector('.cc-composer__note')).toBeNull()
  })

  test('leaving the page stops renewing without releasing; coming back reopens the box with the unsaved text and holds again (AC 8, AC 9)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    world.live = working
    world.held = [queuedRow('q:a', 'A'), paused('p:b', 'B')]
    const first = await open()
    await screen.findByRole('list', { name: 'Queued and paused messages' })
    await user.click(rowButton('Queued', 'A', 'Edit'))
    await user.type(editBox('queued'), ' unsaved')
    first.unmount()
    await pass(120_000)
    expect(held('messages/q%3Aa/hold', 'POST')).toHaveLength(1)
    expect(held('messages/q%3Aa/hold', 'DELETE')).toHaveLength(0)
    await open()
    await waitFor(() => expect(editBox('queued')).toHaveValue('A unsaved'))
    await waitFor(() => expect(held('messages/q%3Aa/hold', 'POST')).toHaveLength(2))
  })

  test('an unsaved edit on a paused row survives Home and back; a message that left meanwhile drops it without a word (AC 9)', async () => {
    const user = userEvent.setup()
    world.held = [paused('p:a', 'A')]
    const first = await open()
    await user.click(await within(await screen.findByRole('group', { name: 'Paused: A' })).findByRole('button', { name: 'Edit' }))
    await user.type(editBox('paused'), ' later')
    first.unmount()
    const second = await open()
    await waitFor(() => expect(editBox('paused')).toHaveValue('A later'))
    second.unmount()
    world.held = []
    await open()
    await screen.findByText('Hi there')
    await waitFor(() => expect(screen.queryByRole('textbox', { name: /^Edit / })).toBeNull())
    expect(screen.queryByRole('group', { name: /^Paused:/ })).toBeNull()
    expect(toastStore.getState().current).toBeNull()
  })

  test('archiving the project closes the edit and the row reads the old text, read-only (AC 10, negative)', async () => {
    const user = userEvent.setup()
    world.held = [paused('p:a', 'A')]
    await open()
    await user.click(await within(await screen.findByRole('group', { name: 'Paused: A' })).findByRole('button', { name: 'Edit' }))
    await user.type(editBox('paused'), ' changed')
    world.closedProject = true
    await act(async () => FakeEventSource.last.emit('changes', { rev: ++world.rev, tasks: [], projects: [project('p-play', { name: 'Playground', color: 'teal', closedAt: at, rev: 3 })], sessions: [], deleted: { projects: [], tasks: [], sessions: [] }, fields: {} }))
    await waitFor(() => expect(screen.queryByRole('textbox', { name: /^Edit / })).toBeNull())
    expect(screen.getByRole('group', { name: 'Paused: A' })).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Paused: A' })).queryAllByRole('button')).toHaveLength(0)
    expect(held('messages/p%3Aa', 'PATCH')).toHaveLength(0)
  })

  test('Save refused with 409 closes the edit and says nothing more; another failure keeps the box and its text (negative)', async () => {
    const user = userEvent.setup()
    world.held = [paused('p:a', 'A'), paused('p:b', 'B')]
    await open()
    await screen.findByRole('group', { name: 'Paused: B' })
    world.answer = (method) => (method === 'PATCH' ? { status: 500, body: { error: 'The server answered 500.' } } : undefined)
    await user.click(rowButton('Paused', 'A', 'Edit'))
    await user.type(editBox('paused'), ' x')
    await user.keyboard('{Enter}')
    await waitFor(() => expect(toastStore.getState().current?.text).toBe('The server answered 500.'))
    expect(editBox('paused')).toHaveValue('A x')
    world.answer = (method) => (method === 'PATCH' ? { status: 409, body: { error: 'That message was already sent or removed.' } } : undefined)
    toastStore.reset()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(screen.queryByRole('textbox', { name: /^Edit / })).toBeNull())
    expect(toastStore.getState().current).toBeNull()
  })

  test('with the helper unreachable Save is off and the edit keeps its text (C-CHAT-15)', async () => {
    const user = userEvent.setup()
    world.held = [paused('p:a', 'A')]
    await open()
    await user.click(await within(await screen.findByRole('group', { name: 'Paused: A' })).findByRole('button', { name: 'Edit' }))
    await user.type(editBox('paused'), ' kept')
    await act(async () => void FakeEventSource.last.emit('error', {}))
    await screen.findByText("Can't send right now: Command Center is reconnecting to its background helper.")
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(editBox('paused')).toHaveValue('A kept')
  })
})
