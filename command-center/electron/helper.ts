/**
 * Starts or adopts the helper process (host/main.ts, ADR-020, T20.01). The helper is detached: it outlives
 * the app, so on every launch `ensureHelper` first asks `hello` on the control pipe and adopts a helper that
 * answers. Only when nothing listens does it start one. "Can't tell" (a timeout, a permission error) is never
 * treated as "not running": it is reported and no second helper is started.
 *
 * T20.02: `superviseHelper` keeps a connection on the control pipe while the app runs and brings a helper that dies back.
 *
 * T20.03: a helper of another app version is replaced when it is idle and adopted, with the update flag up, when it is busy
 * (`watchOutdated` replaces it later, once it is idle). `stopAndWait` is the stop that Restart, the replacement and `--stop-helper` share.
 */
import { spawn } from 'node:child_process'
import { createConnection } from 'node:net'
import { askHello, askStop, PROTOCOL, ProbeError } from '../server/host/control.ts'
import type { Hello } from '../server/host/control.ts'

/** How long the app waits for a new helper to answer `hello` before it shows the reason. */
export const HELLO_TIMEOUT_MS = 10_000
/** How long a helper of another protocol gets to leave after `stop`. */
export const STOP_WAIT_MS = 5_000
const PROBE_MS = 2_000
const RETRY_MS = 100
/** A pushed line longer than this is not the helper's: the subscription is dropped (and the crash watch restarts it like any close). */
const MAX_PUSH_LINE = 16_384

export interface HelperExit {
  code: number | null
  signal: NodeJS.Signals | null
  /** The system's reason when the process could not be started at all. */
  error?: string
}

/** Asks `hello` until it answers. Rejects with the reason once `timeoutMs` passes or `exited` resolves first. */
export async function readHello(pipe: string, timeoutMs: number, exited: Promise<HelperExit>, ask: (pipe: string) => Promise<Hello> = askHello): Promise<Hello> {
  const deadline = Date.now() + timeoutMs
  let gone: HelperExit | undefined
  void exited.then((exit) => (gone = exit))
  let lastError = 'no answer'
  while (Date.now() < deadline) {
    if (gone) throw new Error(describeExit(gone))
    try {
      return await ask(pipe)
    } catch (e) {
      lastError = (e as Error).message
    }
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS))
  }
  if (gone) throw new Error(describeExit(gone))
  throw new Error(`it did not answer within ${Math.round(timeoutMs / 1000)} seconds (${lastError})`)
}

function describeExit({ code, signal, error }: HelperExit): string {
  if (error) return `it could not be started: ${error}`
  return signal ? `it stopped by ${signal}` : `it exited with code ${code}`
}

/** `start-failed`: no helper could be started (C-HLP-12). `cannot-tell`: the pipe could not be read, so none was started (C-HLP-14). */
export type HelperFailure = 'start-failed' | 'cannot-tell'

export class HelperError extends Error {
  readonly kind: HelperFailure
  constructor(kind: HelperFailure, message: string) {
    super(message)
    this.kind = kind
  }
}

export interface Helper {
  hello: Hello
  /** True when the helper was already running. */
  adopted: boolean
  /** Set when the helper runs another version of the app and is busy: it was kept, and the update banner offers the restart (C-HLP-16). `sessions` is how many it is working or waiting on. */
  outdated?: { sessions: number }
}

export interface EnsureOptions {
  /** The executable that runs the helper: the app's own (`process.execPath`) under ELECTRON_RUN_AS_NODE. */
  execPath: string
  hostEntry: string
  pipe: string
  env: NodeJS.ProcessEnv
  timeoutMs?: number
  stopWaitMs?: number
  start?: typeof spawn
  ask?: (pipe: string, timeoutMs?: number) => Promise<Hello>
  stop?: (pipe: string) => Promise<void>
  /** The app's version. A helper of this protocol that reports another one is replaced when idle and kept, flagged, when busy. Left out: no comparison. */
  version?: string
  /** How many sessions the helper is working or waiting on; undefined when that cannot be read. */
  activity?: (hello: Hello) => Promise<number | undefined>
  /** Called once, before `launch` throws, with how the helper the app started ended (its pid and the reason). Never carries a token, the environment or note text. */
  log?: (message: string) => void
}

