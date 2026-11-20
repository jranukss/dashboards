import { EventEmitter } from 'node:events'
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { helperEnv, mergePath, parseShellPath, readShellPath, SHELL_PATH_ERROR } from './shellEnv.ts'
import type { spawn } from 'node:child_process'

afterEach(() => vi.useRealTimers())

/** A stand-in for `spawn` that records its call and lets the test drive the child. */
function fakeSpawn() {
  const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), pid: undefined, kill: vi.fn() })
  const start = vi.fn(() => child)
  return { child, start: start as unknown as typeof spawn, calls: start.mock.calls as unknown as unknown[][] }
}

describe('parseShellPath', () => {
  it('takes PATH from NUL-separated env output, past a login banner and a PATH with spaces', () => {
    const out = 'Last login: today\nWelcome back\nHOME=/Users/j\0PATH=/opt/homebrew/bin:/Users/Juan Ramirez/bin:/usr/bin\0SHELL=/bin/zsh\0'
    expect(parseShellPath(out)).toBe('/opt/homebrew/bin:/Users/Juan Ramirez/bin:/usr/bin')
    expect(parseShellPath('banner line\nPATH=/a:/b\0X=1\0')).toBe('/a:/b')
  })

  it('does not take a variable that only ends in PATH, and is undefined without one (negative)', () => {
    expect(parseShellPath('MANPATH=/m\0GOPATH=/g\0')).toBeUndefined()
    expect(parseShellPath('PATH=\0')).toBeUndefined()
    expect(parseShellPath('')).toBeUndefined()
  })
})

describe('mergePath', () => {
  it('puts the shell folders first and keeps the current ones it lacks, once each', () => {
    expect(mergePath('/opt/homebrew/bin:/usr/bin', '/usr/bin:/custom::/opt/homebrew/bin')).toBe('/opt/homebrew/bin:/usr/bin:/custom')
    expect(mergePath('/a', undefined)).toBe('/a')
  })
})

describe('readShellPath', () => {
  it('T14.08 merges PATH from a fake login shell: runs the shell with an argument array', async () => {
    const { child, start, calls } = fakeSpawn()
    const result = readShellPath({ shell: '/bin/zsh', start })
    expect(calls[0]!.slice(0, 2)).toEqual(['/bin/zsh', ['-ilc', 'env -0']])
    child.stdout.emit('data', Buffer.from('banner\nPATH=/opt/homebrew/bin:/usr/bin\0'))
    child.emit('close', 0)
    expect(await result).toEqual({ path: '/opt/homebrew/bin:/usr/bin' })
  })

  it('T14.08 times out after 3 s and falls back', async () => {
    vi.useFakeTimers()
    const { child, start } = fakeSpawn()
    const result = readShellPath({ shell: '/bin/zsh', start })
    await vi.advanceTimersByTimeAsync(2_999)
    expect(child.kill).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(child.kill).toHaveBeenCalledWith('SIGKILL')
    expect(await result).toEqual({ error: 'zsh did not answer within 3 seconds' })
  })

  it('says why when the shell is missing, fails, or prints no PATH (negative)', async () => {
    for (const [emit, error] of [
      [(c: EventEmitter) => c.emit('error', Object.assign(new Error('spawn'), { code: 'ENOENT' })), 'no shell at /bin/zsh'],
      [(c: EventEmitter) => c.emit('close', 1), 'zsh exited with code 1'],
      [(c: EventEmitter) => c.emit('close', 0), 'zsh printed no PATH'],
    ] as const) {
      const { child, start } = fakeSpawn()
      const result = readShellPath({ shell: '/bin/zsh', start })
      emit(child)
      expect(await result).toEqual({ error })
    }
  })
})

describe('helperEnv', () => {
  const env = { SHELL: '/bin/zsh', PATH: '/usr/bin:/bin', HOME: '/Users/j' }

  it('merges only PATH on darwin in the packaged app', async () => {
    const read = vi.fn().mockResolvedValue({ path: '/opt/homebrew/bin:/usr/bin' })
    const out = await helperEnv(env, { platform: 'darwin', packaged: true, read })
    expect(read).toHaveBeenCalledWith('/bin/zsh')
    expect(out).toEqual({ ...env, PATH: '/opt/homebrew/bin:/usr/bin:/bin' })
  })

  it('keeps PATH and passes the reason when the shell cannot be read', async () => {
    const out = await helperEnv(env, { platform: 'darwin', packaged: true, read: async () => ({ error: 'zsh did not answer within 3 seconds' }) })
    expect(out).toEqual({ ...env, [SHELL_PATH_ERROR]: 'zsh did not answer within 3 seconds' })
  })

  it('uses /bin/zsh when SHELL is missing or not a path', async () => {
    const read = vi.fn().mockResolvedValue({ path: '/a' })
    await helperEnv({ SHELL: 'zsh' }, { platform: 'darwin', packaged: true, read })
    await helperEnv({}, { platform: 'darwin', packaged: true, read })
    expect(read.mock.calls).toEqual([['/bin/zsh'], ['/bin/zsh']])
  })

  it('does nothing on Windows or Linux, or when not packaged (AC 5)', async () => {
    const read = vi.fn()
    for (const options of [{ platform: 'win32', packaged: true }, { platform: 'linux', packaged: true }, { platform: 'darwin', packaged: false }] as const) {
      expect(await helperEnv(env, { ...options, read })).toBe(env)
    }
    expect(read).not.toHaveBeenCalled()
  })
})

describe.runIf(process.platform !== 'win32')('readShellPath with a real shell script', () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'cc shellenv '))
  afterEach(() => rmSync(root, { recursive: true, force: true }))

  function shell(body: string): string {
    const file = path.join(root, 'fake shell')
    writeFileSync(file, `#!/bin/sh\n${body}\n`)
    chmodSync(file, 0o755)
    return file
  }

  it('reads PATH past a banner, with spaces in the shell path', async () => {
    const file = shell("echo 'Welcome to the fake shell'; printf 'A=1\0PATH=/opt/homebrew/bin:/usr/bin\0'")
    expect(await readShellPath({ shell: file })).toEqual({ path: '/opt/homebrew/bin:/usr/bin' })
  })

  it('kills a hung shell and its children after the timeout', async () => {
    const started = Date.now()
    const result = await readShellPath({ shell: shell('sleep 30 & sleep 30'), timeoutMs: 300 })
    expect(result).toEqual({ error: 'fake shell did not answer within 0.3 seconds' })
    expect(Date.now() - started).toBeLessThan(2_000)
  })
})
