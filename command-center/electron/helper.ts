/**
 * Starts or adopts the helper process (host/main.ts, ADR-020, T20.01). The helper is detached: it outlives
 * the app, so on every launch `ensureHelper` first asks `hello` on the control pipe and adopts a helper that
 * answers. Only when nothing listens does it start one. "Can't tell" (a timeout, a permission error) is never
 * treated as "not running": it is reported and no second helper is started.
 *
 * T20.02: `superviseHelper` keeps a connection on the control pipe while the app runs and brings a helper that dies back.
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
  if (found?.protocol === PROTOCOL) return { hello: found, adopted: true }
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

/** Asks a helper of another protocol to stop and waits until the pipe is free. */
async function replace(old: Hello, { pipe, stopWaitMs = STOP_WAIT_MS, stop = askStop, ask = askHello }: EnsureOptions) {
  try {
    await stop(pipe)
  } catch (e) {
    if (!(e instanceof ProbeError) || e.kind !== 'absent') throw new HelperError('cannot-tell', (e as Error).message)
  }
  const deadline = Date.now() + stopWaitMs
  while (Date.now() < deadline) {
    try {
      await ask(pipe, PROBE_MS)
    } catch (e) {
      if (e instanceof ProbeError && e.kind === 'absent') return
    }
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS))
  }
  throw new HelperError('start-failed', `the helper that was running (version ${old.version}, protocol ${old.protocol}) did not stop`)
}

/** Spawns the detached helper and waits for its `hello`. A helper that never answers is ended: it is ours. */
async function launch({ execPath, hostEntry, pipe, env, timeoutMs = HELLO_TIMEOUT_MS, start = spawn, ask = askHello }: EnsureOptions): Promise<Hello> {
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
    throw new HelperError('start-failed', (e as Error).message)
  }
}

/** The pipe connection main keeps while the app runs: it closes when the helper's process ends, by a crash or on purpose. */
export interface Watch {
  close(): void
}

/** Connects to `pipe` and calls `onClose` once when the connection ends, also when nothing listens. `close()` ends it without a call. */
export function openWatch(pipe: string, onClose: () => void): Watch {
  const socket = createConnection(pipe)
  let wanted = true
  socket.on('error', () => {})
  socket.once('close', () => wanted && onClose())
  return {
    close() {
      wanted = false
      socket.destroy()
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
  watch?: (pipe: string, onClose: () => void) => Watch
  /** A new helper is running (it has a new port and token). */
  onRestarted: (helper: Helper) => void
  /** The helper will not be restarted: it kept dying, or the restart itself failed, with the reason in words. */
  onGiveUp: (kind: GiveUp, reason: string) => void
  restartDelayMs?: number
  maxRestarts?: number
  windowMs?: number
}

export interface Supervisor {
  /** The next close of the pipe is on purpose (main asked the helper to stop): not a crash. */
  expectExit(): void
  /** Stops watching. */
  stop(): void
}

/**
 * While the app runs, a helper that dies is started again, at most `maxRestarts` times in `windowMs`; the next death
 * after that is reported instead (ADR-020 Crashes). Nothing here needs a window: on macOS the app keeps running with
 * none, and a crash then is handled the same way (ADR-021). Call it once the helper is up.
 */
export function superviseHelper({ pipe, ensure, watch = openWatch, onRestarted, onGiveUp, restartDelayMs = RESTART_DELAY_MS, maxRestarts = MAX_RESTARTS, windowMs = RESTART_WINDOW_MS }: SuperviseOptions): Supervisor {
  let deaths: number[] = []
  let current: Watch | undefined
  let expected = false
  let stopped = false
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
    current = watch(pipe, died)
  }
  attach()
  return {
    expectExit() {
      expected = true
    },
    stop() {
      stopped = true
      clearTimeout(timer)
      current?.close()
    },
  }
}
