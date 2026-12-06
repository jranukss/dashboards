import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { askHello, controlPath, PROTOCOL, ProbeError, startControl } from '../server/host/control.ts'
import type { Hello } from '../server/host/control.ts'
import { CLI_WAIT_MS, stopHelperCommand, wantsStop } from './cli.ts'

const dirs: string[] = []
const closers: Array<() => Promise<void>> = []
afterEach(async () => {
  for (const close of closers.splice(0)) await close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function pipeFor(label: string) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'cc-cli-'))
  dirs.push(dir)
  return controlPath(dir, { CC_HOST_PIPE: `test-${process.pid}-${label}-${path.basename(dir)}` })
}

const hello: Hello = { version: '1.0.0', protocol: PROTOCOL, pid: 4242, startedAt: 1, port: 5555 }

describe('wantsStop (T20.03)', () => {
  it('is the --stop-helper flag, wherever it stands', () => {
    expect(wantsStop(['C:/app/Command Center.exe', '--stop-helper'])).toBe(true)
    expect(wantsStop(['electron', 'out/main/index.js', '--stop-helper'])).toBe(true)
    expect(wantsStop(['C:/app/Command Center.exe'])).toBe(false)
    expect(wantsStop(['C:/app/Command Center.exe', '--stop-helper-now'])).toBe(false)
  })
})

describe('stopHelperCommand (T20.03, AC 5)', () => {
  it('waits up to 10 s', () => {
    expect(CLI_WAIT_MS).toBe(10_000)
  })

  it('sends stop to a running helper and resolves once its pipe is gone', async () => {
    const pipe = pipeFor('running')
    let close = async () => {}
    const stop = vi.fn(() => void setTimeout(() => void close(), 300))
    const control = await startControl(pipe, { hello: () => hello, stop, stopAndQuit: async () => ({ ok: true, survivors: [] }) })
    if (!control.listening) throw new Error('the pipe was taken')
    close = control.close
    closers.push(control.close)

    expect(await stopHelperCommand(pipe, { waitMs: 5000 })).toBe(true)

    expect(stop).toHaveBeenCalledTimes(1)
    await expect(askHello(pipe, 500)).rejects.toBeInstanceOf(ProbeError)
  })

  it('resolves with nothing to stop, after one look at the pipe, when no helper is running', async () => {
    const absent = () => Promise.reject(new ProbeError('absent', 'no helper'))
    const stop = vi.fn(absent)
    const ask = vi.fn(absent)
    expect(await stopHelperCommand('unused', { waitMs: 5000, stop, ask })).toBe(true)
    expect(stop).toHaveBeenCalledTimes(1)
    expect(ask).toHaveBeenCalledTimes(1)
  })

  it('gives up quietly when the helper stays after the wait: the command still ends, so the app exits 0 either way', async () => {
    const pipe = pipeFor('stays')
    const control = await startControl(pipe, { hello: () => hello, stop: () => {}, stopAndQuit: async () => ({ ok: true, survivors: [] }) })
    if (!control.listening) throw new Error('the pipe was taken')
    closers.push(control.close)
    expect(await stopHelperCommand(pipe, { waitMs: 400 })).toBe(false)
  })
})
