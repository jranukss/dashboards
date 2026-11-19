/**
 * The installed Claude Code's version (R-OS-3): `claude --version`, run once when the server starts, compared
 * with the oldest version the pinned Agent SDK works with.
 */
import { spawnChild } from '../host/processes.ts'
import { killProcessTree } from './sdk/spawn.ts'

/** The pinned `@anthropic-ai/claude-agent-sdk` (architecture §2.2); `0.3.N` tracks Claude Code `2.1.N`. A test keeps it equal to package.json. */
export const SDK_VERSION = '0.3.318'
export const CLAUDE_MIN_VERSION = `2.1.${SDK_VERSION.split('.')[2]}`

const TIMEOUT_MS = 5000

export type CliVersion =
  | { state: 'ok' | 'old'; version: string; minimum: string }
  | { state: 'unreadable'; minimum: string }

/** -1, 0 or 1 as `a` is older than, the same as, or newer than `b` (dotted numbers). */
export function compareVersions(a: string, b: string): number {
  const x = a.split('.').map(Number)
  const y = b.split('.').map(Number)
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0)
    if (d) return d < 0 ? -1 : 1
  }
  return 0
}

/** Runs `exe --version` with `env` (5 s limit) and says whether the version is new enough. */
export function readCliVersion(exe: string, env: NodeJS.ProcessEnv = process.env, timeoutMs = TIMEOUT_MS): Promise<CliVersion> {
  const minimum = CLAUDE_MIN_VERSION
  return new Promise((resolve) => {
    const child = spawnChild(exe, ['--version'], { env })
    let out = ''
    let done = false
    const finish = (result: CliVersion) => {
      if (done) return
      done = true
      clearTimeout(timer)
      resolve(result)
    }
    const timer = setTimeout(() => {
      if (child.pid !== undefined) void killProcessTree(child.pid)
      finish({ state: 'unreadable', minimum })
    }, timeoutMs)
    child.stdout?.on('data', (chunk) => (out += chunk))
    child.on('error', () => finish({ state: 'unreadable', minimum }))
    child.on('close', () => {
      const version = /(\d+\.\d+\.\d+)/.exec(out)?.[1]
      finish(version ? { state: compareVersions(version, minimum) < 0 ? 'old' : 'ok', version, minimum } : { state: 'unreadable', minimum })
    })
  })
}

export interface CliVersionCheck {
  /** The last result, or undefined before the first check ends or while the CLI is missing. */
  current(): CliVersion | undefined
  /** Checks again; `exe` is undefined when no CLI was found. */
  refresh(exe: string | undefined): Promise<void>
}

export function createCliVersionCheck(read: (exe: string) => Promise<CliVersion> = readCliVersion): CliVersionCheck {
  let result: CliVersion | undefined
  return {
    current: () => result,
    async refresh(exe) {
      result = exe ? await read(exe) : undefined
    },
  }
}
