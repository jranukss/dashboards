import { EventEmitter } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SpawnOptions } from '@anthropic-ai/claude-agent-sdk'
import { hostEnv } from '../../host/paths.ts'
import { isAlive } from '../../host/processes.ts'
import { NO_NODE, STOP_GRACE_MS, createClaudeSpawner } from './spawn.ts'

vi.setConfig({ testTimeout: 20_000 })

let root = ''
beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'cc-spawn-'))
})
afterEach(() => {
  vi.useRealTimers()
  rmSync(root, { recursive: true, force: true })
})

function touch(...parts: string[]): string {
  const file = path.join(root, ...parts)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, '')
  return file
}

/** A child that records what it was given; it exits when `exit()` is called. */
class FakeChild extends EventEmitter {
  pid: number | undefined = 4242
  exitCode: number | null = null
  signalCode: NodeJS.Signals | null = null
  stdin = new PassThrough()
  stdout = new PassThrough()
  stderr = new PassThrough()
  exit() {
    this.exitCode = 0
    this.emit('exit', 0, null)
  }
}

function fakeSpawn() {
  const calls: { command: string; args: string[]; options: Record<string, unknown> }[] = []
  const child = new FakeChild()
  const spawnProcess = ((command: string, args: string[], options: Record<string, unknown>) => (calls.push({ command, args, options }), child)) as never
  return { calls, child, spawnProcess }
}

const ARGS = ['--output-format', 'stream-json', '--verbose', '--input-format', 'stream-json']
const sdkOptions = (command: string, over: Partial<SpawnOptions> = {}): SpawnOptions => ({ command, args: ARGS, env: {}, signal: new AbortController().signal, ...over })