/** The running helper, adopted, or a new one. Rejects with a HelperError whose message is the reason. */
export async function ensureHelper(options: EnsureOptions): Promise<Helper> {
  const { pipe, timeoutMs = HELLO_TIMEOUT_MS, ask = askHello } = options
  let found: Hello | undefined
  try {
    found = await ask(pipe, PROBE_MS)
  } catch (e) {
    const kind = e instanceof ProbeError ? e.kind : 'cannot-tell'
    if (kind === 'cannot-tell') throw new HelperError('cannot-tell', (e as Error).message)
    // A helper that is still starting is waited for, never replaced.
    if (kind === 'starting') found = await waitFor(() => readHello(pipe, timeoutMs, new Promise(() => undefined), ask))
  }
  if (found?.protocol === PROTOCOL) {
    if (!options.version || found.version === options.version) return { hello: found, adopted: true }
    // Another version of the app: an idle helper is replaced without a word; one that is busy, or whose state cannot be read, is never stopped on a guess.
    const sessions = await (options.activity ?? readActivity)(found)
    if (sessions !== 0) return { hello: found, adopted: true, outdated: { sessions: sessions ?? 0 } }
  }
  if (found) await replace(found, options)
  return { hello: await launch(options), adopted: false }
}

async function waitFor(read: () => Promise<Hello>): Promise<Hello> {
  try {
    return await read()
  } catch (e) {
    throw new HelperError('start-failed', (e as Error).message)
  }
}

export interface StopOptions {
  stop?: (pipe: string) => Promise<void>
  ask?: (pipe: string, timeoutMs?: number) => Promise<Hello>
  /** How long the pipe gets to go away after `stop`. */
  waitMs?: number
}

/** The helper's own count of what it works or waits on, from `GET /api/host`; undefined when it does not answer (an older helper has no such route). */
export async function readActivity(hello: Hello, get: typeof fetch = fetch): Promise<number | undefined> {
  try {
    const reply = await get(`http://127.0.0.1:${hello.port}/api/host`, { signal: AbortSignal.timeout(PROBE_MS) })
    if (!reply.ok) return undefined
    const { activeSessions } = (await reply.json()) as { activeSessions?: unknown }
    return typeof activeSessions === 'number' && Number.isInteger(activeSessions) && activeSessions >= 0 ? activeSessions : undefined
  } catch {
    return undefined
  }
}

/** Asks the helper on `pipe` to stop and waits until the pipe is free. Nothing listening counts as stopped. Rejects with a HelperError: `cannot-tell` when it could not be told, `start-failed` when it is still there after `waitMs`. */
export async function stopAndWait(pipe: string, { stop = askStop, ask = askHello, waitMs = STOP_WAIT_MS }: StopOptions = {}): Promise<void> {
  try {
    await stop(pipe)
  } catch (e) {
    if (!(e instanceof ProbeError) || e.kind !== 'absent') throw new HelperError('cannot-tell', (e as Error).message)
  }
  const deadline = Date.now() + waitMs
  while (Date.now() < deadline) {
    try {
      await ask(pipe, PROBE_MS)
    } catch (e) {
      if (e instanceof ProbeError && e.kind === 'absent') return
    }
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS))
  }
  throw new HelperError('start-failed', 'the helper did not stop')
}

/** Stops the helper that is running, of another protocol or another version, and waits until the pipe is free. */
async function replace(old: Hello, { pipe, stopWaitMs, stop, ask }: EnsureOptions) {
  try {
    await stopAndWait(pipe, { stop, ask, waitMs: stopWaitMs })
  } catch (e) {
    if (e instanceof HelperError && e.kind === 'start-failed') throw new HelperError('start-failed', `the helper that was running (version ${old.version}, protocol ${old.protocol}) did not stop`)
    throw e
  }
}

