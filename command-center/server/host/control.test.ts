import { mkdtempSync, rmSync } from 'node:fs'
import { createConnection } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { askHello, controlPath, PROTOCOL, startControl } from './control.ts'
import type { Hello } from './control.ts'

const dirs: string[] = []
const closers: Array<() => Promise<void>> = []
afterEach(async () => {
  for (const close of closers.splice(0)) await close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function pipeFor(label: string) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'cc-control-'))
  dirs.push(dir)
  return controlPath(dir, { CC_HOST_PIPE: `test-${process.pid}-${label}-${path.basename(dir)}` })
}

const hello: Hello = { version: '1.2.3', protocol: PROTOCOL, pid: process.pid, startedAt: 1_700_000_000_000, port: 4321 }

describe('control pipe', () => {
  it('hello reports version, protocol, pid, startedAt, port', async () => {
    const pipe = pipeFor('hello')
    closers.push((await startControl(pipe, () => hello)).close)
    expect(await askHello(pipe)).toEqual({ version: '1.2.3', protocol: 1, pid: process.pid, startedAt: 1_700_000_000_000, port: 4321 })
  })

  it('answers an unknown command or bad JSON with an error and keeps listening', async () => {
    const pipe = pipeFor('errors')
    closers.push((await startControl(pipe, () => hello)).close)
    const lines = await new Promise<string[]>((resolve) => {
      const socket = createConnection(pipe)
      socket.setEncoding('utf8')
      let received = ''
      socket.on('connect', () => socket.write('{"cmd":"stop"}\nnope\n'))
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

  it('rejects when nothing listens', async () => {
    await expect(askHello(pipeFor('none'), 500)).rejects.toThrow()
  })

  it('rejects when a second helper takes the same pipe', async () => {
    const pipe = pipeFor('twice')
    closers.push((await startControl(pipe, () => hello)).close)
    await expect(startControl(pipe, () => hello)).rejects.toThrow()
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
