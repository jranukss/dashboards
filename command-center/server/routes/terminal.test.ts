import { createServer, request } from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WebSocket } from 'ws'
import type { ClientOptions } from 'ws'
import type { OpenResult, PtyManager } from '../claude/pty/manager.ts'
import { guardUpgrades, WS_TOKEN_HEADER } from '../http/wsGuard.ts'
import { CLOSE_EXIT, CLOSE_REFUSED, INPUT_CAP, TERMINAL_PATH, terminalRoute } from './terminal.ts'

const TOKEN = 'ab'.repeat(32)

/** A manager with one session, `s1`, whose terminal is a few arrays. */
function fakeManager(opened: OpenResult = { ok: true }) {
  const live = new Set<(data: string) => void>()
  const exits = new Set<(code: number) => void>()
  const state = { running: false, buffer: '' }
  const written: string[] = []
  const resized: [number, number][] = []
  const open = vi.fn(async (_id: string, cols: number, rows: number) => {
    if (opened.ok) {
      state.running = true
      resized.push([cols, rows])
    }
    return opened
  })
  const manager: PtyManager = {
    known: (id) => id === 's1',
    open,
    write: (_id, data) => (state.running ? (written.push(data), true) : false),
    resize: (_id, cols, rows) => (state.running ? (resized.push([cols, rows]), true) : false),
    close: async () => {},
    closeAll: async () => {},
    isOpen: () => state.running,
    follow: () => false,
    onData: (_id, listener) => (state.running ? (live.add(listener), () => void live.delete(listener)) : undefined),
    onExit: (_id, listener) => (state.running ? (exits.add(listener), () => void exits.delete(listener)) : undefined),
    attach: (_id, listener) => (state.running ? (live.add(listener), { buffer: state.buffer, detach: () => void live.delete(listener) }) : undefined),
  }
  return {
    manager,
    open,
    written,
    resized,
    state,
    print: (data: string) => live.forEach((listener) => listener(data)),
    exit: (code: number) => exits.forEach((listener) => listener(code)),
    attachedCount: () => live.size,
  }
}

const servers: Server[] = []
const sockets: WebSocket[] = []
afterEach(() => {
  for (const ws of sockets.splice(0)) ws.terminate()
  for (const server of servers.splice(0)) {
    server.closeAllConnections()
    server.close()
  }
})

async function listening(manager: PtyManager, view: { current?: 'chat' | 'terminal' } = { current: 'terminal' }, settled: (id: string) => Promise<void> = () => Promise.resolve()) {
  const server = createServer((_req, res) => res.end())
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  guardUpgrades(server, () => ({ port, token: TOKEN }), { [TERMINAL_PATH]: terminalRoute(Promise.resolve(manager), Promise.resolve({ viewOf: (id) => (id === 's1' ? view.current : undefined), settled })) })
  return port
}

