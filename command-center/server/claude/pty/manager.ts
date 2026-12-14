/**
 * The terminal session manager (ADR-015 amended, ADR-020, architecture §5.2): runs a session's real `claude` in a
 * pseudo-terminal inside the helper, keeps its recent output for a pane that connects later, and stops it with its
 * tree. The helper outlives the app, so a terminal keeps running with no pane attached. Only one process ever owns a
 * Claude session id (the lock), and the pid is recorded on the session through the owned registry, so the helper's stop
 * and the sweep at start (T20.02, T20.03) end a terminal like a chat process.
 *
 * Status from hooks (`status.ts`, T17.03) and switching between chat and terminal (`sessions/switch.ts`, T17.04) are not here: the manager changes
 * nothing on the session record but its pid, and its Claude session id when the pane follows `/clear` (`follow`). With `CC_PTY_LOG=<file>` (tests only) every chunk of output is also
 * appended to that file, because ConPTY clears the screen and a test cannot read it back from the pane.
 */
import { appendFileSync } from 'node:fs'
import { resolveFolder } from '../../host/folders.ts'
import { claudeBin, findExecutable } from '../../host/locate.ts'
import { hostEnv } from '../../host/paths.ts'
import { childrenNamed } from '../../host/processes.ts'
import type { ChildInfo } from '../../host/processes.ts'
import type { ClaudeBin } from '../../host/locate.ts'
import type { HostEnv } from '../../host/paths.ts'
import { inArchivedProject } from '../../../shared/sessions.ts'
import type { Store } from '../../store/store.ts'
import type { Owned } from '../owned.ts'
import { sessionAccount } from '../accounts/launch.ts'
import { claudeEnv } from '../sdk/env.ts'
import { READ_ONLY_TOOLS } from '../sdk/manager.ts'
import { killProcessTree, launchFor, NO_NODE } from '../sdk/spawn.ts'
import type { Launch } from '../sdk/spawn.ts'
import type { SessionLock } from '../sessions/lock.ts'
import { MISSING_REASON, refused } from '../start.ts'
import type { Refusal } from '../start.ts'
import { findTranscript } from '../transcript.ts'
import { createRing } from './ring.ts'
import type { Ring } from './ring.ts'

/** After the first Ctrl+C, how long a terminal gets to leave before its tree is killed. */
export const CLOSE_GRACE_MS = 3000
/** How long after the kill the terminal may take to be reported gone. */
const KILL_WAIT_MS = 2000
/** The second Ctrl+C follows the first by this much, so Claude reads two key presses. */
const CTRL_C_GAP_MS = 100
const CTRL_C = String.fromCharCode(3)
/** How far outside the spawn call a console host's creation time may read and still count as made by it (clock granularity). */
const CREATED_SLACK_MS = 100

/** The part of node-pty's `IPty` the manager uses; tests stand in for it. */
export interface PtyProcess {
  readonly pid: number
  onData(listener: (data: string) => void): unknown
  onExit(listener: (event: { exitCode: number }) => void): unknown
  write(data: string): void
  resize(cols: number, rows: number): void
  kill(): void
}

export interface PtyOptions {
  name: string
  cols: number
  rows: number
  cwd: string
  env: NodeJS.ProcessEnv
}

export type SpawnPty = (file: string, args: string[], options: PtyOptions) => PtyProcess

/** The native module loads when the first terminal opens, never at helper start. */
async function loadPty(): Promise<SpawnPty> {
  const { spawn } = await import('node-pty')
  return spawn
}

export type OpenResult = { ok: true } | Refusal

export interface PtyDeps {
  store: Store
  lock: SessionLock
  owned: Owned
  host?: HostEnv
  /** The data folder: where each account's Claude home is (R-ACC-2). */
  dataDir: string
  /** Runs before a start, with the session's account (T21.05: the sign-in check of an account not checked for an hour). */
  beforeLaunch?: (accountId: string) => Promise<void>
  log?: (message: string) => void
  /** Replaced in tests. */
  spawnPty?: () => Promise<SpawnPty>
  locate?: (host: HostEnv) => ClaudeBin
  killTree?: (pid: number, host: HostEnv) => Promise<boolean>
  closeGraceMs?: number
  /** The children of a process with this image name (Windows); replaced in tests. */
  childrenNamed?: (parentPid: number, name: string, host: HostEnv) => Promise<ChildInfo[]>
  /** `process.kill`; replaced in tests. */
  killPid?: (pid: number) => void
  /** A terminal is running for the session (T17.03 starts following its status). */
  onStarted?: (sessionId: string) => void
  /** The terminal ended, by itself or closed, with its exit code (T17.03). */
  onEnded?: (sessionId: string, exitCode: number) => void
}

