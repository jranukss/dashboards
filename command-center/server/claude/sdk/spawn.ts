/**
 * Our own `spawnClaudeCodeProcess` for the Agent SDK (ADR-014, architecture §5.3): every `claude` the app
 * starts is spawned here, so the app owns the process and can always stop it with its whole tree. The shape
 * follows Orca's claude-agent-sdk-process-spawn.ts (MIT) in spirit only; no code is copied.
 *
 * The SDK calls `spawn` synchronously inside `query()`, so `spawn` never throws: a program that cannot start
 * becomes a process that emits `error` and `exit` (code 1), and the turn fails like any other.
 */
import { spawn as spawnProcess } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { EventEmitter } from 'node:events'
import type { ChildProcess } from 'node:child_process'
import type { SpawnedProcess, SpawnOptions } from '@anthropic-ai/claude-agent-sdk'
import { findExecutable } from '../../host/locate.ts'
import { hostEnv } from '../../host/paths.ts'
import { killTree } from '../../host/processes.ts'
import type { HostEnv } from '../../host/paths.ts'
import { claudeEnv } from './env.ts'

/** How long a process may take to leave after its stdin is closed, before its tree is killed. */
export const STOP_GRACE_MS = 3000
/** How long after the kill the root may take to be reported gone. */
const KILL_WAIT_MS = 2000

export const NO_NODE = 'Install Claude Code with the native installer: this copy needs Node.js to run, and none was found.'

export interface ClaudeSpawner {
  spawn(options: SpawnOptions): SpawnedProcess
  /** Ends stdin, kills the tree after 3 s, and resolves true once the root has exited (also when there is none). */
  stop(): Promise<boolean>
  readonly pid: number | undefined
}

export interface SpawnerDeps {
  /** Kills `pid` and everything under it. */
  killTree?: (pid: number, host: HostEnv) => Promise<boolean>
  spawnProcess?: typeof spawnProcess
}

/** Ends the tree of `pid`: `taskkill /T` on Windows, the whole process group on POSIX (children start detached). */
export function killProcessTree(pid: number, host: HostEnv = hostEnv()): Promise<boolean> {
  if (host.platform === 'win32' || process.platform === 'win32') return killTree(pid, host)
  if (!Number.isInteger(pid) || pid <= 0) return Promise.resolve(false)
  try {
    process.kill(-pid, 'SIGKILL')
    return Promise.resolve(true)
  } catch {
    try {
      process.kill(pid, 'SIGKILL')
      return Promise.resolve(true)
    } catch {
      return Promise.resolve(false)
    }
  }
}

/** A stand-in for a process that could not start: it reports why through `error`, then `exit` with code 1. */
class FailedProcess extends EventEmitter {
  readonly stdin = new PassThrough()
  readonly stdout = new PassThrough()
  readonly killed = false
  readonly signalCode = null
  exitCode: number | null = null

  constructor(reason: string) {
    super()
    this.stdin.on('error', () => {})
    setImmediate(() => {
      this.exitCode = 1
      this.stdout.end()
      this.emit('error', new Error(reason))
      this.emit('exit', 1, null)
    })
  }

  kill(): boolean {
    return false
  }
}

const failedProcess = (reason: string) => new FailedProcess(reason) as unknown as SpawnedProcess

/** The script a Windows npm-style `.cmd` shim runs, read from its text; undefined when it names none. */
function shimScript(shim: string): string | undefined {
  let text = ''
  try {
    text = readFileSync(shim, 'utf8')
  } catch {
    return undefined
  }
  const match = /%(?:~dp0|dp0%)\\([^"\r\n]+\.(?:m?js|cjs))"/i.exec(text)
  if (!match) return undefined
  const script = path.win32.join(path.win32.dirname(shim), match[1]!)
  return existsSync(script) ? script : undefined
}

export type Launch = { command: string; args: string[] } | { refused: string }

/** What to run for `command` and `args`: a `.cmd` shim becomes `node <script>`, never a shell (CVE-2024-27980). */
export function launchFor(command: string, args: readonly string[], host: HostEnv): Launch {
  const index = /\.(cmd|bat)$/i.test(command) ? -1 : /\.(cmd|bat)$/i.test(args[0] ?? '') ? 0 : undefined
  if (index === undefined) return { command, args: [...args] }
  const shim = index === -1 ? command : args[0]!
  const rest = index === -1 ? args : args.slice(1)
  const node = findExecutable('node', host)
  const script = shimScript(shim)
  if (!node || !script) return { refused: NO_NODE }
  return { command: node, args: [script, ...rest] }
}

/** Spawns the SDK's `claude` processes for one session; `exe` is the located `claude`, used when the SDK names none. */
export function createClaudeSpawner({ exe, host = hostEnv() }: { exe: string; host?: HostEnv }, deps: SpawnerDeps = {}): ClaudeSpawner {
  const kill = deps.killTree ?? killProcessTree
  const start = deps.spawnProcess ?? spawnProcess
  let child: ChildProcess | undefined
  let exited: Promise<void> = Promise.resolve()

  function launch(options: SpawnOptions): SpawnedProcess {
    const target = launchFor(options.command || exe, options.args, host)
    if ('refused' in target) return failedProcess(target.refused)
    if (path.isAbsolute(target.command) && !existsSync(target.command)) return failedProcess(`Claude Code was not found at ${target.command}`)
    const env: NodeJS.ProcessEnv = claudeEnv(options.env, host.platform)
    const proc = start(target.command, target.args, {
      cwd: options.cwd,
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
      detached: host.platform !== 'win32',
    })
    child = proc
    exited = new Promise((resolve) => {
      proc.once('exit', () => resolve())
      proc.once('error', () => {
        // A program that never started reports no exit; give the SDK one.
        if (proc.pid === undefined) {
          resolve()
          proc.emit('exit', 1, null)
        }
      })
    })
    proc.stderr?.resume()
    proc.stdin?.on('error', () => {})
    return proc as unknown as SpawnedProcess
  }

  return {
    spawn(options) {
      try {
        return launch(options)
      } catch (error) {
        return failedProcess(error instanceof Error ? error.message : String(error))
      }
    },
    async stop() {
      const proc = child
      if (!proc || proc.pid === undefined || proc.exitCode !== null || proc.signalCode !== null) return true
      proc.stdin?.end()
      const waited = (ms: number) => {
        let timer: NodeJS.Timeout
        const timeout = new Promise<boolean>((resolve) => (timer = setTimeout(() => resolve(false), ms)))
        return Promise.race([exited.then(() => true), timeout]).finally(() => clearTimeout(timer))
      }
      if (await waited(STOP_GRACE_MS)) return true
      await kill(proc.pid, host).catch(() => false)
      return waited(KILL_WAIT_MS)
    },
    get pid() {
      return child?.pid
    },
  }
}
