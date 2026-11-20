/**
 * Starts or adopts the helper process (host/main.ts, ADR-020, T20.01). The helper is detached: it outlives
 * the app, so on every launch `ensureHelper` first asks `hello` on the control pipe and adopts a helper that
 * answers. Only when nothing listens does it start one. "Can't tell" (a timeout, a permission error) is never
 * treated as "not running": it is reported and no second helper is started.
 */
import { spawn } from 'node:child_process'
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