export interface PtyAttached {
  /** What the terminal printed recently, oldest first (up to 1 MB). */
  buffer: string
  detach(): void
}

export interface PtyManager {
  /** Whether the store has this session; the terminal route refuses ids it does not. */
  known(sessionId: string): boolean
  /** Takes the session's lock and starts (new session) or resumes (it has a transcript) `claude` in a terminal of `cols` x `rows`. Already running is ok. */
  open(sessionId: string, cols: number, rows: number): Promise<OpenResult>
  /** Sends keystrokes to the terminal. False when none runs. */
  write(sessionId: string, data: string): boolean
  resize(sessionId: string, cols: number, rows: number): boolean
  /** Ctrl+C twice, then the tree is killed after 3 s; resolves once the terminal is gone (within 5 s) and the lock is free. */
  close(sessionId: string): Promise<void>
  /** Closes every terminal. */
  closeAll(): Promise<void>
  isOpen(sessionId: string): boolean
  /** After `/clear` or `/resume` in the pane: the session now follows Claude conversation `claudeSessionId`, moved through the lock. False when the terminal is gone, or another owner or another session record holds that id. */
  follow(sessionId: string, claudeSessionId: string): boolean
  /** Output as it comes. Returns how to stop listening; undefined when no terminal runs. */
  onData(sessionId: string, listener: (data: string) => void): (() => void) | undefined
  /** The terminal ended, with its exit code. Returns how to stop listening; undefined when no terminal runs. */
  onExit(sessionId: string, listener: (exitCode: number) => void): (() => void) | undefined
  /** The buffered output, then every later chunk through `listener`, with no gap between. Undefined when no terminal runs. */
  attach(sessionId: string, listener: (data: string) => void): PtyAttached | undefined
}

interface Terminal {
  sessionId: string
  claudeSessionId: string
  pty: PtyProcess
  ring: Ring
  data: Set<(data: string) => void>
  exits: Set<(exitCode: number) => void>
  exited: boolean
  /** The pseudo-terminal was closed (once is enough). */
  released?: boolean
  /** Windows: when the synchronous spawn call began and ended; the pseudo-console host was created inside that window. */
  spawnedBetween?: [number, number]
  /** Resolves when the terminal has ended. */
  gone: Promise<void>
  end: () => void
  closing?: Promise<void>
}

const NOT_HERE: Refusal = { ok: false, status: 404, error: 'That session is not here any more.' }
const ARCHIVED: Refusal = { ok: false, status: 409, error: 'This project is archived. Unarchive it to continue.' }

