/**
 * The helper's control pipe (ADR-020, T14.02, T20.01): a per-user named pipe on Windows, a socket file in
 * the data folder elsewhere. The app asks it `hello` to learn the helper's port, and `stop` to end
 * it, and `subscribe` to be told what needs Juan's attention (server/host/attention.ts). One JSON object per line each way. Listening on the pipe is the singleton lock: a second helper finds
 * the pipe taken, asks the owner `hello` and exits when it answers. "Can't tell" (a timeout, a permission
 * error) is never treated as "not running": nothing is stolen then.
 */
import { randomBytes } from 'node:crypto'
import { chmod, readFile, unlink, writeFile } from 'node:fs/promises'
import { createConnection, createServer } from 'node:net'
import type { Server, Socket } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import type { QuitReport } from './quitStop.ts'

/** 2 (T20.09): `subscribe`, and the `attention`, `notify` and `exiting` pushes. */
export const PROTOCOL = 2

export interface Hello {
  version: string
  protocol: number
  pid: number
  startedAt: number
  port: number
}

/**
 * A new WebSocket token: 32 random bytes as hex, one per helper start, never logged. It is the guard's secret for clients with no
 * Origin. It is not in `hello`: a Windows pipe's default access list lets every local account open it (CR20.01-02, T20.03), so the
 * helper writes it to `TOKEN_FILE` in the data folder, which is the user's own.
 */
export const newToken = (): string => randomBytes(32).toString('hex')

export const TOKEN_FILE = 'helper.token'

/** Writes the token for this helper start, readable by the user only. */
export async function writeToken(dataDir: string, token: string): Promise<void> {
  const file = path.join(dataDir, TOKEN_FILE)
  await writeFile(file, token, { mode: 0o600 })
  // `mode` only applies to a file that is created: an older token file keeps its own.
  if (process.platform !== 'win32') await chmod(file, 0o600)
}

/** The token of the helper that last started, or undefined when there is no file. */
export async function readToken(dataDir: string): Promise<string | undefined> {
  return readFile(path.join(dataDir, TOKEN_FILE), 'utf8').then(
    (text) => text.trim() || undefined,
    () => undefined,
  )
}

/** A line longer than this is not ours: the connection is dropped. */
const MAX_LINE = 4096
const PROBE_MS = 2000

/** Why a probe of the pipe failed. `absent`: nothing listens. `starting`: a helper answered but is not ready. `cannot-tell`: a timeout, a permission error or an answer that is not a hello. */
export type ProbeFailure = 'absent' | 'starting' | 'cannot-tell'

export class ProbeError extends Error {
  readonly kind: ProbeFailure
  constructor(kind: ProbeFailure, message: string) {
    super(message)
    this.kind = kind
  }
}

/**
 * Where the pipe lives. `CC_HOST_PIPE` adds a suffix, so a test or QA run never meets Juan's own
 * helper. `dir` is where the socket file goes on macOS and Linux.
 */
export function controlPath(dir: string, env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): string {
  if (platform !== 'win32') return path.join(dir, 'host.sock')
  const safe = (text: string) => text.replace(/[^A-Za-z0-9._-]/g, '_')
  const suffix = env.CC_HOST_PIPE ? `-${safe(env.CC_HOST_PIPE)}` : ''
  return String.raw`\\.\pipe\command-center-host-` + safe(os.userInfo().username) + suffix
}

export interface ControlHandlers {
  /** The hello, or undefined while the helper is still starting (the answer is then `{error: 'starting'}`). */
  hello(): Hello | undefined
  /** Ends the helper. Called after `{ok: true}` was written, or after the quit report (`stopAndQuit`) was. */
  stop(): void
  /** `stop` with `quitting: true` (T20.06): kills every Claude tree at once and reports which pids are still alive after the poll window. The helper ends after the report is written. */
  stopAndQuit(): Promise<QuitReport>
  /** The last `attention` message, sent to a client that subscribes; undefined while the helper has none yet (the first push reaches it then). */
  attention?(): object | undefined
}

type Answer = { reply: unknown; stop?: boolean; quit?: undefined; subscribe?: undefined } | { quit: true; subscribe?: undefined } | { subscribe: true }

