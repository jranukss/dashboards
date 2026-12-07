import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { childEnv, childrenNamed, isAlive, killTree, processStartTime, spawnChild } from './processes.ts'
import { hostEnv } from './paths.ts'

const root = mkdtempSync(path.join(os.tmpdir(), 'cc-processes-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

const collect = (child: ReturnType<typeof spawnChild>) =>
  new Promise<{ out: string; code: number | null }>((resolve) => {
    let out = ''
    child.stdout?.on('data', (d) => (out += d))
    child.on('close', (code) => resolve({ out, code }))
  })

describe('childEnv', () => {
  it('T01.06 strips the three Claude Code markers and keeps the rest', () => {
    const env = childEnv({ CLAUDECODE: '1', claude_code_entrypoint: 'cli', CLAUDE_CODE_SSE_PORT: '5', PATH: 'p', CLAUDE_CONFIG_DIR: 'c' })
    expect(env).toEqual({ PATH: 'p', CLAUDE_CONFIG_DIR: 'c' })
  })

  it('T17.05 childEnv drops ELECTRON_RUN_AS_NODE in any case on win32, exact case elsewhere, and keeps the rest', () => {
    const base = { ELECTRON_RUN_AS_NODE: '1', electron_run_as_node: '1', ELECTRON_OZONE: 'x', PATH: 'p' }
    expect(childEnv(base, 'win32')).toEqual({ ELECTRON_OZONE: 'x', PATH: 'p' })
    expect(childEnv(base, 'linux')).toEqual({ electron_run_as_node: '1', ELECTRON_OZONE: 'x', PATH: 'p' })
    expect(childEnv(base, 'darwin')).toEqual({ electron_run_as_node: '1', ELECTRON_OZONE: 'x', PATH: 'p' })
  })

  it('T01.06 spawnChild gives its child none of them, even when the server has them', async () => {
    const script = path.join(root, 'env.mjs')
    writeFileSync(script, 'console.log(JSON.stringify([process.env.CLAUDECODE, process.env.CLAUDE_CODE_ENTRYPOINT, process.env.CLAUDE_CODE_SSE_PORT, process.env.KEEP]))')
    const env = { ...process.env, CLAUDECODE: '1', CLAUDE_CODE_ENTRYPOINT: 'x', CLAUDE_CODE_SSE_PORT: '9', KEEP: 'yes' }
    const { out } = await collect(spawnChild(script, [], { env }))
    expect(JSON.parse(out)).toEqual([null, null, null, 'yes'])
  })
})

describe('spawnChild', () => {
  it('runs a .mjs file with Node, passes arguments as given, and feeds stdin', async () => {
    const script = path.join(root, 'echo.mjs')
    writeFileSync(script, "let s=''; process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.stringify({args:process.argv.slice(2),s})))")
    const { out, code } = await collect(spawnChild(script, ['a b', '&c', '%PATH%'], { stdin: 'hello' }))
    expect(code).toBe(0)
    expect(JSON.parse(out)).toEqual({ args: ['a b', '&c', '%PATH%'], s: 'hello' })
  })

  it('a missing program emits error and does not crash', async () => {
    const child = spawnChild(path.join(root, 'nope.exe'), [])
    const error = await new Promise<NodeJS.ErrnoException>((resolve) => child.once('error', resolve))
    expect(error.code).toBe('ENOENT')
  })
})

describe('killTree and isAlive', () => {
  it('T01.06 killTree ends a child and its grandchild', async () => {
    const grandchild = path.join(root, 'grandchild.mjs')
    writeFileSync(grandchild, 'setInterval(() => {}, 1000)')
    const parent = path.join(root, 'parent.mjs')
    writeFileSync(
      parent,
      `import { spawn } from 'node:child_process'
const g = spawn(process.execPath, [${JSON.stringify(grandchild)}], { stdio: 'ignore' })
console.log(g.pid)
setInterval(() => {}, 1000)`,
    )
    const child = spawnChild(parent, [])
    const grandPid = await new Promise<number>((resolve) => child.stdout?.once('data', (d) => resolve(Number(String(d).trim()))))
    expect(isAlive(child.pid!)).toBe(true)
    expect(isAlive(grandPid)).toBe(true)
    expect(await killTree(child.pid!)).toBe(true)
    await new Promise((r) => setTimeout(r, 300))
    expect(isAlive(child.pid!)).toBe(false)
    expect(isAlive(grandPid)).toBe(false)
  })

  it('isAlive is false for a process that ended, and killTree refuses a bad pid', async () => {
    const p = spawn(process.execPath, ['-e', ''])
    await new Promise((r) => p.on('close', r))
    expect(isAlive(p.pid!)).toBe(false)
    expect(isAlive(0)).toBe(false)
    expect(await killTree(-1)).toBe(false)
    expect(await killTree(p.pid!)).toBe(false)
  })
})

describe('killTree on POSIX with a fake process.kill', () => {
  const linux = hostEnv({}, 'linux')
  const gone = () => Object.assign(new Error('kill ESRCH'), { code: 'ESRCH' })
  const sleep = () => Promise.resolve()

  it('T14.08 POSIX killTree signals the group, escalates to SIGKILL', async () => {
    const kill = vi.fn()
    expect(await killTree(4242, linux, { kill, sleep })).toBe(true)
    const signals = kill.mock.calls.map(([target, signal]) => `${target}:${signal}`)
    expect(signals[0]).toBe('-4242:SIGTERM')
    expect(signals.at(-1)).toBe('-4242:SIGKILL')
    // 20 polls of 100 ms = the 2 s the group gets before SIGKILL.
    expect(signals.filter((s) => s === '-4242:0')).toHaveLength(20)
  })

  it('stops at SIGTERM when the group ends within the two seconds (negative: no SIGKILL)', async () => {
    let polls = 0
    const kill = vi.fn((_target: number, signal: NodeJS.Signals | 0) => {
      if (signal === 0 && ++polls > 4) throw gone()
    })
    expect(await killTree(4242, linux, { kill, sleep })).toBe(true)
    expect(kill.mock.calls.some(([, signal]) => signal === 'SIGKILL')).toBe(false)
  })

  it('does not wait the two seconds in real time when the group is already gone', async () => {
    const started = Date.now()
    const kill = vi.fn((_target: number, signal: NodeJS.Signals | 0) => {
      if (signal === 0) throw gone()
    })
    expect(await killTree(4242, hostEnv({}, 'darwin'), { kill })).toBe(true)
    expect(Date.now() - started).toBeLessThan(1_000)
  })

  it('signals the process alone when it leads no group, and is false when it is gone', async () => {
    const alone = vi.fn((target: number) => {
      if (target < 0) throw gone()
    })
    expect(await killTree(4242, linux, { kill: alone, sleep })).toBe(true)
    expect(alone.mock.calls[0]).toEqual([-4242, 'SIGTERM'])
    expect(alone.mock.calls[1]).toEqual([4242, 'SIGTERM'])

    const none = vi.fn(() => {
      throw gone()
    })
    expect(await killTree(4242, linux, { kill: none, sleep })).toBe(false)
    expect(none).toHaveBeenCalledTimes(2)
  })
})

describe.runIf(process.platform !== 'win32')('killTree on a real POSIX process group', () => {
  it('T14.08 stops a child, its grandchild and a SIGTERM-proof grandchild', async () => {
    const stubborn = path.join(root, 'stubborn.mjs')
    writeFileSync(stubborn, "process.on('SIGTERM', () => {}); setInterval(() => {}, 1000)")
    const plain = path.join(root, 'plain.mjs')
    writeFileSync(plain, 'setInterval(() => {}, 1000)')
    const parent = path.join(root, 'posix-parent.mjs')
    writeFileSync(
      parent,
      `import { spawn } from 'node:child_process'
const a = spawn(process.execPath, [${JSON.stringify(plain)}], { stdio: 'ignore' })
const b = spawn(process.execPath, [${JSON.stringify(stubborn)}], { stdio: 'ignore' })
console.log(a.pid + ' ' + b.pid)
setInterval(() => {}, 1000)`,
    )
    const child = spawnChild(parent, [])
    const [a, b] = (await new Promise<string>((resolve) => child.stdout?.once('data', (d) => resolve(String(d).trim())))).split(' ').map(Number)
    expect(await killTree(child.pid!)).toBe(true)
    await new Promise((r) => setTimeout(r, 300))
    expect([child.pid!, a!, b!].map(isAlive)).toEqual([false, false, false])
  }, 10_000)
})

// PowerShell start-up is slow under load, so these two get more than the default 5 s.
const SLOW_LOOKUP_MS = 20_000

describe('processStartTime', () => {
  it('reads when a live process started, within a few seconds of now for one just spawned', async () => {
    const before = Date.now()
    const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 60000)'], { stdio: 'ignore', windowsHide: true })
    try {
      await new Promise((resolve) => child.once('spawn', resolve))
      const started = await processStartTime(child.pid!)
      expect(started).toBeGreaterThan(before - 3000)
      expect(started).toBeLessThan(Date.now() + 3000)
    } finally {
      child.kill()
    }
  }, SLOW_LOOKUP_MS)

  it('is undefined for a process that is gone and for ids that are not processes (negative)', async () => {
    expect(await processStartTime(2 ** 22 - 3)).toBeUndefined()
    expect(await processStartTime(0)).toBeUndefined()
    expect(await processStartTime(-5)).toBeUndefined()
  }, SLOW_LOOKUP_MS)
})

describe('processStartTime on macOS', () => {
  const mac = hostEnv({ PATH: '/usr/bin' }, 'darwin')

  it('T14.08 reads ps -o lstart= and parses its local date', async () => {
    const run = vi.fn((_exe: string, _args: readonly string[], _options: object, done: (error: Error | null, stdout: string) => void) => done(null, 'Thu Nov 19 10:30:15 2026 ')) as never
    expect(await processStartTime(321, mac, run)).toBe(new Date(2026, 10, 19, 10, 30, 15).getTime())
    const [exe, args, options] = (run as unknown as ReturnType<typeof vi.fn>).mock.calls[0]!
    expect([exe, args]).toEqual(['ps', ['-o', 'lstart=', '-p', '321']])
    expect(options.env.LC_ALL).toBe('C')
  })

  it('is undefined when ps fails or prints nothing readable (negative)', async () => {
    const failing = ((_e: string, _a: string[], _o: object, done: (error: Error | null, stdout: string) => void) => done(new Error('gone'), '')) as never
    const garbled = ((_e: string, _a: string[], _o: object, done: (error: Error | null, stdout: string) => void) => done(null, 'not a date')) as never
    expect(await processStartTime(321, mac, failing)).toBeUndefined()
    expect(await processStartTime(321, mac, garbled)).toBeUndefined()
  })
})

describe('childrenNamed', () => {
  const win = hostEnv({ SystemRoot: 'C:/Windows' }, 'win32')
  const answer = (stdout: string, error: Error | null = null) => vi.fn((_exe: string, _args: readonly string[], _options: object, done: (error: Error | null, stdout: string) => void) => done(error, stdout)) as never

  it('T17.08 lists the pid and creation time of the named children with one PowerShell call (argument array)', async () => {
    const run = answer('4242 1765100000123\r\n77 1765100000999\r\n')
    expect(await childrenNamed(900, 'conhost.exe', win, run)).toEqual([
      { pid: 4242, createdAt: 1765100000123 },
      { pid: 77, createdAt: 1765100000999 },
    ])
    const [exe, args] = (run as unknown as ReturnType<typeof vi.fn>).mock.calls[0]!
    expect(exe).toMatch(/powershell\.exe$/)
    expect(args.slice(0, 3)).toEqual(['-NoProfile', '-NonInteractive', '-Command'])
    expect(args[3]).toContain('ParentProcessId=900 AND Name=\'conhost.exe\'')
  })

  it('is empty on macOS and Linux without starting anything, and for ids or names that are not plain (negative)', async () => {
    const run = answer('1 2')
    expect(await childrenNamed(900, 'conhost.exe', hostEnv({}, 'darwin'), run)).toEqual([])
    expect(await childrenNamed(900, 'conhost.exe', hostEnv({}, 'linux'), run)).toEqual([])
    expect(await childrenNamed(0, 'conhost.exe', win, run)).toEqual([])
    expect(await childrenNamed(900, "x' OR 1=1 --", win, run)).toEqual([])
    expect(run).not.toHaveBeenCalled()
  })

  it('is empty when the call fails, and skips lines it cannot read (negative)', async () => {
    expect(await childrenNamed(900, 'conhost.exe', win, answer('', new Error('boom')))).toEqual([])
    expect(await childrenNamed(900, 'conhost.exe', win, answer('garbage\n\n12 nope\n5 1765100000000'))).toEqual([{ pid: 5, createdAt: 1765100000000 }])
  })
})
