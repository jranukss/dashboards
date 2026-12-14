/**
 * The one way to run `claude -p` for a single answer (ADR-006): the Assistant, the command bar, the
 * calendar and general conversations. It owns the lean flags (R-NB-1), the timeout, the error reason
 * and the cost log. Arguments are arrays, the prompt goes on stdin, the system prompt goes in a temporary
 * file (`--system-prompt-file`, never in the arguments: Windows caps a command line at about 32,000
 * characters), and a timeout ends the whole tree.
 */
import { randomUUID } from 'node:crypto'
import { mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { logServer } from '../host/log.ts'
import { killTree, spawnChild } from '../host/processes.ts'
import { appendCost } from './costlog.ts'

/** What each kind of call may use. `--bare` is never passed: it would skip the account login the calendar needs. */
const PRESETS = {
  lean: ['--tools', '', '--strict-mcp-config', '--disable-slash-commands'],
  calendar: ['--tools', '', '--disable-slash-commands', '--allowedTools', 'mcp__claude_ai_Google_Calendar__list_events', 'mcp__claude_ai_Google_Calendar__list_calendars'],
  chat: ['--allowedTools', 'Read', 'Glob', 'Grep', 'WebSearch', 'WebFetch'],
} as const

export type Preset = keyof typeof PRESETS

/** The most output read from one call (ADR-006). */
export const MAX_OUTPUT_BYTES = 8 * 1024 * 1024
/** The longest error reason taken from raw output. */
const MAX_REASON_CHARS = 500
/** How long to wait for a killed process to exit before giving up on it. */
const EXIT_WAIT_MS = 3000

/** Why a call failed. `cli-error` and `exit` carry the CLI's own output in their message; the others have fixed text. */
export type CliErrorKind = 'cli-error' | 'exit' | 'timeout' | 'too-large' | 'spawn' | 'prompt-file' | 'prompt-file-rejected'

/** A failed call: `message` is the reason to show; `kind` and `exitCode` are safe to log (the message of `cli-error` and `exit` may echo input). */
export class CliError extends Error {
  readonly kind: CliErrorKind
  readonly exitCode: number | null

  constructor(kind: CliErrorKind, message: string, exitCode: number | null = null) {
    super(message)
    this.name = 'CliError'
    this.kind = kind
    this.exitCode = exitCode
  }
}

/** What to log for a failure: the kind and exit code when the message is the CLI's own output, else the fixed message. Never the output. */
export function describeFailure(error: unknown): string {
  if (error instanceof CliError && (error.kind === 'cli-error' || error.kind === 'exit')) return `${error.kind} (exit ${error.exitCode ?? 'none'})`
  return error instanceof Error ? error.message : String(error)
}

interface CallBase {
  /** Added after the preset flags, e.g. `--session-id <id>`. */
  args?: readonly string[]
  cwd: string
  prompt: string
  /** A JSON schema for `--json-schema`; the answer comes back as `structuredOutput`. */
  schema?: object
  model?: string
  timeoutMs: number
  /** What the cost log calls this call: `assistant`, `command-bar`, `calendar`, `conversation`. */
  kind: string
}

/** `lean` must give its system prompt: without one the call carries the default one and costs far more (R-NB-1). */
export type PrintJsonOptions = CallBase & ({ preset: 'lean'; systemPrompt: string } | { preset: 'calendar' | 'chat'; systemPrompt?: string })

/** Where `claude` is and where the cost log goes. */
export interface ClaudeContext {
  bin: string
  dataDir: string
  env?: NodeJS.ProcessEnv
  /** The Claude home the call runs on, where its transcript is; the caller's own when absent (T21.03). */
  home?: string
  now?: () => Date
}

export interface ClaudeAnswer {
  /** The `structured_output` of a call with a schema. */
  structuredOutput?: unknown
  /** The plain `result` text. */
  text: string
  sessionId?: string
  totalCostUsd: number
}

interface Usage {
  input_tokens?: number
  output_tokens?: number
}

interface CliResult {
  is_error?: boolean
  result?: unknown
  session_id?: string
  structured_output?: unknown
  total_cost_usd?: unknown
  usage?: Usage
}

interface Finished {
  result: CliResult
  code: number | null
  stderr: string
}

/** Where the system prompt files of running calls live, under the data folder. */
export const PROMPT_DIR = 'tmp'
/** What the helper says when the installed Claude Code predates `--system-prompt-file`. */
export const PROMPT_FILE_REJECTED = 'Claude CLI does not accept --system-prompt-file; update Claude Code'

/** The flags of one call, in the order they are passed. `systemPromptFile` is the path of the file holding the system prompt. */
export function buildArgs(options: Pick<CallBase, 'args' | 'schema' | 'model'> & { preset: Preset; systemPromptFile?: string }): string[] {
  if (options.preset === 'lean' && !options.systemPromptFile) throw new Error('The lean preset needs a system prompt')
  const args = ['-p', '--output-format', 'json', ...PRESETS[options.preset]]
  if (options.systemPromptFile) args.push('--system-prompt-file', options.systemPromptFile)
  if (options.model) args.push('--model', options.model)
  if (options.schema) args.push('--json-schema', JSON.stringify(options.schema))
  args.push(...(options.args ?? []))
  return args
}

/** Runs one call and resolves with the answer, or rejects with an Error whose message is the reason to show. Every call is logged. */
export async function printJson(options: PrintJsonOptions, context: ClaudeContext): Promise<ClaudeAnswer> {
  const now = context.now ?? (() => new Date())
  const startedAt = Date.now()
  let result: CliResult | undefined
  try {
    const finished = await run(options, context)
    result = finished.result
    const text = typeof result.result === 'string' ? result.result : ''
    if (result.is_error) throw new CliError('cli-error', clip(text || 'Claude reported an error'), finished.code)
    if (finished.code !== 0) throw new CliError('exit', clip(finished.stderr || text || `Claude stopped with exit code ${finished.code}`), finished.code)
    return { structuredOutput: result.structured_output, text, sessionId: result.session_id, totalCostUsd: cost(result) }
  } finally {
    await appendCost(context.dataDir, {
      at: now().toISOString(),
      kind: options.kind,
      model: options.model ?? null,
      ms: Date.now() - startedAt,
      total_cost_usd: result ? cost(result) : 0,
      input_tokens: result?.usage?.input_tokens ?? 0,
      output_tokens: result?.usage?.output_tokens ?? 0,
    })
  }
}

const cost = (result: CliResult): number => (typeof result.total_cost_usd === 'number' ? result.total_cost_usd : 0)

const clip = (text: string): string => {
  const trimmed = text.trim()
  return trimmed.length > MAX_REASON_CHARS ? `${trimmed.slice(0, MAX_REASON_CHARS)}...` : trimmed
}

/**
 * Removes the `prompt-*.txt` files in `<dataDir>/tmp` that are older than `olderThanMs`: what a crashed call left behind.
 * A younger file may belong to a call of another server running now, so it stays. Nothing else in the folder is touched,
 * and a missing folder or a file that cannot be read or removed is skipped. Logs the two counts.
 */
export async function sweepPromptFiles(dataDir: string, { olderThanMs = 60_000, now = Date.now }: { olderThanMs?: number; now?: () => number } = {}): Promise<void> {
  const dir = path.join(dataDir, PROMPT_DIR)
  const names = (await readdir(dir).catch(() => [])).filter((n) => /^prompt-.*\.txt$/.test(n))
  let removed = 0
  let skipped = 0
  for (const name of names) {
    const file = path.join(dir, name)
    try {
      const info = await stat(file)
      if (!info.isFile()) throw new Error('not a file')
      if (now() - info.mtimeMs <= olderThanMs) continue
      await rm(file)
      removed++
    } catch {
      skipped++
    }
  }
  if (removed || skipped) await logServer(dataDir, 'claude', `swept leftover prompt files: ${removed} removed, ${skipped} skipped`)
}

/** Runs the process with the system prompt (if any) in a private temporary file that is removed however the call ends. */
async function run(options: PrintJsonOptions, context: ClaudeContext): Promise<Finished> {
  if (!options.systemPrompt) return spawnAndWait(options, context)
  const dir = path.join(context.dataDir, PROMPT_DIR)
  const file = path.join(dir, `prompt-${randomUUID()}.txt`)
  try {
    await mkdir(dir, { recursive: true, mode: 0o700 })
    await writeFile(file, options.systemPrompt, { encoding: 'utf8', flag: 'wx', mode: 0o600 })
  } catch (error) {
    await rm(file, { force: true }).catch(() => {})
    throw new CliError('prompt-file', `Couldn't prepare the system prompt: ${(error as NodeJS.ErrnoException).code ?? 'write failed'}`)
  }
  try {
    return await spawnAndWait(options, context, file)
  } finally {
    await rm(file, { force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {})
  }
}

function spawnAndWait(options: PrintJsonOptions, context: ClaudeContext, systemPromptFile?: string): Promise<Finished> {
  return new Promise((resolve, reject) => {
    const child = spawnChild(context.bin, buildArgs({ ...options, systemPromptFile }), { cwd: options.cwd, stdin: options.prompt, env: context.env })
    const out: Buffer[] = []
    const err: Buffer[] = []
    let size = 0
    let settled = false
    const closed = new Promise<void>((done) => child.once('close', () => done()))
    /** Ends the tree and waits (bounded) until the process has exited and let go of its folder. */
    const stop = async (): Promise<void> => {
      if (child.pid) await killTree(child.pid)
      await Promise.race([closed, new Promise((r) => setTimeout(r, EXIT_WAIT_MS).unref())])
    }
    const finish = (fn: () => void) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      fn()
    }
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      const reason = new CliError('timeout', `Claude didn't answer within ${options.timeoutMs / 1000} s`)
      void stop().then(() => reject(reason))
    }, options.timeoutMs)

    child.stdout?.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_OUTPUT_BYTES) {
        if (settled) return
        finish(() => {})
        const reason = new CliError('too-large', 'Claude answered with more than 8 MB')
        void stop().then(() => reject(reason))
        return
      }
      out.push(chunk)
    })
    child.stderr?.on('data', (chunk: Buffer) => err.push(chunk))
    child.on('error', (error: NodeJS.ErrnoException) => finish(() => reject(new CliError('spawn', `Couldn't start Claude: ${error.code ?? error.message}`))))
    child.on('close', (code) => {
      finish(() => {
        const stdout = Buffer.concat(out).toString('utf8')
        const stderr = Buffer.concat(err).toString('utf8').trim()
        if (systemPromptFile && /unknown option/i.test(stderr) && stderr.includes('system-prompt-file')) return reject(new CliError('prompt-file-rejected', PROMPT_FILE_REJECTED, code))
        const result = lastJson(stdout)
        if (result) return resolve({ result, code, stderr })
        reject(new CliError('exit', clip(stderr || stdout) || `Claude stopped with exit code ${code}`, code))
      })
    })
  })
}

/** The last line of `text` that is a JSON object, or undefined. */
function lastJson(text: string): CliResult | undefined {
  const lines = text.split('\n')
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!.trim()
    if (!line.startsWith('{')) continue
    try {
      const value: unknown = JSON.parse(line)
      if (value && typeof value === 'object') return value as CliResult
    } catch {
      // Not the result line; look at the one before.
    }
  }
  return undefined
}