/** Spawns the detached helper and waits for its `hello`. A helper that never answers is ended: it is ours. */
async function launch({ execPath, hostEntry, pipe, env, timeoutMs = HELLO_TIMEOUT_MS, start = spawn, ask = askHello, log }: EnsureOptions): Promise<Hello> {
  const child = start(execPath, [hostEntry], { env: { ...env, ELECTRON_RUN_AS_NODE: '1' }, detached: true, stdio: 'ignore', windowsHide: true })
  child.unref()
  const exited = new Promise<HelperExit>((resolve) => {
    child.once('exit', (code, signal) => resolve({ code, signal }))
    child.once('error', (e) => resolve({ code: null, signal: null, error: e.message }))
  })
  try {
    return await readHello(pipe, timeoutMs, exited, ask)
  } catch (e) {
    child.kill()
    const reason = (e as Error).message
    log?.(`the app started a helper (${child.pid === undefined ? 'no pid' : `pid ${child.pid}`}); ${startFailure(reason)}`)
    throw new HelperError('start-failed', reason)
  }
}

/** The log line's ending for a helper the app started and gave up on: a helper that left says it left before answering; one that stayed silent says the app ended it. */
function startFailure(reason: string): string {
  if (reason.startsWith('it did not answer')) return `${reason}, so the app ended it`
  return reason.startsWith('it exited') || reason.startsWith('it stopped') ? `${reason} before it answered` : reason
}

/** The pipe connection main keeps while the app runs: it closes when the helper's process ends, by a crash or on purpose. */
export interface Watch {
  close(): void
}

/** What the helper pushes to a subscriber (T20.09): the numbers the tray shows, one `notify` per question and per finished turn, and the notice that it ends on purpose. */
export type HelperPush =
  | { cmd: 'attention'; waiting: number; working: number; notify: boolean }
  | { cmd: 'notify'; kind: 'waiting' | 'finished'; sessionId: string; taskId?: string; title: string; project?: string; line?: string; archived: boolean }
  | { cmd: 'exiting'; reason: 'idle' | 'stop' }

const count = (value: unknown) => Number.isInteger(value) && (value as number) >= 0

/** One line the helper sent, or undefined when it is not a push this app knows (nothing in it is trusted further than its shape). */
export function parsePush(line: string): HelperPush | undefined {
  let push: Record<string, unknown>
  try {
    push = JSON.parse(line) as Record<string, unknown>
  } catch {
    return undefined
  }
  if (typeof push !== 'object' || push === null) return undefined
  if (push.cmd === 'attention' && count(push.waiting) && count(push.working) && typeof push.notify === 'boolean') return { cmd: 'attention', waiting: push.waiting as number, working: push.working as number, notify: push.notify }
  if (push.cmd === 'exiting' && (push.reason === 'idle' || push.reason === 'stop')) return { cmd: 'exiting', reason: push.reason }
  if (push.cmd === 'notify' && (push.kind === 'waiting' || push.kind === 'finished') && typeof push.sessionId === 'string' && typeof push.title === 'string' && typeof push.archived === 'boolean' && (push.taskId === undefined || typeof push.taskId === 'string') && (push.project === undefined || typeof push.project === 'string') && (push.line === undefined || typeof push.line === 'string')) {
    return { cmd: 'notify', kind: push.kind, sessionId: push.sessionId, ...(push.taskId === undefined ? {} : { taskId: push.taskId }), title: push.title, ...(push.project === undefined ? {} : { project: push.project }), ...(push.line === undefined ? {} : { line: push.line }), archived: push.archived }
  }
  return undefined
}

/**
 * Connects to `pipe` and calls `onClose` once when the connection ends, also when nothing listens. `close()` ends it without a call. With `onPush` the
 * connection also subscribes (T20.09): every push the helper writes is parsed and passed on, in order, before the close that may follow it.
 */
