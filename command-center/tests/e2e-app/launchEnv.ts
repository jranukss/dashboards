/**
 * What the app e2e launch helper hands to Electron (T14.03, R-Q-3, ADR-020): a fresh temp folder per
 * test with a fixture store, and a control pipe and PTY log of its own. Nothing here starts a process
 * except the process-table lookups, and nothing reads the real data folder.
 */
import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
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
  /** `CC_PTY_LOG`: inside the test's temp folder; the helper's terminal manager appends every chunk of terminal output to it (T17.01). */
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

export interface BuildOptions {
  /** A temp folder from an earlier launch, to start the app again on the same data. */
  root?: string
  /** Install this store as a v1 data folder (`<root>/v1 data`, `CC_V1_DATA`) for the one-time copy (T14.04). */
  v1?: StoreName
  /** `CC_HOST_PIPE` of an earlier launch, to meet that launch's helper (T20.01: adopt it). Without it every launch gets a pipe of its own. */
  pipe?: string
  /** More variables for the app and its helper, e.g. `CC_HOST_IDLE_MS`, `CC_CHAT_IDLE_MS` or `CC_TEST_ROUTES`. */
  env?: Record<string, string>
}

/** A new temp folder (or `root`) with `store` installed, and the environment that makes the app use only it. `'none'` leaves the data folder empty. */
export function buildLaunchEnv(store: StoreName | 'none', parent: NodeJS.ProcessEnv = process.env, { root, v1, pipe: sharedPipe, env: extra }: BuildOptions = {}): LaunchEnv {
  const fixture = withFixtureEnv(root)
  const v1Dir = path.join(fixture.root, 'v1 data')
  // Installed only where there is no store yet, so starting again on `root` keeps what the first run left.
  if (store !== 'none' && !existsSync(path.join(fixture.dataDir, 'cc-store.json'))) installFixtureStore(store, fixture.dataDir, fixture.root)
  if (v1 && !existsSync(path.join(v1Dir, 'cc-store.json'))) {
    mkdirSync(v1Dir, { recursive: true })
    installFixtureStore(v1, v1Dir, fixture.root)
  }
  const pipe = sharedPipe ?? `e2e-${process.pid}-${randomBytes(6).toString('hex')}`
  const ptyLogPath = path.join(fixture.root, 'pty.log')
  const { ELECTRON_RUN_AS_NODE: _runAsNode, CC_PORT: _port, CC_HOST_FAIL: _fail, CC_HOST_FAIL_START: _failStart, CC_HOST_IDLE_MS: _idle, CC_CHAT_IDLE_MS: _chatIdle, CC_TEST_ROUTES: _routes, CC_V1_DATA: _v1, ...rest } = parent
  const env: NodeJS.ProcessEnv = { ...rest, ...fixture.env, CC_HOST_PIPE: pipe, CC_PTY_LOG: ptyLogPath, CC_FAKE_SDK: '1', CC_TEST: '1', ...extra }
  if (v1) env.CC_V1_DATA = v1Dir
  // Electron does not start with the fixture's fake profile folder. Everything the app reads is named by a CC_ variable.
  if (parent.USERPROFILE === undefined) delete env.USERPROFILE
  else env.USERPROFILE = parent.USERPROFILE
  assertIsolated(env, fixture.root)
  return { fixture, env, pipe, ptyLogPath, userDataDir: path.join(fixture.root, 'user-data') }
}

export interface LaunchTarget {
  /** The packaged executable; absent when the built app (`out/`) runs under Electron's own binary. */
  executablePath?: string
  args: string[]
  cwd: string
}

/** What Playwright starts: the built app, or the packaged executable that `CC_APP_PATH` names (T14.07; a relative path is read from `appRoot`). */
export function launchTarget(appRoot: string, parent: NodeJS.ProcessEnv, userDataDir: string): LaunchTarget {
  const args = [`--user-data-dir=${userDataDir}`]
  if (!parent.CC_APP_PATH) return { args: [...args, appRoot], cwd: appRoot }
  return { executablePath: path.resolve(appRoot, parent.CC_APP_PATH), args, cwd: appRoot }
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

/** The labels (`pid (conhost.exe ...)`) of the pseudo-console hosts below `pid`: on Windows each terminal has one until it is released (BUG-118). */
export async function consoleHostsBelow(pid: number): Promise<string[]> {
  const found = await Promise.all((await descendants(pid)).map((child) => inspectProcess(child)))
  return found.flatMap((process) => (process && /^\d+ \(conhost\.exe/i.test(process.label) ? [process.label] : []))
}

/**
 * Process id to parent process id, for every running process. Windows keeps the parent id of a process whose parent has exited, and hands
 * that id to a new process later: a process that started before its recorded parent is an orphan of an earlier process with that id,
 * not its child, so it is left out (a long-running process of another suite, or a shell of the machine's load, was taken for a child of the helper).
 */
async function parentTable(): Promise<Map<number, number>> {
  const [command, args] =
    process.platform === 'win32'
      ? ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId) $($_.CreationDate.Ticks)" }']]
      : ['ps', ['-A', '-o', 'pid=,ppid=']]
  const { stdout } = await run(command, args, { windowsHide: true })
  const rows: { child: number; parent: number; started: number }[] = []
  for (const line of stdout.split(String.fromCharCode(10))) {
    const [child, parent, started = 0] = line.trim().split(/\s+/).map(Number)
    if (Number.isInteger(child) && Number.isInteger(parent)) rows.push({ child: child!, parent: parent!, started })
  }
  return withoutOrphans(rows)
}

/** The rows whose process started no earlier than its recorded parent (a start of 0 is unknown and is kept), as process id to parent id. */
export function withoutOrphans(rows: { child: number; parent: number; started: number }[]): Map<number, number> {
  const startOf = new Map(rows.map((row) => [row.child, row.started]))
  return new Map(rows.filter((row) => !(row.started > 0 && (startOf.get(row.parent) ?? 0) > row.started)).map((row) => [row.child, row.parent]))
}

/** A running process for a failure message: its parent, and `pid (image name and the start of its command line)`. Undefined when it is gone. */
export async function inspectProcess(pid: number): Promise<{ parent: number; label: string } | undefined> {
  const id = String(Math.trunc(pid))
  // Argument arrays, no shell string. Windows prints `parent|name command line`; `ps` prints `parent command`.
  const [command, args] =
    process.platform === 'win32'
      ? ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Get-CimInstance Win32_Process -Filter "ProcessId=${id}" | ForEach-Object { "$($_.ParentProcessId)|$($_.Name) $($_.CommandLine)" }`]]
      : ['ps', ['-p', id, '-o', 'ppid=,command=']]
  try {
    const { stdout } = await run(command, args, { windowsHide: true })
    const found = (process.platform === 'win32' ? /^(\d+)\|(.+)$/ : /^\s*(\d+)\s+(.+)$/).exec(stdout.trim())
    return found ? { parent: Number(found[1]), label: `${id} (${found[2]!.slice(0, 160)})` } : undefined
  } catch {
    return undefined
  }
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
