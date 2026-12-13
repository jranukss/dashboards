import { act, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CommandConflict, CommandResult } from '../../shared/commands.ts'
import { dueBadge, openCount, statusCounts } from '../../shared/counts.ts'
import type { ClaudeSession, Project, Status, Store, Task } from '../../shared/model.ts'
import { DAY, NOW, project, store as makeStore, task } from '../../tests/store-builders.ts'
import { BACKOFF_MS, SILENCE_MS, cache, useConnection, useCounts, useDueBadge, useFields, useLane, useLoaded, useOpenCounts, useProject, useProjects, useSession, useSessions, useTask } from './cache.ts'
import { onConflict, onUnreachable, send } from './commands.ts'

/** The browser's EventSource, driven by the test. */
class FakeEventSource {
  static instances: FakeEventSource[] = []
  readonly listeners = new Map<string, ((event: Event) => void)[]>()
  closed = false
  readonly url: string
  constructor(url: string) {
    this.url = url
    FakeEventSource.instances.push(this)
  }
  addEventListener(name: string, listener: (event: Event) => void) {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), listener])
  }
  close() {
    this.closed = true
  }
  /** The server sends a message. */
  emit(name: string, data: object = {}) {
    this.listeners.get(name)?.forEach((listener) => listener(new MessageEvent(name, { data: JSON.stringify(data) })))
  }
  /** The connection broke. */
  fail() {
    this.listeners.get('error')?.forEach((listener) => listener(new Event('error')))
  }
  static get last() {
    return FakeEventSource.instances[FakeEventSource.instances.length - 1]
  }
}

type Reply = { status?: number; body: unknown } | 'down'

/** A fake server: GET /api/state answers `data`, POST /api/commands answers what `commands` returns. */
const server = {
  data: makeStore([], []) as Store,
  rev: 1,
  commands: (() => ({ body: {} })) as (body: { type: string; payload: Record<string, unknown> }, headers: Record<string, string>) => Reply,
  stateDown: false,
  calls: [] as { url: string; body?: { type: string; payload: Record<string, unknown> }; headers: Record<string, string> }[],
}

const stateCalls = () => server.calls.filter((c) => c.url === '/api/state').length

vi.stubGlobal('EventSource', FakeEventSource)
vi.stubGlobal(
  'fetch',
  vi.fn(async (url: string, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    server.calls.push({ url, body, headers })
    const answer = (reply: Reply) => {
      if (reply === 'down') throw new TypeError('Failed to fetch')
      return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200 })
    }
    if (url === '/api/state') return answer(server.stateDown ? 'down' : { body: { store: structuredClone(server.data), rev: server.rev } })
    return answer(server.commands(body, headers))
  }),
)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: NOW })
  FakeEventSource.instances = []
  server.data = makeStore([], [])
  server.rev = 1
  server.stateDown = false
  server.calls = []
  server.commands = () => ({ body: {} })
})

afterEach(() => {
  cache.stop()
  vi.useRealTimers()
})

/** Lets pending promises settle (fetch, JSON). */
const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(0)))

/** Opens the stream the way the page does and delivers `hello`; resolves once the state is loaded. */
async function connect(data: Store = server.data) {
  server.data = data
  cache.connect()
  await act(async () => {
    FakeEventSource.last.emit('hello', { connId: 'conn-1', rev: server.rev })
    await vi.advanceTimersByTimeAsync(0)
  })
}

const stream = () => FakeEventSource.last
const message = (name: string, data: object) => act(async () => void stream().emit(name, data))

const changes = (rev: number, tasks: Task[] = [], extra: Partial<{ projects: Project[]; deleted: { projects: string[]; tasks: string[] } }> = {}) => ({
  type: 'changes',
  rev,
  tasks,
  projects: [],
  deleted: { projects: [], tasks: [] },
  fields: {},
  ...extra,
})

function Title({ id }: { id: string }) {
  const found = useTask(id)
  return <p data-testid={`title-${id}`}>{found ? `${found.title} (rev ${found.rev})` : 'gone'}</p>
}

function Connection() {
  return <p data-testid="connection">{useConnection()}</p>
}

