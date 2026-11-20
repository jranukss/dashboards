/**
 * What the app e2e launch helper hands to Electron (T14.03, R-Q-3, ADR-020): a fresh temp folder per
 * test with a fixture store, and a control pipe and PTY log of its own. Nothing here starts a process
 * except the process-table lookups, and nothing reads the real data folder.
 */
import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import { withFixtureEnv } from '../fixtures/sandbox.ts'
import type { FixtureEnv } from '../fixtures/sandbox.ts'
import { installFixtureStore } from '../fixtures/stores.ts'
import type { StoreName } from '../fixtures/stores.ts'

const run = promisify(execFile)

export interface LaunchEnv {
  fixture: FixtureEnv
  /** The environment for Electron: the parent's, with the fixture variables over it. */
  env: NodeJS.ProcessEnv
  /** `CC_HOST_PIPE`: unique to this test. */
  pipe: string
  /** `CC_PTY_LOG`: inside the test's temp folder; nothing writes it until T17.01. */
  ptyLogPath: string
  /**
   * Electron's `--user-data-dir`. Its single-instance lock lives there, so without a folder of its own a test app
   * would hand its window to (and quit in favour of) a running app. Windows ignores `APPDATA` for it.
   */
  userDataDir: string
}

/** Throws unless `env` points the data folder at a folder inside `root`: an unset `CC_DATA` would mean Juan's real `data/`. */
export function assertIsolated(env: NodeJS.ProcessEnv, root: string): void {
  const data = env.CC_DATA
  if (!data) throw new Error('CC_DATA is not set: the app would read the real data folder')
  const inside = path.relative(root, path.resolve(data))
  if (inside === '' || inside.startsWith('..') || path.isAbsolute(inside)) throw new Error(`CC_DATA (${data}) is not inside the test's temp folder (${root})`)
  if (!env.CC_HOST_PIPE) throw new Error('CC_HOST_PIPE is not set: the app would meet the real helper')
}

/** A new temp folder with `store` installed, and the environment that makes the app use only it. */
export function buildLaunchEnv(store: StoreName, parent: NodeJS.ProcessEnv = process.env): LaunchEnv {
  const fixture = withFixtureEnv()
  installFixtureStore(store, fixture.dataDir, fixture.root)
  const pipe = `e2e-${process.pid}-${randomBytes(6).toString('hex')}`
  const ptyLogPath = path.join(fixture.root, 'pty.log')
  const { ELECTRON_RUN_AS_NODE: _runAsNode, CC_PORT: _port, CC_HOST_FAIL: _fail, ...rest } = parent
  const env: NodeJS.ProcessEnv = { ...rest, ...fixture.env, CC_HOST_PIPE: pipe, CC_PTY_LOG: ptyLogPath, CC_FAKE_SDK: '1' }
  // Electron does not start with the fixture's fake profile folder. Everything the app reads is named by a CC_ variable.
  if (parent.USERPROFILE === undefined) delete env.USERPROFILE
  else env.USERPROFILE = parent.USERPROFILE
  assertIsolated(env, fixture.root)
  return { fixture, env, pipe, ptyLogPath, userDataDir: path.join(fixture.root, 'user-data') }
}

/** The PTY output log's text; an empty string while the file does not exist. */
export function readPtyLog(file: string): string {
  try {
    return readFileSync(file, 'utf8')
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return ''
    throw e
  }
}

export function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/** Every process below `pid`, from one look at the process table (argument arrays, no shell string). */
export async function descendants(pid: number): Promise<number[]> {
  const parents = await parentTable()
  const found: number[] = []
  for (let level = [pid]; level.length; ) {
    level = [...parents].filter(([, parent]) => level.includes(parent)).map(([child]) => child)
    found.push(...level)
  }
  return found
}

/** Process id to parent process id, for every running process. */
async function parentTable(): Promise<Map<number, number>> {
  const [command, args] =
    process.platform === 'win32'
      ? ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId)" }']]
      : ['ps', ['-A', '-o', 'pid=,ppid=']]
  const { stdout } = await run(command, args, { windowsHide: true })
  const table = new Map<number, number>()
  for (const line of stdout.split(String.fromCharCode(10))) {
    const [child, parent] = line.trim().split(/\s+/).map(Number)
    if (Number.isInteger(child) && Number.isInteger(parent)) table.set(child, parent)
  }
  return table
}

/** Waits until `pid` is gone; resolves false when `ms` passes first. */
export async function waitForExit(pid: number, ms: number): Promise<boolean> {
  const deadline = Date.now() + ms
  while (isAlive(pid)) {
    if (Date.now() > deadline) return false
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  return true
}
