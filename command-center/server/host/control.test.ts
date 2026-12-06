import { execFile } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { createConnection, createServer } from 'node:net'
import type { Server, Socket } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { askHello, askQuitStop, askStop, controlPath, newToken, ProbeError, PROTOCOL, readToken, startControl, TOKEN_FILE, writeToken } from './control.ts'
import type { ControlHandlers, ControlStart, Hello } from './control.ts'
import { logHost, startLine } from './hostLog.ts'

const run = promisify(execFile)
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const dirs: string[] = []
const closers: Array<() => Promise<void>> = []
afterEach(async () => {
  for (const close of closers.splice(0)) await close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function folder() {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'cc-control-'))
  dirs.push(dir)
  return dir
}

function pipeFor(label: string) {
  const dir = folder()
  return controlPath(dir, { CC_HOST_PIPE: `test-${process.pid}-${label}-${path.basename(dir)}` })
}

const hello: Hello = { version: '1.2.3', protocol: PROTOCOL, pid: process.pid, startedAt: 1_700_000_000_000, port: 4321 }
const handlers = (over: Partial<ControlHandlers> = {}): ControlHandlers => ({ hello: () => hello, stop: () => {}, stopAndQuit: async () => ({ ok: true, survivors: [] }), ...over })

/** Starts the pipe and registers it for cleanup; fails the test when something else owns it. */
async function own(pipe: string, over: Partial<ControlHandlers> = {}) {
  const started: ControlStart = await startControl(pipe, handlers(over))
  if (!started.listening) throw new Error('the pipe was taken')
  closers.push(started.close)
  return started
}

/** A pipe that accepts connections and never answers: "can't tell". */
function silentOn(pipe: string): Promise<Server> {
  const sockets: Socket[] = []
  const server = createServer((socket) => {
    sockets.push(socket)
    socket.on('error', () => {})
  })
  return new Promise((resolve) =>
    server.listen(pipe, () => {
      closers.push(() => new Promise((done) => (sockets.forEach((s) => s.destroy()), server.close(() => done()))))
      resolve(server)
    }),
  )
}

