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

/** The helper's own Node mode (`electron/helper.ts`): a program started from here must run as itself, never as Node (T17.05). */
const RUN_AS_NODE = 'ELECTRON_RUN_AS_NODE'

/**
 * `env` without the Claude Code markers, whatever their letter case, and without `ELECTRON_RUN_AS_NODE`, which would make
 * an Electron program (VS Code) start as Node. The name matches in any letter case on Windows only. A caller that runs the
 * app's own executable as Node sets the variable itself (the hook command, the helper spawn, `spawnChild`).
 */
export function childEnv(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {}
  for (const [key, value] of Object.entries(env)) {
    if (PARENT_MARKERS.includes(key.toUpperCase())) continue
    if (platform === 'win32' ? key.toUpperCase() === RUN_AS_NODE : key === RUN_AS_NODE) continue
    out[key] = value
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
  /** Keep stdin open for the caller to write to (a login that waits for a pasted code, T21.05). Ignored with `stdin`. */
  openStdin?: boolean
  env?: NodeJS.ProcessEnv
}

/**
 * Starts `exe` with `args` and no window. A `.mjs` or `.js` file (a test stub) runs with Node. The
 * returned child already has an `error` listener, so a missing program never crashes the server;
 * callers listen for `error` too, to learn why.
 */
export function spawnChild(exe: string, args: readonly string[], options: SpawnOptions = {}): ChildProcess {
  const script = /\.(mjs|js)$/i.test(exe)
  // The helper's executable is Electron's: it runs the script as Node only with the variable `childEnv` drops.
  const asNode = script && process.versions.electron !== undefined ? { [RUN_AS_NODE]: '1' } : {}
  const child = spawn(script ? process.execPath : exe, script ? [exe, ...args] : [...args], {
    cwd: options.cwd,
    env: { ...childEnv(options.env), ...asNode },
    stdio: [options.stdin === undefined && !options.openStdin ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    windowsHide: true,
    // A POSIX child leads its own process group, which killTree signals as a whole.
    detached: process.platform !== 'win32',
  })
  child.on('error', () => {})
  child.stdin?.on('error', () => {})
  if (options.stdin !== undefined) child.stdin?.end(options.stdin)
  return child
}

/** How long a POSIX group gets to end after SIGTERM before SIGKILL, and how often it is checked. */
export const TERM_GRACE_MS = 2_000
const POLL_MS = 100

export interface KillDeps {
  /** `process.kill`; tests hand in a fake. */
  kill?: (pid: number, signal: NodeJS.Signals | 0) => void
  sleep?: (ms: number) => Promise<void>
}

/**
 * Ends `pid` and everything it started: `taskkill /T` on Windows, where `claude` runs tool processes;
 * on POSIX, SIGTERM to the process group (`-pid`, children are spawned detached), then SIGKILL to what
 * is still there after two seconds. Resolves true once the signal was sent.
 */
export function killTree(pid: number, host: HostEnv = hostEnv(), deps: KillDeps = {}): Promise<boolean> {
  if (!Number.isInteger(pid) || pid <= 0) return Promise.resolve(false)
  if (host.platform !== 'win32') return killGroup(pid, deps)
  const taskkill = path.win32.join(envVar(host, 'SystemRoot') ?? 'C:\\Windows', 'System32', 'taskkill.exe')
  return new Promise((resolve) => {
    execFile(taskkill, ['/PID', String(pid), '/T', '/F'], { windowsHide: true }, (error) => resolve(!error))
  })
}

async function killGroup(pid: number, { kill = (target, signal) => process.kill(target, signal), sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) }: KillDeps): Promise<boolean> {
  // The group first; a process that is not a group leader (adopted, not spawned by us) gets the signal alone.
  const signal = (value: NodeJS.Signals | 0): 'group' | 'single' | 'gone' => {
    try {
      kill(-pid, value)
      return 'group'
    } catch {
      // Not a group leader, or already gone: try the process itself.
    }
    try {
      kill(pid, value)
      return 'single'
    } catch {
      return 'gone'
    }
  }
  if (signal('SIGTERM') === 'gone') return false
  for (let waited = 0; waited < TERM_GRACE_MS; waited += POLL_MS) {
    await sleep(POLL_MS)
    if (signal(0) === 'gone') return true
  }
  signal('SIGKILL')
  return true
}

/** How far apart two readings of one process's start time may be and still be the same process. */
const START_TOLERANCE_MS = 2000

/** Whether the start time now read for a pid is the one recorded when Command Center started that process; a pid that cannot be read is not. */
export const sameStart = (recorded: number, actual: number | undefined): boolean => actual !== undefined && Math.abs(actual - recorded) <= START_TOLERANCE_MS

export interface ChildInfo {
  pid: number
  /** When the process was created, in epoch milliseconds. */
  createdAt: number
}

/**
 * The running children of `parentPid` whose image is `name` (for example `conhost.exe`), with their creation time. Windows
 * only (one `Get-CimInstance` call, an argument array, read-only); elsewhere, and when the list cannot be read, empty.
 * `name` is a plain file name, never user text.
 */
export function childrenNamed(parentPid: number, name: string, host: HostEnv = hostEnv(), run: typeof execFile = execFile): Promise<ChildInfo[]> {
  if (host.platform !== 'win32' || !Number.isInteger(parentPid) || parentPid <= 0 || !/^[\w.-]+$/.test(name)) return Promise.resolve([])
  const exe = path.win32.join(envVar(host, 'SystemRoot') ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const script = `Get-CimInstance Win32_Process -Filter "ParentProcessId=${parentPid} AND Name='${name}'" | ForEach-Object { "$($_.ProcessId) $(([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds())" }`
  return new Promise((resolve) => {
    run(exe, ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, timeout: 10_000 }, (error, stdout) => {
      if (error) return resolve([])
      const found: ChildInfo[] = []
      for (const line of String(stdout).split(/\r?\n/)) {
        const [pid, createdAt] = line.trim().split(' ').map(Number)
        if (Number.isInteger(pid) && pid! > 0 && Number.isFinite(createdAt) && createdAt! > 0) found.push({ pid: pid!, createdAt: createdAt! })
      }
      resolve(found)
    })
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
 * `Get-Process` on Windows, `ps` elsewhere (`lstart` on macOS, whose `ps` has no `etimes`). A process id alone is not an identity (the system reuses them); the start time is
 * what tells a run Command Center started from a later program that got its number.
 */
export function processStartTime(pid: number, host: HostEnv = hostEnv(), run: typeof execFile = execFile): Promise<number | undefined> {
  if (!Number.isInteger(pid) || pid <= 0) return Promise.resolve(undefined)
  const win = host.platform === 'win32'
  const mac = host.platform === 'darwin'
  const exe = win ? path.win32.join(envVar(host, 'SystemRoot') ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe') : 'ps'
  const args = win
    ? ['-NoProfile', '-NonInteractive', '-Command', `[DateTimeOffset]::new((Get-Process -Id ${pid} -ErrorAction Stop).StartTime).ToUnixTimeMilliseconds()`]
    : ['-o', mac ? 'lstart=' : 'etimes=', '-p', String(pid)]
  // LC_ALL=C keeps `lstart` in the English form Date can read, whatever the user's language.
  return new Promise((resolve) => {
    run(exe, args, { windowsHide: true, timeout: 10_000, env: win ? undefined : { ...host.env, LC_ALL: 'C' } }, (error, stdout) => {
      const text = String(stdout).trim()
      const value = mac ? Date.parse(text) : Number(text)
      if (error || !Number.isFinite(value) || value <= 0) return resolve(undefined)
      resolve(win || mac ? value : Date.now() - value * 1000)
    })
  })
}