function answer(line: string, { hello }: ControlHandlers): Answer {
  let parsed: unknown
  try {
    parsed = JSON.parse(line)
  } catch {
    return { reply: { error: 'Not JSON' } }
  }
  const request = typeof parsed === 'object' && parsed !== null ? (parsed as { cmd?: unknown; quitting?: unknown }) : {}
  if (request.cmd === 'hello') return { reply: hello() ?? { error: 'starting' } }
  if (request.cmd === 'subscribe') return { subscribe: true }
  if (request.cmd === 'stop') return request.quitting === true ? { quit: true } : { reply: { ok: true }, stop: true }
  return { reply: { error: 'Unknown command' } }
}

function serve(socket: Socket, handlers: ControlHandlers, subscribers: Set<Socket>) {
  socket.setEncoding('utf8')
  let pending = ''
  socket.on('error', () => socket.destroy())
  socket.once('close', () => subscribers.delete(socket))
  socket.on('data', (chunk: string) => {
    pending += chunk
    let end: number
    while ((end = pending.indexOf('\n')) !== -1) {
      const line = pending.slice(0, end)
      pending = pending.slice(end + 1)
      const result = answer(line, handlers)
      if (result.subscribe) {
        subscribers.add(socket)
        const snapshot = handlers.attention?.()
        if (snapshot) socket.write(JSON.stringify(snapshot) + '\n')
        continue
      }
      if (result.quit) {
        const report = (body: QuitReport) => socket.write(JSON.stringify({ cmd: 'stopped', ...body }) + '\n', () => handlers.stop())
        handlers.stopAndQuit().then(report, () => report({ ok: false, survivors: [] }))
        continue
      }
      const { reply, stop } = result
      socket.write(JSON.stringify(reply) + '\n', () => {
        if (stop) handlers.stop()
      })
    }
    if (pending.length > MAX_LINE) socket.destroy()
  })
}

/** One request line to the helper on `pipe`, and its one answer line parsed. Rejects with a ProbeError. */
function ask(pipe: string, line: string, timeoutMs: number): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const socket = createConnection(pipe)
    socket.setEncoding('utf8')
    // Not `socket.setTimeout`: it does not fire while a Windows pipe is still connecting, and a pipe whose server just died can stay busy for 30 s.
    const timer = setTimeout(() => fail(new ProbeError('cannot-tell', 'The helper did not answer in time')), timeoutMs)
    const fail = (error: ProbeError) => {
      clearTimeout(timer)
      socket.destroy()
      reject(error)
    }
    socket.once('error', (e: NodeJS.ErrnoException) => {
      // Nothing listens: a Windows pipe that is gone, a socket file with no file or no listener.
      if (e.code === 'ENOENT' || e.code === 'ECONNREFUSED') fail(new ProbeError('absent', 'No helper is listening'))
      else fail(new ProbeError('cannot-tell', e.code ? `${e.message} (${e.code})` : e.message))
    })
    socket.once('connect', () => socket.write(line + '\n'))
    let pending = ''
    socket.on('data', (chunk: string) => {
      pending += chunk
      const end = pending.indexOf('\n')
      if (end === -1) return
      clearTimeout(timer)
      socket.destroy()
      try {
        resolve(JSON.parse(pending.slice(0, end)))
      } catch {
        reject(new ProbeError('cannot-tell', 'The helper answered something that is not JSON'))
      }
    })
  })
}

function isHello(value: unknown): value is Hello {
  const hello = value as Partial<Hello> | null
  return typeof hello === 'object' && hello !== null && Number.isInteger(hello.protocol) && Number.isInteger(hello.port) && Number.isInteger(hello.pid)
}

/** One `hello` to the helper on `pipe`. Rejects with a ProbeError: nothing listens, it is still starting, or it cannot be told. The helper may speak another protocol: the caller compares. */
export async function askHello(pipe: string, timeoutMs = PROBE_MS): Promise<Hello> {
  const reply = await ask(pipe, '{"cmd":"hello"}', timeoutMs)
  if (isHello(reply)) return reply
  if ((reply as { error?: unknown } | null)?.error === 'starting') throw new ProbeError('starting', 'The helper is still starting')
  throw new ProbeError('cannot-tell', 'The helper answered something that is not a hello')
}

