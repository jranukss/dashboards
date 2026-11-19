/**
 * Starts the helper process (host/main.ts) and learns its port from `hello` on the control pipe
 * (ADR-020). T14.02: the helper is an ordinary child of the app; T20.01 detaches and adopts it.
 */
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { askHello } from '../server/host/control.ts'
import type { Hello } from '../server/host/control.ts'

/** How long the app waits for the helper to answer `hello` before it shows the reason. */
export const HELLO_TIMEOUT_MS = 10_000
const RETRY_MS = 100
const STDERR_TAIL = 400

export interface HelperExit {
  code: number | null
  signal: NodeJS.Signals | null
  /** The last of what the helper wrote to its error output, one line. */
  stderr: string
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

function describeExit({ code, signal, stderr }: HelperExit): string {
  const how = signal ? `stopped by ${signal}` : `exited with code ${code}`
  return stderr ? `it ${how}: ${stderr}` : `it ${how}`
}

export interface Helper {
  hello: Hello
  stop(): void
}

export interface StartOptions {
  /** The executable that runs the helper: the app's own (`process.execPath`) under ELECTRON_RUN_AS_NODE. */
  execPath: string
  hostEntry: string
  pipe: string
  env: NodeJS.ProcessEnv
  timeoutMs?: number
  start?: typeof spawn
}

/** Spawns the helper and waits for its `hello`. Rejects with an Error whose message is the reason, after stopping the child. */
export async function startHelper({ execPath, hostEntry, pipe, env, timeoutMs = HELLO_TIMEOUT_MS, start = spawn }: StartOptions): Promise<Helper> {
  // stdio[3] is an IPC channel: the helper exits when it closes, so a killed app leaves nothing behind.
  const child: ChildProcess = start(execPath, [hostEntry], { env: { ...env, ELECTRON_RUN_AS_NODE: '1' }, stdio: ['ignore', 'ignore', 'pipe', 'ipc'], windowsHide: true })
  let stderr = ''
  child.stderr?.on('data', (chunk: Buffer) => {
    stderr = (stderr + chunk.toString()).slice(-STDERR_TAIL)
  })
  const exited = new Promise<HelperExit>((resolve) => {
    child.once('exit', (code, signal) => resolve({ code, signal, stderr: stderr.replace(/\s+/g, ' ').trim() }))
    child.once('error', (e) => resolve({ code: null, signal: null, stderr: e.message }))
  })
  const stop = () => {
    child.kill()
  }
  try {
    const hello = await readHello(pipe, timeoutMs, exited)
    return { hello, stop }
  } catch (e) {
    stop()
    throw e
  }
}