/** The status the server answers an upgrade request with: 101 when the socket opened. */
function attempt(port: number, headers: Record<string, string> | [string, string][], pathAndQuery = `${TERMINAL_PATH}s1`): Promise<number> {
  return new Promise((resolve, reject) => {
    const base = { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==' }
    // A list of pairs is sent as a flat list, so one header can be sent twice.
    const sent = Array.isArray(headers) ? [...Object.entries(base), ...headers].flat() : { ...base, ...headers }
    const req = request({ host: '127.0.0.1', port, path: pathAndQuery, headers: sent })
    req.on('upgrade', (res, socket) => {
      socket.destroy()
      resolve(res.statusCode ?? 0)
    })
    req.on('response', (res) => {
      res.resume()
      resolve(res.statusCode ?? 0)
    })
    req.on('error', reject)
    req.end()
  })
}

/** A client with the token, the way a Node client such as a test or a QA script connects. */
function connect(port: number, options: ClientOptions = {}, id = 's1') {
  const ws = new WebSocket(`ws://127.0.0.1:${port}${TERMINAL_PATH}${id}`, { headers: { [WS_TOKEN_HEADER]: TOKEN }, ...options })
  sockets.push(ws)
  const frames: string[] = []
  const closed = new Promise<{ code: number; reason: string }>((resolve) => ws.on('close', (code, reason) => resolve({ code, reason: reason.toString() })))
  ws.on('message', (data) => frames.push(data.toString()))
  const opened = new Promise<void>((resolve, reject) => {
    ws.once('open', resolve)
    ws.once('error', reject)
  })
  opened.catch(() => {}) // a test that ends while connecting terminates the socket
  return { ws, frames, closed, opened, send: (frame: unknown) => ws.send(JSON.stringify(frame)) }
}

describe('terminal WebSocket route', () => {
  it('T17.01 upgrade refused for a foreign origin, a bad host and an unknown session; nothing starts (AC 6)', async () => {
    const fake = fakeManager()
    const port = await listening(fake.manager)
    expect(await attempt(port, { Origin: 'http://evil.example' })).toBe(403)
    expect(await attempt(port, { Origin: 'http://evil.example', [WS_TOKEN_HEADER]: TOKEN })).toBe(403)
    expect(await attempt(port, { Host: 'evil.example', Origin: `http://127.0.0.1:${port}` })).toBe(403)
    expect(await attempt(port, { Host: 'evil.example', [WS_TOKEN_HEADER]: TOKEN })).toBe(403)
    expect(await attempt(port, { [WS_TOKEN_HEADER]: TOKEN }, `${TERMINAL_PATH}nope`)).toBe(404)
    expect(await attempt(port, { [WS_TOKEN_HEADER]: TOKEN }, TERMINAL_PATH)).toBe(404)
    expect(await attempt(port, { [WS_TOKEN_HEADER]: TOKEN }, `${TERMINAL_PATH}s1/extra`)).toBe(404)
    // Refused before the guard sees an id: no session is even looked up for these.
    expect(fake.open).not.toHaveBeenCalled()
    expect(fake.state.running).toBe(false)
  })

  it('T17.01 the window’s own page connects with no token; a local client needs the header; a query token or a repeated header is refused (AC 6a)', async () => {
    const port = await listening(fakeManager().manager)
    expect(await attempt(port, { Origin: `http://127.0.0.1:${port}` })).toBe(101)
    expect(await attempt(port, { [WS_TOKEN_HEADER]: TOKEN })).toBe(101)
    expect(await attempt(port, {})).toBe(403)
    expect(await attempt(port, { [WS_TOKEN_HEADER]: 'f'.repeat(64) })).toBe(403)
    expect(await attempt(port, {}, `${TERMINAL_PATH}s1?token=${TOKEN}`)).toBe(403)
    expect(await attempt(port, [[WS_TOKEN_HEADER, TOKEN], [WS_TOKEN_HEADER, TOKEN]])).toBe(403)
    expect(await attempt(port, [[WS_TOKEN_HEADER, TOKEN], ['X-CC-Host-Token', 'f'.repeat(64)]])).toBe(403)
  })

  it('T17.01 an upgrade is refused with 503 when the store never opened', async () => {
    const server = createServer((_req, res) => res.end())
    servers.push(server)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as AddressInfo
    const failing = Promise.reject(new Error('no store'))
    failing.catch(() => {})
    guardUpgrades(server, () => ({ port, token: TOKEN }), { [TERMINAL_PATH]: terminalRoute(failing, failing) })
    expect(await attempt(port, { [WS_TOKEN_HEADER]: TOKEN })).toBe(503)
  })

  it('T17.09 open while the session is in the chat view is refused and starts nothing (BUG-133)', async () => {
    const fake = fakeManager()
    const view: { current?: 'chat' | 'terminal' } = { current: 'chat' }
    const c = connect(await listening(fake.manager, view))
    await c.opened
    c.send({ t: 'open' })
    expect((await c.closed).code).toBe(CLOSE_REFUSED)
    expect(fake.open).not.toHaveBeenCalled()
    expect(fake.state.running).toBe(false)
  })

  it('T17.09 open waits for the switches of the session to settle, then follows the view they left (BUG-133)', async () => {
    const fake = fakeManager()
    const view: { current?: 'chat' | 'terminal' } = { current: 'terminal' }
    let settle = () => {}
    const switching = new Promise<void>((resolve) => (settle = resolve))
    const c = connect(await listening(fake.manager, view, () => switching))
    await c.opened
    c.send({ t: 'open' })
    await new Promise((resolve) => setTimeout(resolve, 50))
    // The switch back to the chat is still running: the socket has not started anything yet.
    expect(fake.open).not.toHaveBeenCalled()
    view.current = 'chat'
    settle()
    expect((await c.closed).code).toBe(CLOSE_REFUSED)
    expect(fake.open).not.toHaveBeenCalled()
  })

  it('T17.01 open starts the terminal and its output reaches the client; input and resize reach the terminal', async () => {
    const fake = fakeManager()
    const c = connect(await listening(fake.manager))
    await c.opened
    c.send({ t: 'open', cols: 100, rows: 30 })
    await vi.waitFor(() => expect(fake.attachedCount()).toBe(1))
    fake.print('banner\r\n> ')
    c.send({ t: 'in', d: 'hello\r' })
    c.send({ t: 'resize', cols: 120, rows: 40 })
    await vi.waitFor(() => expect(fake.resized).toEqual([[100, 30], [120, 40]]))
    expect(fake.written).toEqual(['hello\r'])
    expect(c.frames).toEqual(['banner\r\n> '])
    expect(fake.open).toHaveBeenCalledWith('s1', 100, 30)
  })

  it('T17.01 open with no size starts at 80 x 24', async () => {
    const fake = fakeManager()
    const c = connect(await listening(fake.manager))
    await c.opened
    c.send({ t: 'open' })
    await vi.waitFor(() => expect(fake.open).toHaveBeenCalledWith('s1', 80, 24))
  })

  it('T17.01 keystrokes sent right after open wait for the terminal to start', async () => {
    const fake = fakeManager()
    const c = connect(await listening(fake.manager))
    await c.opened
    c.send({ t: 'open' })
    c.send({ t: 'in', d: 'first\r' })
    await vi.waitFor(() => expect(fake.written).toEqual(['first\r']))
  })

  it('T17.01 a client that connects to a running terminal gets the buffer first, then live data (AC 4)', async () => {
    const fake = fakeManager()
    fake.state.running = true
    fake.state.buffer = 'while you were away\r\n'
    const c = connect(await listening(fake.manager))
    await vi.waitFor(() => expect(c.frames).toEqual(['while you were away\r\n']))
    fake.print('live\r\n')
    await vi.waitFor(() => expect(c.frames).toEqual(['while you were away\r\n', 'live\r\n']))
  })

  it('T17.01 a client that connects to a stopped terminal gets nothing and no process starts', async () => {
    const fake = fakeManager()
    const c = connect(await listening(fake.manager))
    await c.opened
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(c.frames).toEqual([])
    expect(fake.open).not.toHaveBeenCalled()
  })

  it('T17.01 two clients on one terminal both get its output; closing one leaves the other attached', async () => {
    const fake = fakeManager()
    fake.state.running = true
    const port = await listening(fake.manager)
    const a = connect(port)
    const b = connect(port)
    await Promise.all([a.opened, b.opened])
    await vi.waitFor(() => expect(fake.attachedCount()).toBe(2))
    fake.print('both')
    await vi.waitFor(() => expect([a.frames, b.frames]).toEqual([['both'], ['both']]))
    a.ws.close()
    await a.closed
    await vi.waitFor(() => expect(fake.attachedCount()).toBe(1))
    fake.print('one')
    await vi.waitFor(() => expect(b.frames).toEqual(['both', 'one']))
  })

  it('T17.01 a refused open closes the socket with 4001 and the reason (AC 5)', async () => {
    const reason = 'This session is already open in the chat'
    const fake = fakeManager({ ok: false, status: 409, error: reason })
    const c = connect(await listening(fake.manager))
    await c.opened
    c.send({ t: 'open' })
    expect(await c.closed).toEqual({ code: CLOSE_REFUSED, reason })
  })

  it('T15.13 an archived project session closes the socket with 4001 and C-SES-11; no terminal starts (BUG-093 AC 4)', async () => {
    const reason = 'This project is archived. Unarchive it to continue.'
    const fake = fakeManager({ ok: false, status: 409, error: reason })
    const c = connect(await listening(fake.manager))
    await c.opened
    c.send({ t: 'open' })
    expect(await c.closed).toEqual({ code: CLOSE_REFUSED, reason })
    expect(fake.state.running).toBe(false)
  })

  it('T17.01 the terminal ending closes every client with 4000 and the exit code', async () => {
    const fake = fakeManager()
    fake.state.running = true
    const c = connect(await listening(fake.manager))
    await c.opened
    await vi.waitFor(() => expect(fake.attachedCount()).toBe(1))
    fake.exit(3)
    expect(await c.closed).toEqual({ code: CLOSE_EXIT, reason: 'exit:3' })
  })

  it('T17.01 input over 64 KB closes the socket with 1009 and writes nothing; 64 KB exactly goes through', async () => {
    const fake = fakeManager()
    fake.state.running = true
    const c = connect(await listening(fake.manager))
    await c.opened
    c.send({ t: 'in', d: 'a'.repeat(INPUT_CAP) })
    await vi.waitFor(() => expect(fake.written).toHaveLength(1))
    expect(fake.written[0]).toHaveLength(INPUT_CAP)
    c.send({ t: 'in', d: 'a'.repeat(INPUT_CAP + 1) })
    expect(await c.closed).toMatchObject({ code: 1009 })
    expect(fake.written).toHaveLength(1)
  })

  it('T17.05 the input cap counts UTF-8 bytes: 90,000 bytes of 3-byte characters close 1009; 60,000 ASCII characters pass', async () => {
    const fake = fakeManager()
    fake.state.running = true
    const c = connect(await listening(fake.manager))
    await c.opened
    c.send({ t: 'in', d: 'a'.repeat(60_000) })
    await vi.waitFor(() => expect(fake.written).toHaveLength(1))
    c.send({ t: 'in', d: '€'.repeat(30_000) })
    expect(await c.closed).toMatchObject({ code: 1009, reason: 'Input is limited to 64 KB' })
    expect(fake.written).toHaveLength(1)
  })

  it.each([
    ['not JSON', 'hello'],
    ['an unknown frame', JSON.stringify({ t: 'run', d: 'x' })],
    ['an input frame with no text', JSON.stringify({ t: 'in', d: 5 })],
    ['a resize to zero columns', JSON.stringify({ t: 'resize', cols: 0, rows: 10 })],
    ['a resize that is not a number', JSON.stringify({ t: 'resize', cols: '80', rows: 10 })],
    ['a resize past 1000', JSON.stringify({ t: 'resize', cols: 1001, rows: 10 })],
    ['an open with a bad size', JSON.stringify({ t: 'open', cols: 1.5 })],
    ['null', 'null'],
  ])('T17.01 %s closes the socket with 1008 and touches nothing', async (_name, text) => {
    const fake = fakeManager()
    fake.state.running = true
    const c = connect(await listening(fake.manager))
    await c.opened
    c.ws.send(text)
    expect(await c.closed).toMatchObject({ code: 1008 })
    expect(fake.written).toEqual([])
    expect(fake.resized).toEqual([])
    expect(fake.open).not.toHaveBeenCalled()
  })

  it('T17.01 a binary frame closes the socket with 1003', async () => {
    const fake = fakeManager()
    const c = connect(await listening(fake.manager))
    await c.opened
    c.ws.send(Buffer.from([1, 2, 3]))
    expect(await c.closed).toMatchObject({ code: 1003 })
  })
})