/** Asks the helper on `pipe` to stop. Resolves once it said it will; rejects with a ProbeError when it cannot be reached. */
export async function askStop(pipe: string, timeoutMs = PROBE_MS): Promise<void> {
  const reply = await ask(pipe, '{"cmd":"stop"}', timeoutMs)
  if ((reply as { ok?: unknown } | null)?.ok !== true) throw new ProbeError('cannot-tell', 'The helper did not accept stop')
}

/**
 * `stop` with `quitting: true` (Quit and stop Claude): resolves with the helper's report once every Claude process was killed and checked, so
 * `timeoutMs` has to cover the poll window. Rejects with a ProbeError when the helper cannot be reached or does not answer in time.
 */
export async function askQuitStop(pipe: string, timeoutMs: number): Promise<QuitReport> {
  const reply = (await ask(pipe, '{"cmd":"stop","quitting":true}', timeoutMs)) as { cmd?: unknown; ok?: unknown; survivors?: unknown } | null
  if (reply?.cmd !== 'stopped' || typeof reply.ok !== 'boolean' || !Array.isArray(reply.survivors) || !reply.survivors.every((pid) => Number.isInteger(pid))) {
    throw new ProbeError('cannot-tell', 'The helper did not report the stop')
  }
  return { ok: reply.ok, survivors: reply.survivors as number[] }
}

/** Listening: this process owns the pipe. Otherwise another helper does: `other` is its hello, or undefined while it is still starting. */
export type ControlStart = { listening: true; close(): Promise<void>; push(message: object): Promise<void> } | { listening: false; other: Hello | undefined }

function listen(pipe: string, handlers: ControlHandlers): Promise<{ close(): Promise<void>; push(message: object): Promise<void> }> {
  const sockets = new Set<Socket>()
  const subscribers = new Set<Socket>()
  const server: Server = createServer((socket) => {
    sockets.add(socket)
    socket.once('close', () => sockets.delete(socket))
    serve(socket, handlers, subscribers)
  })
  /** One line to every subscriber; resolves once each was written (or its socket is gone), so `exiting` is out before the helper ends. */
  const push = (message: object) =>
    Promise.all([...subscribers].map((socket) => new Promise<void>((done) => (socket.writable ? socket.write(JSON.stringify(message) + '\n', () => done()) : done())))).then(() => undefined)
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(pipe, () => {
      server.off('error', reject)
      // Closing ends the connections too, so a client that is still connected cannot keep the helper from exiting.
      const ready = () => resolve({ close: () => new Promise((done) => (server.close(() => done()), sockets.forEach((socket) => socket.destroy()))), push })
      if (process.platform === 'win32') return ready()
      // A socket file is made with the process's umask: only the user may connect (ADR-020). A Windows pipe has no file mode.
      chmod(pipe, 0o600).then(ready, (e: Error) => (server.close(), reject(e)))
    })
  })
}

export interface StartControlOptions {
  probe?: (pipe: string) => Promise<Hello>
  platform?: NodeJS.Platform
}

/**
 * Takes the pipe. When something already listens: a helper that answers (or is starting) is `other`, and the
 * caller exits; a socket file nobody listens on (macOS) is stale and replaced; anything unclear rejects with
 * the reason and takes nothing.
 */
export async function startControl(pipe: string, handlers: ControlHandlers, { probe = askHello, platform = process.platform }: StartControlOptions = {}): Promise<ControlStart> {
  for (let attempt = 0; ; attempt++) {
    try {
      return { listening: true, ...(await listen(pipe, handlers)) }
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw e
    }
    try {
      return { listening: false, other: await probe(pipe) }
    } catch (e) {
      const kind = e instanceof ProbeError ? e.kind : 'cannot-tell'
      if (kind === 'starting') return { listening: false, other: undefined }
      if (kind !== 'absent') throw new Error((e as Error).message)
      // Nothing answers on a taken pipe: gone since the listen call, or a stale socket file, which is replaced.
      if (attempt >= 2) throw new Error('The control pipe is taken but nothing answers on it')
      if (platform !== 'win32') await unlink(pipe).catch(() => undefined)
    }
  }
}