describe('the event stream keeps the cache current (AC 1)', () => {
  it('shows a change another tab made, without a reload', async () => {
    const a = task({ id: 'a', title: 'Old' })
    render(<Title id="a" />)
    await connect(makeStore([], [a]))
    expect(screen.getByTestId('title-a')).toHaveTextContent('Old (rev 1)')

    await message('changes', changes(2, [{ ...a, title: 'New', rev: 2 }]))
    expect(screen.getByTestId('title-a')).toHaveTextContent('New (rev 2)')
  })

  it('opens the stream on the first hook and loads the state once the server says hello', async () => {
    render(<Title id="a" />)
    expect(FakeEventSource.instances).toHaveLength(1)
    expect(stream().url).toBe('/api/events')
    expect(stateCalls()).toBe(0)
    await connect(makeStore([], [task({ id: 'a', title: 'Loaded' })]))
    expect(screen.getByTestId('title-a')).toHaveTextContent('Loaded')
  })

  it('removes a task the server deleted, and adds one it created', async () => {
    const a = task({ id: 'a' })
    render(
      <>
        <Title id="a" />
        <Title id="b" />
      </>,
    )
    await connect(makeStore([], [a]))
    await message('changes', changes(2, [task({ id: 'b', title: 'Fresh' })], { deleted: { projects: [], tasks: ['a'] } }))
    expect(screen.getByTestId('title-a')).toHaveTextContent('gone')
    expect(screen.getByTestId('title-b')).toHaveTextContent('Fresh')
  })

  it('ignores a change the loaded state already includes', async () => {
    server.rev = 5
    render(<Title id="ghost" />)
    await connect(makeStore([], []))
    // The task was deleted after this change, and the state (rev 5) says so: the change must not bring it back.
    await message('changes', changes(5, [task({ id: 'ghost', title: 'Deleted since' })]))
    expect(screen.getByTestId('title-ghost')).toHaveTextContent('gone')
    await message('changes', changes(6, [task({ id: 'ghost', title: 'Created again' })]))
    expect(screen.getByTestId('title-ghost')).toHaveTextContent('Created again')
  })

  it('applies a change that arrived while the state was loading, if it is newer than the state', async () => {
    const a = task({ id: 'a', title: 'Old' })
    server.rev = 4
    render(<Title id="a" />)
    server.data = makeStore([], [a])
    cache.connect()
    await act(async () => {
      stream().emit('hello', { connId: 'c', rev: 4 })
      // Two changes land before the state reply is read: rev 4 is in the state, rev 5 is not.
      stream().emit('changes', changes(4, [{ ...a, title: 'Included', rev: 2 }]))
      stream().emit('changes', changes(5, [{ ...a, title: 'After', rev: 3 }]))
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByTestId('title-a')).toHaveTextContent('After (rev 3)')
  })

  it('keeps the newer record when an older one arrives later', async () => {
    const a = task({ id: 'a', title: 'v1', rev: 1 })
    render(<Title id="a" />)
    await connect(makeStore([], [a]))
    await message('changes', changes(2, [{ ...a, title: 'v3', rev: 3 }]))
    await message('changes', changes(3, [{ ...a, title: 'v2', rev: 2 }]))
    expect(screen.getByTestId('title-a')).toHaveTextContent('v3 (rev 3)')
  })

  it('fetches the state again on reload (a hand edit of the file)', async () => {
    render(<Title id="a" />)
    await connect(makeStore([], [task({ id: 'a', title: 'Before' })]))
    server.data = makeStore([], [task({ id: 'a', title: 'Edited by hand', rev: 5 })])
    await message('reload', { rev: 2 })
    await settle()
    expect(screen.getByTestId('title-a')).toHaveTextContent('Edited by hand')
  })

  it('hands live and event messages to their listeners', async () => {
    const live = vi.fn()
    const event = vi.fn()
    cache.onLive(live)
    cache.onEvent(event)
    cache.connect()
    await message('live', { taskId: 'a', activity: 'Reading' })
    await message('event', { kind: 'question', taskId: 'a' })
    expect(live).toHaveBeenCalledWith({ taskId: 'a', activity: 'Reading' })
    expect(event).toHaveBeenCalledWith({ kind: 'question', taskId: 'a' })
  })

  it('reports loaded only after the first state', async () => {
    function Loaded() {
      return <p data-testid="loaded">{String(useLoaded())}</p>
    }
    render(<Loaded />)
    expect(screen.getByTestId('loaded')).toHaveTextContent('false')
    await connect()
    expect(screen.getByTestId('loaded')).toHaveTextContent('true')
  })
})

describe('conflicts (AC 2)', () => {
  const stale = task({ id: 'a', title: 'Mine before', rev: 1 })
  const newer: Task = { ...stale, title: 'Typed in tab A', rev: 2 }

  it('adopts the newer value and fires onConflict once', async () => {
    const conflict = vi.fn()
    const off = onConflict(conflict)
    render(<Title id="a" />)
    await connect(makeStore([], [stale]))
    server.commands = () => ({ status: 409, body: { current: [newer] } satisfies CommandConflict })

    let reply: Awaited<ReturnType<typeof send>> | undefined
    await act(async () => {
      reply = await send({ type: 'task.patch', payload: { id: 'a', set: { title: 'Typed in tab B' } }, expect: { title: 'Mine before' } })
    })
    off()

    expect(reply?.kind).toBe('conflict')
    expect(screen.getByTestId('title-a')).toHaveTextContent('Typed in tab A (rev 2)')
    expect(conflict).toHaveBeenCalledTimes(1)
    expect(conflict.mock.calls[0][0]).toMatchObject({ command: { type: 'task.patch' }, conflict: { current: [{ id: 'a', title: 'Typed in tab A' }] } })
  })

  it('shows the change at once, before the server answers, and the confirmed record after', async () => {
    render(<Title id="a" />)
    await connect(makeStore([], [stale]))
    let release: (value: Response) => void = () => undefined
    vi.mocked(fetch).mockImplementationOnce(() => new Promise<Response>((resolve) => (release = resolve)))

    let done: Promise<unknown> = Promise.resolve()
    act(() => {
      done = send({ type: 'task.patch', payload: { id: 'a', set: { title: 'Typed in tab B' } }, expect: { title: 'Mine before' } })
    })
    expect(screen.getByTestId('title-a')).toHaveTextContent('Typed in tab B (rev 1)')

    const saved: CommandResult = { rev: 2, changed: [{ ...stale, title: 'Typed in tab B', rev: 2 }], projects: [], sessions: [], fields: {} }
    await act(async () => {
      release(new Response(JSON.stringify(saved), { status: 200 }))
      await done
    })
    expect(screen.getByTestId('title-a')).toHaveTextContent('Typed in tab B (rev 2)')
  })

  it('does not let a late reply undo a newer change that arrived first (out of order)', async () => {
    render(<Title id="a" />)
    await connect(makeStore([], [stale]))
    let release: (value: Response) => void = () => undefined
    vi.mocked(fetch).mockImplementationOnce(() => new Promise<Response>((resolve) => (release = resolve)))

    let done: Promise<unknown> = Promise.resolve()
    act(() => {
      done = send({ type: 'task.patch', payload: { id: 'a', set: { title: 'Mine' } }, expect: { title: 'Mine before' } })
    })
    // The stream delivers my own change (rev 2) and then a later one from tab A (rev 3) ...
    await message('changes', changes(2, [{ ...stale, title: 'Mine', rev: 2 }]))
    await message('changes', changes(3, [{ ...stale, title: 'Tab A later', rev: 3 }]))
    // ... and only then does the reply to my command arrive.
    await act(async () => {
      release(new Response(JSON.stringify({ rev: 2, changed: [{ ...stale, title: 'Mine', rev: 2 }], projects: [], fields: {} }), { status: 200 }))
      await done
    })
    expect(screen.getByTestId('title-a')).toHaveTextContent('Tab A later (rev 3)')
  })

  it('refetches the state when the conflict names no record (the task is gone)', async () => {
    render(<Title id="a" />)
    await connect(makeStore([], [stale]))
    server.commands = () => ({ status: 409, body: { current: [] } })
    server.data = makeStore([], [])
    await act(async () => void (await send({ type: 'task.patch', payload: { id: 'a', set: { title: 'x' } }, expect: { title: 'Mine before' } })))
    await settle()
    expect(screen.getByTestId('title-a')).toHaveTextContent('gone')
  })
})

describe('commands shown before the server answers', () => {
  it('rolls the change back and tells onUnreachable when the server does not answer', async () => {
    const unreachable = vi.fn()
    const off = onUnreachable(unreachable)
    render(<Title id="a" />)
    await connect(makeStore([], [task({ id: 'a', title: 'Kept' })]))
    server.commands = () => 'down'
    await act(async () => void (await send({ type: 'task.patch', payload: { id: 'a', set: { title: 'Lost' } }, expect: { title: 'Kept' } })))
    off()
    expect(screen.getByTestId('title-a')).toHaveTextContent('Kept (rev 1)')
    expect(unreachable).toHaveBeenCalledTimes(1)
  })

  it('rolls the change back when the server refuses it', async () => {
    render(<Title id="a" />)
    await connect(makeStore([], [task({ id: 'a', title: 'Kept' })]))
    server.commands = () => ({ status: 400, body: { error: 'Give the task a title.' } })
    let reply: Awaited<ReturnType<typeof send>> | undefined
    await act(async () => void (reply = await send({ type: 'task.patch', payload: { id: 'a', set: { title: ' ' } }, expect: { title: 'Kept' } })))
    expect(reply).toEqual({ kind: 'refused', error: 'Give the task a title.' })
    expect(screen.getByTestId('title-a')).toHaveTextContent('Kept (rev 1)')
  })

  it('shows a new task with the id the client made, then the server record', async () => {
    render(<LaneTitles scope="general" status="pending" />)
    await connect()
    let made = ''
    server.commands = (body) => {
      made = body.payload.id as string
      return { body: { rev: 2, changed: [task({ id: made, title: 'Write it', order: 0, rev: 1 })], projects: [], fields: {} } }
    }
    await act(async () => void (await send({ type: 'task.create', payload: { title: 'Write it' } })))
    expect(made).toMatch(/^[0-9a-f-]{36}$/)
    expect(screen.getByTestId('lane')).toHaveTextContent('Write it')
  })

  it('removes a deleted task at once, and puts it back if the delete fails', async () => {
    render(<Title id="a" />)
    await connect(makeStore([], [task({ id: 'a', title: 'Doomed' })]))
    let fail: (error: Error) => void = () => undefined
    vi.mocked(fetch).mockImplementationOnce(() => new Promise<Response>((_, reject) => (fail = reject)))
    let done: Promise<unknown> = Promise.resolve()
    act(() => {
      done = send({ type: 'task.delete', payload: { id: 'a' }, expect: { rev: 1 } })
    })
    expect(screen.getByTestId('title-a')).toHaveTextContent('gone')
    await act(async () => {
      fail(new TypeError('Failed to fetch'))
      await done
    })
    expect(screen.getByTestId('title-a')).toHaveTextContent('Doomed')
  })

  it('keeps a deleted task gone after the reply', async () => {
    render(<Title id="a" />)
    await connect(makeStore([], [task({ id: 'a', title: 'Doomed' })]))
    server.commands = () => ({ body: { rev: 2, changed: [], projects: [], fields: {}, pendingDeleteId: 'p-1' } })
    await act(async () => void (await send({ type: 'task.delete', payload: { id: 'a' }, expect: { rev: 1 } })))
    expect(screen.getByTestId('title-a')).toHaveTextContent('gone')
  })

  it('sends the connection id with every command', async () => {
    await connect(makeStore([], [task({ id: 'a' })]))
    await act(async () => void (await send({ type: 'task.move', payload: { id: 'a', status: 'progress' }, expect: { status: 'pending' } })))
    const post = server.calls.find((c) => c.url === '/api/commands')
    expect(post?.headers['x-cc-conn']).toBe('conn-1')
  })

  it('shows a move in the new lane at the position the neighbours give', async () => {
    const a = task({ id: 'a', title: 'a', order: 1024 })
    const b = task({ id: 'b', title: 'b', order: 2048 })
    const c = task({ id: 'c', title: 'c', order: 3072, status: 'progress' })
    render(
      <>
        <LaneTitles scope="general" status="pending" id="pending" />
        <LaneTitles scope="general" status="progress" id="progress" />
      </>,
    )
    await connect(makeStore([], [a, b, c]))
    vi.mocked(fetch).mockImplementationOnce(() => new Promise(() => undefined))
    act(() => void send({ type: 'task.place', payload: { id: 'a', status: 'progress', beforeId: 'c' }, expect: { status: 'pending', order: 1024 } }))
    expect(screen.getByTestId('pending').textContent).toBe('b')
    expect(screen.getByTestId('progress').textContent).toBe('a,c')
  })
})

describe('the connection (AC 3)', () => {
  it('is unreachable when the stream fails, and connected again after the state is refetched', async () => {
    render(
      <>
        <Connection />
        <Title id="a" />
      </>,
    )
    await connect(makeStore([], [task({ id: 'a', title: 'Before' })]))
    expect(screen.getByTestId('connection')).toHaveTextContent('connected')
    const calls = stateCalls()

    await act(async () => void stream().fail())
    expect(screen.getByTestId('connection')).toHaveTextContent('unreachable')

    server.data = makeStore([], [task({ id: 'a', title: 'While you were away', rev: 4 })])
    await act(async () => void (await vi.advanceTimersByTimeAsync(BACKOFF_MS[0])))
    expect(FakeEventSource.instances).toHaveLength(2)
    expect(screen.getByTestId('connection')).toHaveTextContent('unreachable')

    await act(async () => {
      stream().emit('hello', { connId: 'conn-2', rev: 9 })
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(stateCalls()).toBe(calls + 1)
    expect(screen.getByTestId('connection')).toHaveTextContent('connected')
    expect(screen.getByTestId('title-a')).toHaveTextContent('While you were away')
  })

  it('asks for its own connection id again when it reconnects, and sends that id with commands', async () => {
    await connect(makeStore([], [task({ id: 'a' })]))
    expect(stream().url).toBe('/api/events')
    await act(async () => void stream().fail())
    await act(async () => void (await vi.advanceTimersByTimeAsync(BACKOFF_MS[0])))
    expect(stream().url).toBe('/api/events?conn=conn-1')
    await act(async () => {
      stream().emit('hello', { connId: 'conn-1', rev: 1 })
      await vi.advanceTimersByTimeAsync(0)
    })
    await act(async () => void (await send({ type: 'task.move', payload: { id: 'a', status: 'progress' }, expect: { status: 'pending' } })))
    expect(server.calls.find((c) => c.url === '/api/commands')?.headers['x-cc-conn']).toBe('conn-1')
  })

  it('waits 1, 2, 5 and then 10 seconds between attempts while the server is down', async () => {
    await connect()
    const attempts: number[] = []
    for (const wait of [...BACKOFF_MS, BACKOFF_MS[3]]) {
      await act(async () => void stream().fail())
      const before = FakeEventSource.instances.length
      await act(async () => void (await vi.advanceTimersByTimeAsync(wait - 1)))
      expect(FakeEventSource.instances).toHaveLength(before)
      await act(async () => void (await vi.advanceTimersByTimeAsync(1)))
      expect(FakeEventSource.instances).toHaveLength(before + 1)
      attempts.push(wait)
    }
    expect(attempts).toEqual([1000, 2000, 5000, 10_000, 10_000])
  })

  it('starts the waits over once the server is back', async () => {
    await connect()
    await act(async () => void stream().fail())
    await act(async () => void (await vi.advanceTimersByTimeAsync(1000)))
    await act(async () => {
      stream().emit('hello', { connId: 'c2', rev: 1 })
      await vi.advanceTimersByTimeAsync(0)
    })
    await act(async () => void stream().fail())
    const before = FakeEventSource.instances.length
    await act(async () => void (await vi.advanceTimersByTimeAsync(1000)))
    expect(FakeEventSource.instances).toHaveLength(before + 1)
  })

  it('is unreachable within 20 seconds when the server goes silent without closing the connection', async () => {
    render(<Connection />)
    await connect()
    await act(async () => void (await vi.advanceTimersByTimeAsync(SILENCE_MS - 1)))
    expect(screen.getByTestId('connection')).toHaveTextContent('connected')
    await act(async () => void (await vi.advanceTimersByTimeAsync(1)))
    expect(SILENCE_MS).toBeLessThanOrEqual(20_000)
    expect(screen.getByTestId('connection')).toHaveTextContent('unreachable')
  })

  it('stays connected while heartbeats keep coming', async () => {
    render(<Connection />)
    await connect()
    for (let i = 0; i < 6; i++) {
      await act(async () => void (await vi.advanceTimersByTimeAsync(15_000)))
      await message('heartbeat', {})
    }
    expect(screen.getByTestId('connection')).toHaveTextContent('connected')
  })

  it('is unreachable when the state cannot be fetched after hello', async () => {
    render(<Connection />)
    server.stateDown = true
    cache.connect()
    await act(async () => {
      stream().emit('hello', { connId: 'c', rev: 1 })
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByTestId('connection')).toHaveTextContent('unreachable')
    expect(stream().closed).toBe(true)
  })
})

describe('window focus (AC 4)', () => {
  it('fetches the state again', async () => {
    render(<Title id="a" />)
    await connect(makeStore([], [task({ id: 'a', title: 'Before' })]))
    const calls = stateCalls()
    server.data = makeStore([], [task({ id: 'a', title: 'Edited meanwhile', rev: 2 })])
    await act(async () => {
      window.dispatchEvent(new Event('focus'))
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(stateCalls()).toBe(calls + 1)
    expect(screen.getByTestId('title-a')).toHaveTextContent('Edited meanwhile')
  })

  it('reconnects at once when the stream is down instead of waiting out the backoff', async () => {
    await connect()
    await act(async () => void stream().fail())
    const before = FakeEventSource.instances.length
    await act(async () => void window.dispatchEvent(new Event('focus')))
    expect(FakeEventSource.instances).toHaveLength(before + 1)
  })

  it('does not stack requests: a focus during a fetch runs one more after it', async () => {
    await connect()
    const calls = stateCalls()
    await act(async () => {
      window.dispatchEvent(new Event('focus'))
      window.dispatchEvent(new Event('focus'))
      window.dispatchEvent(new Event('focus'))
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(stateCalls() - calls).toBeLessThanOrEqual(2)
  })
})

function LaneTitles({ scope, status, id = 'lane' }: { scope: 'general' | { projectId: string }; status: Status; id?: string }) {
  const lane = useLane(scope, status)
  return <p data-testid={id}>{lane.map((t) => t.title).join(',')}</p>
}

describe('sidebar counts', () => {
  const today = '2026-10-20'
  const data = () =>
    makeStore(
      [project('p1'), project('old', { closedAt: NOW })],
      [
        task({ projectId: 'p1', due: '2026-10-19' }),
        task({ projectId: 'p1', status: 'progress', due: today }),
        task({ projectId: 'p1', status: 'done', due: '2026-10-01' }),
        task({ projectId: 'old', due: '2026-10-01' }),
        task({ due: '2026-10-21' }),
        task({ status: 'review' }),
      ],
    )

  function Counts() {
    const open = useOpenCounts()
    const due = useDueBadge(today)
    return <p data-testid="counts">{`p1 ${open.byProject.p1} · general ${open.general} · due ${due.count} ${due.overdue}`}</p>
  }

  it('counts open tasks and the Due dates badge like the shared helpers, leaving archived projects out', async () => {
    render(<Counts />)
    await connect(data())
    expect(screen.getByTestId('counts')).toHaveTextContent('p1 2 · general 2 · due 2 true')
    expect(openCount(data(), 'p1')).toBe(2)
    expect(dueBadge(data(), new Date(2026, 9, 20))).toEqual({ count: 2, overdue: true })
  })

  it('moves the badge when a task changes, without a reload', async () => {
    const late = task({ id: 'late', projectId: 'p1', due: today })
    render(<Counts />)
    await connect(makeStore([project('p1')], [late]))
    expect(screen.getByTestId('counts')).toHaveTextContent('due 1 false')
    await message('changes', changes(2, [{ ...late, due: '2026-10-19', rev: 2 }]))
    expect(screen.getByTestId('counts')).toHaveTextContent('due 1 true')
    await message('changes', changes(3, [{ ...late, status: 'done', due: '2026-10-19', rev: 3 }]))
    expect(screen.getByTestId('counts')).toHaveTextContent('p1 undefined · general 0 · due 0 false')
  })
})

describe('indexes', () => {
  const proj = (id: string, over: Partial<Project> = {}) => project(id, over)

  it('lists each lane by order, and archived projects apart from active ones, by name', async () => {
    function Lists() {
      const { active, archived } = useProjects()
      return <p data-testid="projects">{`${active.map((p) => p.name).join(',')}|${archived.map((p) => p.name).join(',')}`}</p>
    }
    render(
      <>
        <Lists />
        <LaneTitles scope={{ projectId: 'p1' }} status="pending" />
      </>,
    )
    await connect(
      makeStore(
        [proj('p1', { name: 'beta' }), proj('p2', { name: 'Alpha' }), proj('p3', { name: 'Old', closedAt: NOW })],
        [task({ id: 'x', title: 'second', projectId: 'p1', order: 2 }), task({ id: 'y', title: 'first', projectId: 'p1', order: 1 })],
      ),
    )
    expect(screen.getByTestId('projects')).toHaveTextContent('Alpha,beta|Old')
    expect(screen.getByTestId('lane')).toHaveTextContent('first,second')
  })

  it('shows only the last 7 days of Done unless asked for older', async () => {
    function Done({ older }: { older: boolean }) {
      return <p data-testid={`done-${older}`}>{useLane('general', 'done', { showOlder: older }).map((t) => t.id).join(',')}</p>
    }
    render(
      <>
        <Done older={false} />
        <Done older />
      </>,
    )
    await connect(makeStore([], [task({ id: 'new', status: 'done', doneAt: NOW - DAY }), task({ id: 'old', status: 'done', doneAt: NOW - 9 * DAY })]))
    expect(screen.getByTestId('done-false')).toHaveTextContent('new')
    expect(screen.getByTestId('done-false')).not.toHaveTextContent('old')
    expect(screen.getByTestId('done-true')).toHaveTextContent('new,old')
  })

  it('counts exactly what the shared selectors count', async () => {
    const data = makeStore(
      [proj('p1'), proj('p2', { closedAt: NOW })],
      [
        task({ projectId: 'p1', status: 'progress' }),
        task({ projectId: 'p1', status: 'waiting' }),
        task({ projectId: 'p1', status: 'done', doneAt: NOW - DAY }),
        task({ projectId: 'p1', status: 'done', doneAt: NOW - 20 * DAY }),
        task({ projectId: 'p2', status: 'waiting' }),
        task({ status: 'pending' }),
        task({ status: 'done', doneAt: NOW - 2 * DAY }),
      ],
    )
    const seen: Record<string, Record<Status, number>> = {}
    function Counts() {
      const p1 = useCounts({ projectId: 'p1' })
      const p2 = useCounts({ projectId: 'p2' })
      const general = useCounts('general')
      const all = useCounts('all')
      useEffect(() => void Object.assign(seen, { p1, p2, general, all }))
      return null
    }
    render(<Counts />)
    await connect(data)
    expect(seen.p1).toEqual(statusCounts(data, { projectId: 'p1' }, NOW))
    expect(seen.p2).toEqual(statusCounts(data, { projectId: 'p2' }, NOW))
    expect(seen.general).toEqual(statusCounts(data, 'general', NOW))
    expect(seen.all).toEqual(statusCounts(data, 'all', NOW))
    expect(seen.all.waiting).toBe(1)
  })

  it('keeps counts in step with changes, including a task changing lane', async () => {
    const a = task({ id: 'a', projectId: 'p1', status: 'pending' })
    let counts: Record<Status, number> | undefined
    function Counts() {
      const current = useCounts({ projectId: 'p1' })
      useEffect(() => void (counts = current))
      return null
    }
    render(<Counts />)
    await connect(makeStore([proj('p1')], [a]))
    expect(counts?.pending).toBe(1)
    await message('changes', changes(2, [{ ...a, status: 'waiting', rev: 2 }]))
    expect(counts).toMatchObject({ pending: 0, waiting: 1 })
  })

  it('changes only the lane that changed: other lanes and records keep their identity', async () => {
    const a = task({ id: 'a', projectId: 'p1', status: 'pending' })
    const b = task({ id: 'b', projectId: 'p1', status: 'progress' })
    const lanes: Record<string, readonly Task[]> = {}
    const records: Record<string, Task | undefined> = {}
    function Probe() {
      const pending = useLane({ projectId: 'p1' }, 'pending')
      const progress = useLane({ projectId: 'p1' }, 'progress')
      const b = useTask('b')
      useEffect(() => {
        lanes.pending = pending
        lanes.progress = progress
        records.b = b
      })
      return null
    }
    render(<Probe />)
    await connect(makeStore([proj('p1')], [a, b]))
    const before = { progress: lanes.progress, b: records.b, pending: lanes.pending }
    await message('changes', changes(2, [{ ...a, title: 'Renamed', rev: 2 }]))
    expect(lanes.pending).not.toBe(before.pending)
    expect(lanes.pending[0].title).toBe('Renamed')
    expect(lanes.progress).toBe(before.progress)
    expect(records.b).toBe(before.b)
  })

  it('does not re-render a task that a refetch found unchanged', async () => {
    const a = task({ id: 'a' })
    const seen: (Task | undefined)[] = []
    function Probe() {
      seen.push(useTask('a'))
      return null
    }
    render(<Probe />)
    await connect(makeStore([], [a]))
    const first = seen[seen.length - 1]
    await act(async () => {
      window.dispatchEvent(new Event('focus'))
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(seen[seen.length - 1]).toBe(first)
  })

  it('finds a project by id', async () => {
    let found: Project | undefined
    function Probe() {
      const project = useProject('p1')
      useEffect(() => void (found = project))
      return null
    }
    render(<Probe />)
    await connect(makeStore([proj('p1', { name: 'Site' })], []))
    expect(found?.name).toBe('Site')
  })
})

describe('what the cache does not touch', () => {
  it('never reads or writes localStorage (BUG-007)', async () => {
    const get = vi.spyOn(Storage.prototype, 'getItem')
    const set = vi.spyOn(Storage.prototype, 'setItem')
    await connect(makeStore([], [task({ id: 'a' })]))
    await act(async () => void (await send({ type: 'task.move', payload: { id: 'a', status: 'progress' }, expect: { status: 'pending' } })))
    expect(get).not.toHaveBeenCalled()
    expect(set).not.toHaveBeenCalled()
    expect(server.calls.some((c) => c.url === '/api/data')).toBe(false)
  })
})

describe('T16.18 Claude sessions live in the cache', () => {
  const session = (id: string, over: Partial<ClaudeSession> = {}): ClaudeSession => ({
    id,
    claudeSessionId: `c-${id}`,
    accountId: 'system',
    owner: { kind: 'general' },
    cwd: 'C:/fixtures/talk',
    title: `Session ${id}`,
    view: 'chat',
    permissionMode: 'default',
    state: 'idle',
    createdAt: NOW,
    updatedAt: NOW,
    rev: 1,
    ...over,
  })
  const withSessions = (sessions: ClaudeSession[], tasks: Task[] = []): Store => ({ ...makeStore([], tasks), sessions })
  const sessionChange = (rev: number, sessions: ClaudeSession[], deleted: string[] = []) => ({
    ...changes(rev),
    sessions,
    deleted: { projects: [], tasks: [], sessions: deleted },
  })

  function Reader({ id }: { id: string }) {
    const found = useSession(id)
    return <p data-testid={`session-${id}`}>{found ? `${found.title} / ${found.state} (rev ${found.rev})` : 'gone'}</p>
  }

  it('sessions load from state and follow change events (AC 1, AC 2)', async () => {
    const a = session('a')
    const b = session('b')
    const seen: (readonly ClaudeSession[])[] = []
    function List() {
      seen.push(useSessions())
      return null
    }
    render(
      <>
        <Reader id="a" />
        <List />
      </>,
    )
    await connect(withSessions([a, b]))
    expect(screen.getByTestId('session-a')).toHaveTextContent('Session a / idle (rev 1)')
    expect(seen[seen.length - 1].map((s) => s.id)).toEqual(['a', 'b'])

    await message('changes', sessionChange(2, [{ ...a, title: 'Renamed', state: 'working', rev: 2 }]))
    expect(screen.getByTestId('session-a')).toHaveTextContent('Renamed / working (rev 2)')
    expect(seen[seen.length - 1].map((s) => s.title)).toEqual(['Renamed', 'Session b'])
  })

  it('a command result and a conflict carry sessions into the cache', async () => {
    const a = session('a')
    render(<Reader id="a" />)
    await connect(withSessions([a]))
    server.commands = () => ({ body: { rev: 2, changed: [], projects: [], sessions: [{ ...a, title: 'From reply', rev: 2 }], fields: {} } satisfies CommandResult })
    await act(async () => void (await send({ type: 'session.patch', payload: { id: 'a', set: { title: 'From reply' } }, expect: { title: 'Session a' } })))
    expect(screen.getByTestId('session-a')).toHaveTextContent('From reply / idle (rev 2)')

    server.commands = () => ({ status: 409, body: { current: [], sessions: [{ ...a, title: 'Theirs', rev: 3 }] } satisfies CommandConflict })
    await act(async () => void (await send({ type: 'session.patch', payload: { id: 'a', set: { title: 'Mine' } }, expect: { title: 'From reply' } })))
    expect(screen.getByTestId('session-a')).toHaveTextContent('Theirs / idle (rev 3)')
    // The conflict carried the record, so the cache did not need to fetch the state again.
    expect(stateCalls()).toBe(1)
  })

  it('deleted sessions leave the cache, in an event and in the delete command reply (AC 3)', async () => {
    const a = session('a')
    const b = session('b')
    render(
      <>
        <Reader id="a" />
        <Reader id="b" />
      </>,
    )
    await connect(withSessions([a, b]))
    await message('changes', sessionChange(2, [], ['a']))
    expect(screen.getByTestId('session-a')).toHaveTextContent('gone')
    expect(screen.getByTestId('session-b')).toHaveTextContent('Session b')

    server.commands = () => ({ body: { rev: 3, changed: [], projects: [], sessions: [], fields: {} } satisfies CommandResult })
    await act(async () => void (await send({ type: 'session.delete', payload: { id: 'b' }, expect: { rev: 1 } })))
    expect(screen.getByTestId('session-b')).toHaveTextContent('gone')
  })

  it('old revs are ignored for sessions (AC 4, negative)', async () => {
    const a = session('a', { rev: 5 })
    render(<Reader id="a" />)
    server.rev = 5
    await connect(withSessions([a]))
    await message('changes', sessionChange(5, [{ ...a, title: 'Same event rev', rev: 6 }], ['a']))
    await message('changes', sessionChange(4, [{ ...a, title: 'Older', rev: 6 }]))
    expect(screen.getByTestId('session-a')).toHaveTextContent('Session a / idle (rev 5)')
    // A newer event whose record is not newer than ours changes nothing either.
    await message('changes', sessionChange(6, [{ ...a, title: 'Stale record', rev: 4 }]))
    expect(screen.getByTestId('session-a')).toHaveTextContent('Session a / idle (rev 5)')
  })

  it('settleSession adds a new record; an older rev never replaces a newer one (T16.05 AC 1a)', async () => {
    const a = session('a', { rev: 3 })
    render(
      <>
        <Reader id="a" />
        <Reader id="b" />
      </>,
    )
    await connect(withSessions([a]))
    expect(screen.getByTestId('session-b')).toHaveTextContent('gone')
    // The create reply arrives before the change event: the page can read the record at once.
    act(() => cache.settleSession(session('b', { rev: 1 })))
    expect(screen.getByTestId('session-b')).toHaveTextContent('Session b / idle (rev 1)')
    expect(cache.sessions().map((s) => s.id)).toEqual(['a', 'b'])
    // The change event came first and carries a newer record: the late reply does not replace it, and nobody is told.
    await message('changes', sessionChange(2, [{ ...a, title: 'Newer', rev: 4 }]))
    const before = cache.sessions()
    act(() => cache.settleSession({ ...a, title: 'Older', rev: 3 }))
    act(() => cache.settleSession({ ...a, title: 'Older still', rev: 2 }))
    expect(screen.getByTestId('session-a')).toHaveTextContent('Newer / idle (rev 4)')
    expect(cache.sessions()).toBe(before)
  })

  it('a reload with sessions added and removed swaps them, and keeps the object of one that did not change', async () => {
    const a = session('a')
    const b = session('b')
    const seen: (ClaudeSession | undefined)[] = []
    function Probe() {
      seen.push(useSession('a'))
      return null
    }
    render(
      <>
        <Probe />
        <Reader id="b" />
      </>,
    )
    await connect(withSessions([a, b]))
    const first = seen[seen.length - 1]
    server.data = withSessions([a, session('c')])
    await message('reload', {})
    await settle()
    expect(screen.getByTestId('session-b')).toHaveTextContent('gone')
    expect(seen[seen.length - 1]).toBe(first)
    expect(cache.session('c')).toMatchObject({ id: 'c' })
  })

  it('a session change does not re-render lane readers, and a task change does not re-render the session list (AC 2, R-Q-4, negative)', async () => {
    const a = task({ id: 'a', status: 'pending' })
    const s = session('s')
    const renders: Record<'lane' | 'task' | 'session' | 'list', number[]> = { lane: [], task: [], session: [], list: [] }
    const count = (k: keyof typeof renders) => renders[k].length
    const lists: (readonly ClaudeSession[])[] = []
    function LaneProbe() {
      useLane('general', 'pending')
      renders.lane.push(1)
      return null
    }
    function TaskProbe() {
      useTask('a')
      renders.task.push(1)
      return null
    }
    function SessionProbe() {
      useSession('s')
      renders.session.push(1)
      return null
    }
    function ListProbe() {
      lists.push(useSessions())
      renders.list.push(1)
      return null
    }
    render(
      <>
        <LaneProbe />
        <TaskProbe />
        <SessionProbe />
        <ListProbe />
      </>,
    )
    await connect(withSessions([s], [a]))
    const base = { lane: count('lane'), task: count('task'), session: count('session'), list: count('list') }

    await message('changes', sessionChange(2, [{ ...s, title: 'New title', rev: 2 }]))
    expect(count('lane')).toBe(base.lane)
    expect(count('task')).toBe(base.task)
    expect(count('session')).toBe(base.session + 1)
    expect(count('list')).toBe(base.list + 1)

    const after = { session: count('session'), list: count('list') }
    const list = lists[lists.length - 1]
    await message('changes', changes(3, [{ ...a, title: 'Changed', rev: 2 }]))
    expect(count('session')).toBe(after.session)
    expect(count('list')).toBe(after.list)
    expect(lists[lists.length - 1]).toBe(list)
  })

  it('T16.20 a session change with no field change keeps the fields object, so field readers do not re-render (BUG-101)', async () => {
    const s = session('s')
    const seen: object[] = []
    function FieldsProbe() {
      seen.push(useFields())
      return null
    }
    render(<FieldsProbe />)
    await connect(withSessions([s]))
    const before = seen.length
    const fields = seen[seen.length - 1]

    await message('changes', sessionChange(2, [{ ...s, title: 'Renamed', rev: 2 }]))
    expect(seen.length).toBe(before)
    expect(cache.fields()).toBe(fields)

    // A real field change still goes through.
    await message('changes', { ...changes(3), fields: { settings: { openIn: 'browser' } } })
    expect(seen.length).toBe(before + 1)
    expect(cache.fields()).toMatchObject({ settings: { openIn: 'browser' } })
  })

  it('tasks keep working when an event has no sessions at all (AC 6, negative)', async () => {
    const a = task({ id: 'a', title: 'Old' })
    render(<Title id="a" />)
    await connect(makeStore([], [a]))
    await message('changes', changes(2, [{ ...a, title: 'New', rev: 2 }]))
    expect(screen.getByTestId('title-a')).toHaveTextContent('New (rev 2)')
    expect(cache.sessions()).toEqual([])
  })
})