describe('createClaudeSpawner', () => {
  it('T15.02 spawns the located exe with an arg array and windowsHide (AC 1)', () => {
    const exe = touch('bin', 'claude.exe')
    const { calls, spawnProcess } = fakeSpawn()
    const spawner = createClaudeSpawner({ exe, host: hostEnv({}, 'win32') }, { spawnProcess })
    spawner.spawn(sdkOptions(exe, { cwd: root }))
    expect(calls).toHaveLength(1)
    expect(calls[0]!.command).toBe(exe)
    expect(calls[0]!.args).toEqual(ARGS)
    expect(calls[0]!.options).toMatchObject({ windowsHide: true, cwd: root, stdio: ['pipe', 'pipe', 'pipe'] })
    expect(calls[0]!.options.shell).toBeUndefined()
    expect(spawner.pid).toBe(4242)
  })

  it('T15.02 env drops markers and API keys case-insensitively (AC 1)', () => {
    const exe = touch('claude.exe')
    const { calls, spawnProcess } = fakeSpawn()
    const spawner = createClaudeSpawner({ exe, host: hostEnv({}, 'win32') }, { spawnProcess })
    spawner.spawn(
      sdkOptions(exe, {
        env: { Anthropic_Api_Key: 'k', anthropic_auth_token: 't', claudecode: '1', Claude_Code_Entrypoint: 'sdk-ts', CLAUDE_CODE_SSE_PORT: '9', ANTHROPIC_CUSTOM_HEADERS: 'Authorization: Bearer x', PATH: 'p', KEEP_ME: 'yes' },
      }),
    )
    expect(Object.keys(calls[0]!.options.env as NodeJS.ProcessEnv).sort()).toEqual(['KEEP_ME', 'PATH'])
  })

  it('T21.03 the spawn carries the CLAUDE_CONFIG_DIR it was given and still strips the API keys (AC 1, 9)', () => {
    const HOME = 'C:/data/claude-accounts/acc-work0001/home'
    const exe = touch('claude.exe')
    const { calls, spawnProcess } = fakeSpawn()
    const spawner = createClaudeSpawner({ exe, host: hostEnv({}, 'win32') }, { spawnProcess })
    spawner.spawn(sdkOptions(exe, { env: { Claude_Config_Dir: HOME, ANTHROPIC_API_KEY: 'k', ANTHROPIC_AUTH_TOKEN: 't', PATH: 'p' } }))
    expect(calls[0]!.options.env).toEqual({ Claude_Config_Dir: HOME, PATH: 'p' })
  })

  it('T15.02 .cmd shim runs through node; refused without node (AC 2)', async () => {
    const shim = touch('npm', 'claude.cmd')
    const script = touch('npm', 'node_modules', 'claude', 'cli.js')
    writeFileSync(shim, '@ECHO off\r\nendLocal & "%_prog%"  "%dp0%\\node_modules\\claude\\cli.js" %*\r\n')
    const node = touch('nodebin', 'node.exe')
    const withNode = fakeSpawn()
    createClaudeSpawner({ exe: shim, host: hostEnv({ PATH: path.dirname(node) }, 'win32') }, { spawnProcess: withNode.spawnProcess }).spawn(sdkOptions(shim, { args: ['--x'] }))
    expect(withNode.calls[0]!.command).toBe(node)
    expect(withNode.calls[0]!.args).toEqual([script, '--x'])
    expect(withNode.calls[0]!.options.shell).toBeUndefined()

    const without = fakeSpawn()
    const proc = createClaudeSpawner({ exe: shim, host: hostEnv({ PATH: path.join(root, 'empty') }, 'win32') }, { spawnProcess: without.spawnProcess }).spawn(sdkOptions(shim))
    const error = await new Promise<Error>((resolve) => proc.on('error', resolve))
    expect(error.message).toBe(NO_NODE)
    expect(without.calls).toEqual([])
  })

  it('T15.02 stop ends stdin, then kills the tree after 3 s (AC 3)', async () => {
    vi.useFakeTimers()
    const exe = touch('claude.exe')
    const { child, spawnProcess } = fakeSpawn()
    const kill = vi.fn(async () => {
      child.exit()
      return true
    })
    const spawner = createClaudeSpawner({ exe, host: hostEnv({}, 'win32') }, { spawnProcess, killTree: kill })
    spawner.spawn(sdkOptions(exe))
    const ended = vi.fn()
    child.stdin.on('finish', ended)
    const stopped = spawner.stop()
    await vi.advanceTimersByTimeAsync(STOP_GRACE_MS - 1)
    expect(ended).toHaveBeenCalled()
    expect(kill).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(2)
    expect(kill).toHaveBeenCalledWith(4242, expect.anything())
    await expect(stopped).resolves.toBe(true)
  })

  it('T15.02 stop does not kill when the process leaves on its own after stdin ends (AC 3)', async () => {
    const exe = touch('claude.exe')
    const { child, spawnProcess } = fakeSpawn()
    const kill = vi.fn(async () => true)
    const spawner = createClaudeSpawner({ exe, host: hostEnv({}, 'win32') }, { spawnProcess, killTree: kill })
    spawner.spawn(sdkOptions(exe))
    child.stdin.on('finish', () => setImmediate(() => child.exit()))
    await expect(spawner.stop()).resolves.toBe(true)
    expect(kill).not.toHaveBeenCalled()
  })

  it('T15.02 stop kills a real tree that ignores stdin ending (AC 3)', async () => {
    const grandchildPid = path.join(root, 'grandchild.pid')
    const script = path.join(root, 'stubborn.mjs')
    writeFileSync(
      script,
      [
        "import { spawn } from 'node:child_process'",
        "import { writeFileSync } from 'node:fs'",
        "const kid = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' })",
        `writeFileSync(${JSON.stringify(grandchildPid)}, String(kid.pid))`,
        'process.stdin.resume()',
        'setInterval(() => {}, 1000)',
      ].join('\n'),
    )
    const spawner = createClaudeSpawner({ exe: process.execPath })
    spawner.spawn(sdkOptions(process.execPath, { args: [script] }))
    const pid = spawner.pid!
    for (let i = 0; i < 100 && !existsSync(grandchildPid); i++) await new Promise((r) => setTimeout(r, 50))
    const kid = Number(readFileSync(grandchildPid, 'utf8'))
    expect(isAlive(pid) && isAlive(kid)).toBe(true)
    await expect(spawner.stop()).resolves.toBe(true)
    for (let i = 0; i < 40 && (isAlive(pid) || isAlive(kid)); i++) await new Promise((r) => setTimeout(r, 50))
    expect(isAlive(pid)).toBe(false)
    expect(isAlive(kid)).toBe(false)
  })

  it('T15.02 a missing exe gives a process that errors and exits; spawn never throws (AC 8)', async () => {
    const missing = path.join(root, 'nothing', 'claude.exe')
    const spawner = createClaudeSpawner({ exe: missing })
    let proc!: ReturnType<typeof spawner.spawn>
    expect(() => (proc = spawner.spawn(sdkOptions(missing)))).not.toThrow()
    const error = new Promise<Error>((resolve) => proc.on('error', resolve))
    const exit = new Promise<number | null>((resolve) => proc.on('exit', (code) => resolve(code)))
    expect((await error).message).toContain(missing)
    expect(await exit).toBe(1)
    await expect(spawner.stop()).resolves.toBe(true)
  })

  it('T15.02 spawn never throws when the system refuses to start the program (AC 8)', async () => {
    const exe = touch('claude.exe')
    const spawnProcess = (() => {
      throw new Error('EACCES')
    }) as never
    const proc = createClaudeSpawner({ exe }, { spawnProcess }).spawn(sdkOptions(exe))
    await expect(new Promise<Error>((resolve) => proc.on('error', resolve))).resolves.toMatchObject({ message: 'EACCES' })
  })

  it('T15.02 a program that fails to start (no pid) still reports exit (AC 8)', async () => {
    const exe = touch('claude.exe')
    const child = new FakeChild()
    child.pid = undefined
    const spawnProcess = (() => child) as never
    const proc = createClaudeSpawner({ exe }, { spawnProcess }).spawn(sdkOptions(exe))
    const exited = new Promise<number | null>((resolve) => proc.on('exit', (code) => resolve(code)))
    child.emit('error', new Error('spawn UNKNOWN'))
    expect(await exited).toBe(1)
  })
})