export function openWatch(pipe: string, onClose: () => void, onPush?: (push: HelperPush) => void): Watch {
  const socket = createConnection(pipe)
  let wanted = true
  socket.on('error', () => {})
  socket.once('close', () => wanted && onClose())
  if (onPush) {
    socket.setEncoding('utf8')
    socket.once('connect', () => socket.write('{"cmd":"subscribe"}\n'))
    let pending = ''
    socket.on('data', (chunk: string) => {
      pending += chunk
      let end: number
      while ((end = pending.indexOf('\n')) !== -1) {
        const push = parsePush(pending.slice(0, end))
        pending = pending.slice(end + 1)
        if (push && wanted) onPush(push)
      }
      if (pending.length > MAX_PUSH_LINE) socket.destroy()
    })
  }
  return {
    close() {
      wanted = false
      socket.destroy()
    },
  }
}

/** How often the app looks at a busy helper of an old version to see whether it can be replaced. */
export const OUTDATED_CHECK_MS = 30_000

export interface Outdated {
  /** True while an old helper is kept (the update banner shows). */
  pending: boolean
  /** What it is working or waiting on. */
  sessions: number
}

export interface WatchOutdatedOptions {
  /** How many sessions the old helper works or waits on now; undefined when that cannot be read. */
  sessions: number
  read: () => Promise<number | undefined>
  /** Stops the old helper and starts the new one. */
  replace: () => Promise<void>
  onChange: (state: Outdated) => void
  intervalMs?: number
}

/**
 * While an old helper is kept, looks at it every 30 s and replaces it, silently, as soon as it is idle: two versions never run longer
 * than they need to (flows/background-helper.md section 4). Calls `onChange` at once with the flag up, when the count changes, and once more
 * with it down after the replacement. A helper that cannot be read, or a replacement that fails, is left for the next look.
 */
export function watchOutdated({ sessions, read, replace, onChange, intervalMs = OUTDATED_CHECK_MS }: WatchOutdatedOptions): { stop(): void } {
  let shown = sessions
  let checking = false
  let done = false
  onChange({ pending: true, sessions })
  const timer = setInterval(() => {
    if (checking) return
    checking = true
    void look().finally(() => (checking = false))
  }, intervalMs)
  timer.unref()

  async function look() {
    try {
      const now = await read()
      if (done || now === undefined) return
      if (now > 0) {
        if (now !== shown) onChange({ pending: true, sessions: (shown = now) })
        return
      }
      await replace()
      if (done) return
      done = true
      clearInterval(timer)
      onChange({ pending: false, sessions: 0 })
    } catch {
      // The old helper did not leave this time: the flag stays and the next look tries again.
    }
  }
  return {
    stop() {
      done = true
      clearInterval(timer)
    },
  }
}

/** How long the app waits after the helper died before it starts another, how many restarts it allows in `RESTART_WINDOW_MS`. */
export const RESTART_DELAY_MS = 500
export const MAX_RESTARTS = 3
export const RESTART_WINDOW_MS = 60_000

export type GiveUp = HelperFailure | 'keeps-stopping'

export interface SuperviseOptions {
  pipe: string
  /** Adopts or starts a helper: `ensureHelper` with the app's options. */
  ensure: () => Promise<Helper>
  watch?: (pipe: string, onClose: () => void, onPush?: (push: HelperPush) => void) => Watch
  /** A new helper is running (it has a new port and token). */
  onRestarted: (helper: Helper) => void
  /** The helper will not be restarted: it kept dying, or the restart itself failed, with the reason in words. */
  onGiveUp: (kind: GiveUp, reason: string) => void
  /** Everything the helper pushes on the watch (T20.09), `exiting` too: that one is also taken as a stop on purpose, so no restart follows it. */
  onPush?: (push: HelperPush) => void
  /** The watch of the helper that was shown is gone (it ended, was stopped or replaced): what it told is no longer true until the next helper's first `attention`. */
  onDisconnect?: () => void
  restartDelayMs?: number
  maxRestarts?: number
  windowMs?: number
}