describe('control pipe', () => {
  it('hello reports version, protocol, pid, startedAt and port', async () => {
    const pipe = pipeFor('hello')
    await own(pipe)
    expect(await askHello(pipe)).toEqual({ version: '1.2.3', protocol: PROTOCOL, pid: process.pid, startedAt: 1_700_000_000_000, port: 4321 })
  })

  it('answers an unknown command or bad JSON with an error and keeps listening', async () => {
    const pipe = pipeFor('errors')
    await own(pipe)
    const lines = await new Promise<string[]>((resolve) => {
      const socket = createConnection(pipe)
      socket.setEncoding('utf8')
      let received = ''
      socket.on('connect', () => socket.write('{"cmd":"nope"}\nnope\n'))
      socket.on('data', (chunk: string) => {
        received += chunk
        if (received.split('\n').length > 2) {
          socket.destroy()
          resolve(received.trim().split('\n'))
        }
      })
    })
    expect(lines.map((l) => JSON.parse(l))).toEqual([{ error: 'Unknown command' }, { error: 'Not JSON' }])
    expect((await askHello(pipe)).port).toBe(4321)
  })

  it('stop answers ok, then calls the stop handler', async () => {
    const pipe = pipeFor('stop')
    const stop = vi.fn()
    await own(pipe, { stop })
    expect(stop).not.toHaveBeenCalled()
    await askStop(pipe)
    await vi.waitFor(() => expect(stop).toHaveBeenCalledTimes(1))
  })

  it('T20.06 stop with quitting answers the report once the sessions are stopped, then calls the stop handler (AC 1, AC 4a)', async () => {
    const pipe = pipeFor('quit')
    let finish!: () => void
    const stopAndQuit = vi.fn(() => new Promise<{ ok: boolean; survivors: number[] }>((resolve) => (finish = () => resolve({ ok: false, survivors: [4242] }))))
    const stop = vi.fn()
    await own(pipe, { stop, stopAndQuit })
    const answer = askQuitStop(pipe, 5000)
    await vi.waitFor(() => expect(stopAndQuit).toHaveBeenCalledTimes(1))
    // Nothing is answered, and the helper is not told to end, while the sessions are still being stopped.
    expect(stop).not.toHaveBeenCalled()
    finish()
    expect(await answer).toEqual({ ok: false, survivors: [4242] })
    await vi.waitFor(() => expect(stop).toHaveBeenCalledTimes(1))
  })

  it('T20.06 a plain stop does not ask for the report, and a stop that fails reports not ok', async () => {
    const pipe = pipeFor('quit-plain')
    const stopAndQuit = vi.fn().mockRejectedValue(new Error('boom'))
    await own(pipe, { stopAndQuit })
    await askStop(pipe)
    expect(stopAndQuit).not.toHaveBeenCalled()
    expect(await askQuitStop(pipe, 5000)).toEqual({ ok: false, survivors: [] })
  })

  it('T20.06 askQuitStop rejects with cannot-tell when the helper answers plain ok (an older helper) and when it does not answer in time', async () => {
    const old = pipeFor('quit-old')
    const oldServer = createServer((socket) => socket.on('data', () => socket.write(JSON.stringify({ ok: true }) + String.fromCharCode(10))).on('error', () => {}))
    await new Promise<void>((resolve) => oldServer.listen(old, resolve))
    closers.push(() => new Promise((done) => oldServer.close(() => done())))
    await expect(askQuitStop(old, 1000)).rejects.toMatchObject({ kind: 'cannot-tell' })

    const silent = pipeFor('quit-silent')
    await silentOn(silent)
    await expect(askQuitStop(silent, 200)).rejects.toMatchObject({ kind: 'cannot-tell' })
  })

  it('close() ends a connection that is still open, so it cannot keep the helper from exiting', async () => {
    const pipe = pipeFor('close')
    const control = await own(pipe)
    const socket = createConnection(pipe)
    await new Promise((resolve) => socket.once('connect', resolve))
    const ended = new Promise((resolve) => socket.once('close', resolve))
    await control.close()
    await ended
  })

  it('answers "starting" until the helper is ready', async () => {
    const pipe = pipeFor('starting')
    await own(pipe, { hello: () => undefined })
    await expect(askHello(pipe)).rejects.toMatchObject({ kind: 'starting' })
  })

  it('rejects with "absent" when nothing listens', async () => {
    await expect(askHello(pipeFor('none'), 500)).rejects.toMatchObject({ kind: 'absent' })
  })

  it('T20.03 hello carries no token: it is a file in the data folder that only the user can read (AC 8, CR20.01-02)', async () => {
    expect(newToken()).toMatch(/^[0-9a-f]{64}$/)
    const first = newToken()
    expect(newToken()).not.toBe(first)

    const dir = folder()
    const token = newToken()
    const pipe = pipeFor('token')
    await own(pipe)
    expect(await askHello(pipe)).not.toHaveProperty('token')
    expect(await readToken(dir)).toBeUndefined()
    await writeToken(dir, token)
    expect(await readToken(dir)).toBe(token)
    expect(readFileSync(path.join(dir, TOKEN_FILE), 'utf8')).toBe(token)
    // A new start replaces the token; the file never holds two.
    const second = newToken()
    await writeToken(dir, second)
    expect(await readToken(dir)).toBe(second)
    await logHost(dir, startLine({ ...hello, port: 4321 }))
    expect(readFileSync(path.join(dir, 'logs', 'host.log'), 'utf8')).not.toContain(second)
  })

  it.skipIf(process.platform === 'win32')('T20.03 the token file and the socket file are mode 0600 (AC 8, macOS)', async () => {
    const dir = folder()
    await writeToken(dir, newToken())
    expect(statSync(path.join(dir, TOKEN_FILE)).mode & 0o777).toBe(0o600)
    const sock = path.join(dir, 'host.sock')
    await own(sock)
    expect(statSync(sock).mode & 0o777).toBe(0o600)
  })
})

describe('singleton', () => {
  it('the first listener owns the pipe; a second exits on a live answer', async () => {
    const pipe = pipeFor('twice')
    await own(pipe)
    const second = await startControl(pipe, handlers({ hello: () => ({ ...hello, pid: 1 }) }))
    expect(second).toEqual({ listening: false, other: hello })
    // The owner still answers: the second one took nothing.
    expect((await askHello(pipe)).pid).toBe(process.pid)
  })

  it('a second helper meeting one that is still starting also leaves', async () => {
    const pipe = pipeFor('twice-starting')
    await own(pipe, { hello: () => undefined })
    expect(await startControl(pipe, handlers())).toEqual({ listening: false, other: undefined })
  })

  it('a probe timeout is not death: nothing is taken and the reason comes back', async () => {
    const pipe = pipeFor('silent')
    await silentOn(pipe)
    await expect(startControl(pipe, handlers(), { probe: (p) => askHello(p, 300) })).rejects.toThrow('The helper did not answer in time')
  })

  it('a taken pipe that nobody answers on is not stolen on Windows', async () => {
    const pipe = pipeFor('taken')
    await silentOn(pipe)
    const probe = vi.fn(() => Promise.reject(new ProbeError('absent', 'No helper is listening')))
    await expect(startControl(pipe, handlers(), { probe, platform: 'win32' })).rejects.toThrow('taken but nothing answers')
  })

  it.skipIf(process.platform === 'win32')('a socket file nobody listens on is stale: it is replaced', async () => {
    const dir = folder()
    const sock = path.join(dir, 'host.sock')
    // A listener that dies without cleaning up leaves its socket file behind.
    const script = `const s = require('net').createServer().listen(${JSON.stringify(sock)}, () => process.kill(process.pid, 'SIGKILL'))`
    await run(process.execPath, ['-e', script]).catch(() => undefined)
    expect(existsSync(sock)).toBe(true)
    const started = await startControl(sock, handlers())
    expect(started.listening).toBe(true)
    if (started.listening) closers.push(started.close)
    expect((await askHello(sock)).port).toBe(4321)
  })
})

