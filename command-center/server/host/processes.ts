/**
 * Starting and stopping the programs Command Center runs (R-RUN-5, R-OS-42): argument arrays only,
 * never a shell string, with the parent Claude Code markers removed from the child's environment
 * (R-CL-42).
 */
import { execFile, spawn } from 'node:child_process'
import path from 'node:path'
import { envVar, hostEnv } from './paths.ts'
import type { ChildProcess } from 'node:child_process'
import type { HostEnv } from './paths.ts'

/** The variables a Claude Code parent sets; a child `claude` that sees them behaves as a nested session. */
const PARENT_MARKERS = ['CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT', 'CLAUDE_CODE_SSE_PORT']

/** `env` without the Claude Code markers, whatever their letter case. */
export function childEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {}
  for (const [key, value] of Object.entries(env)) {
    if (!PARENT_MARKERS.includes(key.toUpperCase())) out[key] = value
  }
  return out
}

/** Whether `text` has a control character (a newline, a NUL), which no program argument here may carry. */
export function hasControlChars(text: string): boolean {
  return [...text].some((c) => c.charCodeAt(0) < 0x20)
}

export interface SpawnOptions {
  cwd?: string
  /** Written to the child's stdin, which is then closed. Without it stdin is closed at once. */
  stdin?: string
  env?: NodeJS.ProcessEnv
}

/**
 * Starts `exe` with `args` and no window. A `.mjs` or `.js` file (a test stub) runs with Node. The
 * returned child already has an `error` listener, so a missing program never crashes the server;
 * callers listen for `error` too, to learn why.
 */
export function spawnChild(exe: string, args: readonly string[], options: SpawnOptions = {}): ChildProcess {
  const script = /\.(mjs|js)$/i.test(exe)
  const child = spawn(script ? process.execPath : exe, script ? [exe, ...args] : [...args], {
    cwd: options.cwd,
    env: childEnv(options.env),
    stdio: [options.stdin === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    windowsHide: true,
  })
  child.on('error', () => {})
  if (options.stdin !== undefined) {
    child.stdin?.on('error', () => {})
    child.stdin?.end(options.stdin)
  }
  return child
}

/** Ends `pid` and everything it started: `taskkill /T` on Windows, where `claude` runs tool processes. */
export function killTree(pid: number, host: HostEnv = hostEnv()): Promise<boolean> {
  if (!Number.isInteger(pid) || pid <= 0) return Promise.resolve(false)
  if (process.platform !== 'win32') {
    try {
      process.kill(pid, 'SIGTERM')
      return Promise.resolve(true)
    } catch {
      return Promise.resolve(false)
    }
  }
  const taskkill = path.win32.join(envVar(host, 'SystemRoot') ?? 'C:\\Windows', 'System32', 'taskkill.exe')
  return new Promise((resolve) => {
    execFile(taskkill, ['/PID', String(pid), '/T', '/F'], { windowsHide: true }, (error) => resolve(!error))
  })
}

/** Whether a process with this id exists. */
export function isAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/**
 * When the process with this id started, in epoch milliseconds, or undefined when it is not there or cannot be read. Read-only:
 * `Get-Process` on Windows, `ps` elsewhere. A process id alone is not an identity (the system reuses them); the start time is
 * what tells a run Command Center started from a later program that got its number.
 */
export function processStartTime(pid: number, host: HostEnv = hostEnv()): Promise<number | undefined> {
  if (!Number.isInteger(pid) || pid <= 0) return Promise.resolve(undefined)
  const win = process.platform === 'win32'
  const exe = win ? path.win32.join(envVar(host, 'SystemRoot') ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe') : 'ps'
  const args = win
    ? ['-NoProfile', '-NonInteractive', '-Command', `[DateTimeOffset]::new((Get-Process -Id ${pid} -ErrorAction Stop).StartTime).ToUnixTimeMilliseconds()`]
    : ['-o', 'etimes=', '-p', String(pid)]
  return new Promise((resolve) => {
    execFile(exe, args, { windowsHide: true, timeout: 10_000 }, (error, stdout) => {
      const value = Number(stdout.trim())
      if (error || !Number.isFinite(value) || value <= 0) return resolve(undefined)
      resolve(win ? value : Date.now() - value * 1000)
    })
  })
}