export interface Supervisor {
  /** The next close of the pipe is on purpose (main asked the helper to stop): not a crash. */
  expectExit(): void
  /** Stops the helper with `stopOld` and starts another at once (Stop background helper, Restart now): not a crash, so it never counts towards giving up. Resolves with the new helper; a failure is reported through `onGiveUp` too. */
  replace(stopOld: () => Promise<void>): Promise<Helper>
  /**
   * Try again on the whole-window page (T20.05): forgets the deaths counted so far (once), adopts or starts a helper, watches it and calls `onRestarted`. A failure rejects with its
   * reason and is not reported through `onGiveUp`: the page that asked shows it.
   */
  retry(): Promise<Helper>
  /**
   * Quit and stop Claude (T20.06): until the returned function is called, the helper going away is not a crash and nothing starts another. Released after a failed
   * attempt, the normal rules resume: a helper that died meanwhile is handled as the crash it is.
   */
  hold(): () => void
  /** Stops watching. */
  stop(): void
}

/**
 * While the app runs, a helper that dies is started again, at most `maxRestarts` times in `windowMs`; the next death
 * after that is reported instead (ADR-020 Crashes). Nothing here needs a window: on macOS the app keeps running with
 * none, and a crash then is handled the same way (ADR-021). Call it once the helper is up.
 */
export function superviseHelper({ pipe, ensure, watch = openWatch, onRestarted, onGiveUp, onPush, onDisconnect, restartDelayMs = RESTART_DELAY_MS, maxRestarts = MAX_RESTARTS, windowMs = RESTART_WINDOW_MS }: SuperviseOptions): Supervisor {
  let deaths: number[] = []
  let current: Watch | undefined
  let expected = false
  let stopped = false
  let held = false
  let diedWhileHeld = false
  let timer: NodeJS.Timeout | undefined

  async function restart() {
    timer = undefined
    try {
      const helper = await ensure()
      if (stopped) return
      attach()
      onRestarted(helper)
    } catch (e) {
      if (!stopped) onGiveUp(e instanceof HelperError ? e.kind : 'start-failed', (e as Error).message)
    }
  }

  function died() {
    if (stopped) return
    onDisconnect?.()
    if (held) {
      diedWhileHeld = true
      return
    }
    if (expected) {
      expected = false
      return
    }
    const now = Date.now()
    deaths = [...deaths.filter((at) => now - at < windowMs), now]
    if (deaths.length > maxRestarts) return onGiveUp('keeps-stopping', `It stopped ${maxRestarts} times in a minute, so Command Center stopped restarting it.`)
    timer = setTimeout(() => void restart(), restartDelayMs)
  }

  function attach() {
    current = watch(pipe, died, (push) => {
      if (push.cmd === 'exiting') expected = true
      onPush?.(push)
    })
  }
  attach()
  return {
    expectExit() {
      expected = true
    },
    hold() {
      held = true
      return () => {
        if (!held) return
        held = false
        if (diedWhileHeld) {
          diedWhileHeld = false
          died()
        }
      }
    },
    async retry() {
      clearTimeout(timer)
      current?.close()
      onDisconnect?.()
      deaths = []
      const helper = await ensure()
      if (!stopped) {
        attach()
        onRestarted(helper)
      }
      return helper
    },
    async replace(stopOld) {
      clearTimeout(timer)
      current?.close()
      onDisconnect?.()
      try {
        await stopOld()
        const helper = await ensure()
        attach()
        onRestarted(helper)
        return helper
      } catch (e) {
        onGiveUp(e instanceof HelperError ? e.kind : 'start-failed', (e as Error).message)
        throw e
      }
    },
    stop() {
      stopped = true
      clearTimeout(timer)
      current?.close()
    },
  }
}