/** A client that subscribes and collects the lines the helper writes. */
function subscriber(pipe: string) {
  const lines: unknown[] = []
  const socket = createConnection(pipe)
  socket.setEncoding('utf8')
  let pending = ''
  socket.on('error', () => {})
  socket.on('connect', () => socket.write('{"cmd":"subscribe"}\n'))
  socket.on('data', (chunk: string) => {
    pending += chunk
    let end: number
    while ((end = pending.indexOf('\n')) !== -1) {
      lines.push(JSON.parse(pending.slice(0, end)))
      pending = pending.slice(end + 1)
    }
  })
  closers.push(async () => void socket.destroy())
  return { lines, socket }
}

describe('T20.09 subscription', () => {
  it('protocol 2: subscribe gets the last attention message, then every push (AC 1, AC 2)', async () => {
    expect(PROTOCOL).toBe(2)
    const pipe = pipeFor('subscribe')
    const snapshot = { cmd: 'attention', waiting: 1, working: 2, notify: false }
    const control = await own(pipe, { attention: () => snapshot })
    const { lines } = subscriber(pipe)
    await vi.waitFor(() => expect(lines).toEqual([snapshot]))
    await control.push({ cmd: 'attention', waiting: 0, working: 2, notify: false })
    await vi.waitFor(() => expect(lines).toEqual([snapshot, { cmd: 'attention', waiting: 0, working: 2, notify: false }]))
  })

  it('a helper with no numbers yet answers nothing, and the first push reaches the subscriber', async () => {
    const pipe = pipeFor('subscribe-early')
    const control = await own(pipe, { attention: () => undefined })
    const { lines } = subscriber(pipe)
    await pause(150)
    expect(lines).toEqual([])
    await control.push({ cmd: 'attention', waiting: 0, working: 0, notify: false })
    await vi.waitFor(() => expect(lines).toHaveLength(1))
  })

  it('only a subscriber gets pushes: a hello client does not, and a push with none is a no-op', async () => {
    const pipe = pipeFor('subscribe-only')
    const control = await own(pipe)
    await control.push({ cmd: 'notify' })
    const { lines } = subscriber(pipe)
    await pause(150)
    await askHello(pipe)
    await control.push({ cmd: 'exiting', reason: 'idle' })
    await vi.waitFor(() => expect(lines).toEqual([{ cmd: 'exiting', reason: 'idle' }]))
  })

  it('exiting is written before the helper closes the pipe (AC 5)', async () => {
    const pipe = pipeFor('exiting')
    const control = await own(pipe)
    const { lines, socket } = subscriber(pipe)
    const closed = new Promise<void>((done) => socket.once('close', () => done()))
    await pause(150)
    await control.push({ cmd: 'exiting', reason: 'stop' })
    await control.close()
    await closed
    expect(lines).toEqual([{ cmd: 'exiting', reason: 'stop' }])
  })

  it('a subscriber does not keep the helper from closing (AC 8)', async () => {
    const pipe = pipeFor('subscribe-close')
    const control = await own(pipe)
    subscriber(pipe)
    await pause(150)
    await expect(Promise.race([control.close().then(() => 'closed'), pause(3000).then(() => 'stuck')])).resolves.toBe('closed')
  })
})

describe('controlPath', () => {
  it('is per user on Windows, with the CC_HOST_PIPE suffix when set', () => {
    const plain = controlPath('C:/data', {}, 'win32')
    expect(plain.startsWith(String.raw`\\.\pipe\command-center-host-`)).toBe(true)
    expect(plain).toMatch(/^[\\.A-Za-z0-9_-]+$/)
    expect(controlPath('C:/data', { CC_HOST_PIPE: 'qa run/1' }, 'win32')).toBe(`${plain}-qa_run_1`)
  })

  it('is a socket file in the given folder elsewhere', () => {
    expect(controlPath('/home/me/data', {}, 'darwin')).toBe(path.join('/home/me/data', 'host.sock'))
  })
})
