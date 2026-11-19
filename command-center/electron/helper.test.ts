import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { controlPath, PROTOCOL, startControl } from '../server/host/control.ts'
import type { Hello } from '../server/host/control.ts'
import { readHello, startHelper } from './helper.ts'
import type { HelperExit } from './helper.ts'

const dirs: string[] = []
const closers: Array<() => Promise<void>> = []
afterEach(async () => {
  for (const close of closers.splice(0)) await close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function pipeFor(label: string) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'cc-helper-'))
  dirs.push(dir)
  return controlPath(dir, { CC_HOST_PIPE: `test-${process.pid}-${label}-${path.basename(dir)}` })
}

const hello: Hello = { version: '0.0.0', protocol: PROTOCOL, pid: 4242, startedAt: 1, port: 5555 }
const never = new Promise<HelperExit>(() => {})

describe('readHello', () => {
  it('reads the port from hello', async () => {
    const pipe = pipeFor('port')
    closers.push((await startControl(pipe, () => hello)).close)
    expect((await readHello(pipe, 2000, never)).port).toBe(5555)
  })

  it('waits for a pipe that appears late', async () => {
    const pipe = pipeFor('late')
    setTimeout(() => void startControl(pipe, () => hello).then((control) => closers.push(control.close)), 300)
    expect((await readHello(pipe, 3000, never)).port).toBe(5555)
  })

  it('times out with a reason when nothing answers', async () => {
    await expect(readHello(pipeFor('silent'), 1000, never)).rejects.toThrow(/^it did not answer within 1 seconds/)
  })

  it('gives the helper exit and its error text as the reason', async () => {
    const exited = Promise.resolve<HelperExit>({ code: 1, signal: null, stderr: 'Port in use' })
    await expect(readHello(pipeFor('exit'), 5000, exited)).rejects.toThrow('it exited with code 1: Port in use')
  })
})

describe('startHelper', () => {
  function fakeChild() {
    const child = Object.assign(new EventEmitter(), { stderr: new PassThrough(), kill: vi.fn(() => true) })
    const start = vi.fn(() => child)
    return { child, start: start as unknown as typeof import('node:child_process').spawn, spy: start }
  }

  it('runs the app executable as Node on the host entry, hidden, and returns hello', async () => {
    const pipe = pipeFor('start')
    closers.push((await startControl(pipe, () => hello)).close)
    const { start, spy } = fakeChild()
    const helper = await startHelper({ execPath: 'C:/app/electron.exe', hostEntry: 'C:/app/out/main/host.js', pipe, env: { CC_DATA: 'C:/data' }, start })
    expect(helper.hello.port).toBe(5555)
    expect(spy).toHaveBeenCalledWith('C:/app/electron.exe', ['C:/app/out/main/host.js'], expect.objectContaining({ windowsHide: true, env: { CC_DATA: 'C:/data', ELECTRON_RUN_AS_NODE: '1' } }))
  })

  it('stops the child and reports why when hello never comes', async () => {
    const { child, start } = fakeChild()
    await expect(startHelper({ execPath: 'x', hostEntry: 'y', pipe: pipeFor('hang'), env: {}, timeoutMs: 300, start })).rejects.toThrow(/^it did not answer within/)
    expect(child.kill).toHaveBeenCalled()
  })

  it('reports a child that exits early with what it wrote', async () => {
    const { child, start } = fakeChild()
    const started = startHelper({ execPath: 'x', hostEntry: 'y', pipe: pipeFor('dies'), env: {}, timeoutMs: 5000, start })
    child.stderr.write('EADDRINUSE: pipe taken\n')
    await new Promise((resolve) => setTimeout(resolve, 20))
    child.emit('exit', 1, null)
    await expect(started).rejects.toThrow('it exited with code 1: EADDRINUSE: pipe taken')
  })
})
