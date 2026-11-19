/**
 * The helper's control pipe (ADR-020, T14.02): a per-user named pipe on Windows, a socket file in
 * the data folder elsewhere. The app asks it `hello` to learn the helper's port. One JSON object per
 * line each way. Only `hello` exists so far; the singleton and `stop` come in T20.01.
 */
import { createConnection, createServer } from 'node:net'
import type { Server, Socket } from 'node:net'
import os from 'node:os'
import path from 'node:path'

export const PROTOCOL = 1

export interface Hello {
  version: string
  protocol: typeof PROTOCOL
  pid: number
  startedAt: number
  port: number
}

/** A line longer than this is not ours: the connection is dropped. */
const MAX_LINE = 4096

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

function answer(line: string, hello: () => Hello): unknown {
  let request: unknown
  try {
    request = JSON.parse(line)
  } catch {
    return { error: 'Not JSON' }
  }
  const command = typeof request === 'object' && request !== null ? (request as { cmd?: unknown }).cmd : undefined
  return command === 'hello' ? hello() : { error: 'Unknown command' }
}

function serve(socket: Socket, hello: () => Hello) {
  socket.setEncoding('utf8')
  let pending = ''
  socket.on('error', () => socket.destroy())
  socket.on('data', (chunk: string) => {
    pending += chunk
    let end: number
    while ((end = pending.indexOf('\n')) !== -1) {
      const line = pending.slice(0, end)
      pending = pending.slice(end + 1)
      socket.write(JSON.stringify(answer(line, hello)) + '\n')
    }
    if (pending.length > MAX_LINE) socket.destroy()
  })
}

/** Listens on `pipe`; rejects when something already does. */
export function startControl(pipe: string, hello: () => Hello): Promise<{ close(): Promise<void> }> {
  const server: Server = createServer((socket) => serve(socket, hello))
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(pipe, () => {
      server.off('error', reject)
      resolve({ close: () => new Promise((done) => server.close(() => done())) })
    })
  })
}

/** One `hello` to the helper on `pipe`. Rejects when nothing answers (no pipe, refused, or `timeoutMs` passes). */
export function askHello(pipe: string, timeoutMs = 2000): Promise<Hello> {
  return new Promise((resolve, reject) => {
    const socket = createConnection(pipe)
    socket.setEncoding('utf8')
    const fail = (error: Error) => {
      socket.destroy()
      reject(error)
    }
    socket.setTimeout(timeoutMs, () => fail(new Error('The helper did not answer hello in time')))
    socket.once('error', fail)
    socket.once('connect', () => socket.write('{"cmd":"hello"}\n'))
    let pending = ''
    socket.on('data', (chunk: string) => {
      pending += chunk
      const end = pending.indexOf('\n')
      if (end === -1) return
      socket.destroy()
      try {
        const hello = JSON.parse(pending.slice(0, end)) as Hello
        if (hello.protocol === PROTOCOL && Number.isInteger(hello.port)) resolve(hello)
        else reject(new Error('The helper answered something that is not a hello'))
      } catch {
        reject(new Error('The helper answered something that is not a hello'))
      }
    })
  })
}