export function createPtyManager(deps: PtyDeps): PtyManager {
  const { store, lock, owned, log = () => {} } = deps
  const host = deps.host ?? hostEnv()
  const locate = deps.locate ?? claudeBin
  const loadSpawn = deps.spawnPty ?? loadPty
  const kill = deps.killTree ?? killProcessTree
  const graceMs = deps.closeGraceMs ?? CLOSE_GRACE_MS
  const listChildren = deps.childrenNamed ?? childrenNamed
  const killPid = deps.killPid ?? ((pid: number) => process.kill(pid))
  const terminals = new Map<string, Terminal>()
  const opening = new Map<string, Promise<OpenResult>>()
  const logFile = host.env.CC_PTY_LOG

  /** Closes the pseudo-terminal itself (once is enough). It frees what node-pty holds; on Windows that does not include the console host once the shell has ended, which `endConsoleHost` removes. */
  function releasePty(t: Terminal) {
    if (t.released) return
    t.released = true
    try {
      t.pty.kill()
    } catch {
      // Already released or never fully started: nothing left to close.
    }
  }

  /**
   * Windows (BUG-118): ConPTY runs a `conhost.exe --headless` as a child of the helper for each terminal, and node-pty
   * leaves it running once the shell has ended, however it ended. `spawn` is synchronous, so the host is the one
   * created inside that call: among the helper's `conhost.exe` children, the one whose creation time falls in
   * `spawnedBetween` (and is the only one there, so a neighbour or a reused pid is never hit) is ended.
   */
  async function endConsoleHost(t: Terminal) {
    if (!t.spawnedBetween) return
    const [from, to] = t.spawnedBetween
    try {
      const mine = (await listChildren(process.pid, 'conhost.exe', host)).filter((c) => c.createdAt >= from - CREATED_SLACK_MS && c.createdAt <= to + CREATED_SLACK_MS)
      if (mine.length === 1) killPid(mine[0]!.pid)
    } catch {
      // The host already ended with its terminal, or cannot be ended: it goes with the helper.
    }
  }

  /** The terminal ended, by itself or by being closed: everything it held is given back. */
  function finish(t: Terminal, exitCode: number) {
    if (t.exited) return
    t.exited = true
    releasePty(t)
    void endConsoleHost(t)
    if (terminals.get(t.sessionId) === t) terminals.delete(t.sessionId)
    owned.release(t.sessionId)
    lock.release(t.claudeSessionId, 'terminal')
    for (const listener of [...t.exits]) listener(exitCode)
    deps.onEnded?.(t.sessionId, exitCode)
    t.data.clear()
    t.exits.clear()
    t.end()
  }

  /** Whether the terminal has ended within `ms`. */
  function endedWithin(t: Terminal, ms: number): Promise<boolean> {
    let timer: NodeJS.Timeout
    const timeout = new Promise<boolean>((resolve) => (timer = setTimeout(() => resolve(false), ms)))
    return Promise.race([t.gone.then(() => true), timeout]).finally(() => clearTimeout(timer))
  }

  function closeTerminal(t: Terminal): Promise<void> {
    t.closing ??= (async () => {
      if (t.exited) return
      const ended = endedWithin(t, graceMs)
      const write = () => {
        try {
          t.pty.write(CTRL_C)
        } catch {
          // Already ended: the exit is on its way.
        }
      }
      write()
      const second = setTimeout(() => !t.exited && write(), CTRL_C_GAP_MS)
      const stillRunning = !(await ended)
      clearTimeout(second)
      if (!stillRunning) return
      await kill(t.pty.pid, host).catch(() => false)
      if (await endedWithin(t, KILL_WAIT_MS)) return
      // The kill was sent but no exit came: stop waiting, so the lock is free for the next open.
      log(`The terminal of session ${t.sessionId} did not report an exit after it was killed`)
      finish(t, -1)
    })()
    return t.closing
  }

  /**
   * What to run for `claude` with `args`. A test stub (`.mjs`) runs with the Node found on `PATH`, not the helper's own
   * executable: Electron's binary run as Node has no console, so it sees no terminal and the stub would never prompt.
   */
  function launchTarget(exe: string, args: string[]): Launch {
    if (!/\.(mjs|js)$/i.test(exe)) return launchFor(exe, args, host)
    const node = findExecutable('node', host)
    return node ? { command: node, args: [exe, ...args] } : { refused: NO_NODE }
  }

  async function start(sessionId: string, cols: number, rows: number): Promise<OpenResult> {
    const session = store.get().sessions.find((s) => s.id === sessionId)
    if (!session) return NOT_HERE
    const folder = await resolveFolder(session.cwd)
    if (!folder.ok) return refused(MISSING_REASON[folder.reason](session.title))
    await deps.beforeLaunch?.(session.accountId)
    const account = sessionAccount({ store, dataDir: deps.dataDir, host, log }, session)
    if (!account.ok) return account.refusal
    const bin = locate(host)
    if (!bin.found) return refused("Claude Code isn't installed on this machine")
    const taken = lock.acquire(session.claudeSessionId, 'terminal')
    if (!taken.ok) return { ok: false, status: 409, error: taken.reason, reason: taken.reason }

    let t: Terminal | undefined
    try {
      const transcript = await findTranscript(session.claudeSessionId, account.home)
      const args = [transcript !== undefined ? '--resume' : '--session-id', session.claudeSessionId, '--permission-mode', session.permissionMode, ...(session.model ? ['--model', session.model] : []), ...(session.readOnly ? ['--tools', READ_ONLY_TOOLS.join(','), '--allowedTools', READ_ONLY_TOOLS.join(',')] : [])]
      const target = launchTarget(bin.path, args)
      if ('refused' in target) {
        lock.release(session.claudeSessionId, 'terminal')
        return refused(NO_NODE)
      }
      const spawnPty = await loadSpawn()
      const spawnStart = Date.now()
      const pty = spawnPty(target.command, target.args, { name: 'xterm-256color', cols, rows, cwd: folder.path, env: { ...account.env(claudeEnv(host.env, host.platform)), TERM: 'xterm-256color', CC_APP_SESSION: sessionId } })
      const spawnEnd = Date.now()
      let end = () => {}
      const gone = new Promise<void>((resolve) => (end = resolve))
      const made: Terminal = { sessionId, claudeSessionId: session.claudeSessionId, pty, ring: createRing(), data: new Set(), exits: new Set(), exited: false, spawnedBetween: host.platform === 'win32' ? [spawnStart, spawnEnd] : undefined, gone, end }
      t = made
      terminals.set(sessionId, made)
      pty.onData((data) => {
        made.ring.push(data)
        if (logFile) appendLog(logFile, data)
        for (const listener of [...made.data]) listener(data)
      })
      pty.onExit(({ exitCode }) => finish(made, exitCode))
      await owned.register(sessionId, pty.pid)
      // The terminal may have ended while its start time was being read: its pid must not stay on the record.
      if (made.exited) owned.release(sessionId)
      else deps.onStarted?.(sessionId)
      return { ok: true }
    } catch (error) {
      if (t) {
        const started = t
        await kill(started.pty.pid, host).catch(() => false)
        finish(started, -1)
      } else lock.release(session.claudeSessionId, 'terminal')
      log(`Could not start a terminal for session ${sessionId}: ${error instanceof Error ? error.message : String(error)}`)
      return refused("Claude couldn't be started")
    }
  }

  function appendLog(file: string, data: string) {
    try {
      appendFileSync(file, data)
    } catch {
      // A test log that cannot be written is not worth stopping the terminal for.
    }
  }

  async function open(sessionId: string, cols: number, rows: number): Promise<OpenResult> {
    const session = store.get().sessions.find((s) => s.id === sessionId)
    if (session && inArchivedProject(store.get(), session)) return ARCHIVED
    for (;;) {
      const running = terminals.get(sessionId)
      if (running?.closing) {
        await running.closing
        continue
      }
      if (running) {
        resizeTerminal(running, cols, rows)
        return { ok: true }
      }
      const pending = opening.get(sessionId)
      if (pending) return pending
      const attempt = start(sessionId, cols, rows).finally(() => opening.delete(sessionId))
      opening.set(sessionId, attempt)
      return attempt
    }
  }

  /** False when the terminal has ended (the pseudo-terminal refuses a resize then). */
  function resizeTerminal(t: Terminal, cols: number, rows: number): boolean {
    if (t.exited) return false
    try {
      t.pty.resize(cols, rows)
      return true
    } catch {
      return false
    }
  }

  function subscribe<T>(set: Set<T>, listener: T): () => void {
    set.add(listener)
    return () => void set.delete(listener)
  }

  return {
    known: (sessionId) => store.get().sessions.some((s) => s.id === sessionId),
    open,

    write(sessionId, data) {
      const t = terminals.get(sessionId)
      if (!t || t.exited || t.closing) return false
      try {
        t.pty.write(data)
        return true
      } catch {
        return false
      }
    },

    resize(sessionId, cols, rows) {
      const t = terminals.get(sessionId)
      return t !== undefined && resizeTerminal(t, cols, rows)
    },

    async close(sessionId) {
      // No await unless a start is in flight: an `open` that follows must already see the terminal closing.
      const pending = opening.get(sessionId)
      if (pending) await pending.catch(() => undefined)
      const t = terminals.get(sessionId)
      if (t) await closeTerminal(t)
    },

    async closeAll() {
      await Promise.all([...opening.values()].map((attempt) => attempt.catch(() => undefined)))
      await Promise.all([...terminals.values()].map(closeTerminal))
    },

    isOpen: (sessionId) => terminals.has(sessionId),

    follow(sessionId, claudeSessionId) {
      const t = terminals.get(sessionId)
      if (!t || t.exited || t.claudeSessionId === claudeSessionId) return false
      // Another record that holds the id, even an idle one the lock does not see, would be linked twice.
      if (store.get().sessions.some((s) => s.id !== sessionId && s.claudeSessionId === claudeSessionId)) return false
      if (!lock.acquire(claudeSessionId, 'terminal').ok) return false
      lock.release(t.claudeSessionId, 'terminal')
      t.claudeSessionId = claudeSessionId
      store.apply((draft) => {
        const session = draft.sessions.find((s) => s.id === sessionId)
        if (session) session.claudeSessionId = claudeSessionId
      })
      return true
    },

    onData(sessionId, listener) {
      const t = terminals.get(sessionId)
      return t && !t.exited ? subscribe(t.data, listener) : undefined
    },

    onExit(sessionId, listener) {
      const t = terminals.get(sessionId)
      return t && !t.exited ? subscribe(t.exits, listener) : undefined
    },

    attach(sessionId, listener) {
      const t = terminals.get(sessionId)
      if (!t || t.exited) return undefined
      return { buffer: t.ring.text(), detach: subscribe(t.data, listener) }
    },
  }
}
