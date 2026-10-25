/**
 * The one way to run `claude -p` for a single answer (ADR-006): the Assistant, the command bar, the
 * calendar and general conversations. It owns the lean flags (R-NB-1), the timeout, the error reason
 * and the cost log. Arguments are arrays, the prompt goes on stdin, and a timeout ends the whole tree.
 */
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
const MAX_OUTPUT_BYTES = 8 * 1024 * 1024

export interface PrintJsonOptions {
  /** Added after the preset flags, e.g. `--system-prompt <s>` or `--session-id <id>`. */
  args?: readonly string[]
  cwd: string
  prompt: string
  preset: Preset
  /** A JSON schema for `--json-schema`; the answer comes back as `structuredOutput`. */
  schema?: object
  model?: string
  timeoutMs: number
  /** What the cost log calls this call: `assistant`, `command-bar`, `calendar`, `conversation`. */
  kind: string
}

/** Where `claude` is and where the cost log goes. */
export interface ClaudeContext {
  bin: string
  dataDir: string
  env?: NodeJS.ProcessEnv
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

/** The flags of one call, in the order they are passed. */
export function buildArgs(options: Pick<PrintJsonOptions, 'preset' | 'args' | 'schema' | 'model'>): string[] {
  const args = ['-p', '--output-format', 'json', ...PRESETS[options.preset]]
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
    result = await run(options, context)
    if (result.is_error) throw new Error(typeof result.result === 'string' && result.result ? result.result : 'Claude reported an error')
    return {
      structuredOutput: result.structured_output,
      text: typeof result.result === 'string' ? result.result : '',
      sessionId: result.session_id,
      totalCostUsd: cost(result),
    }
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

function run(options: PrintJsonOptions, context: ClaudeContext): Promise<CliResult> {
  return new Promise((resolve, reject) => {
    const child = spawnChild(context.bin, buildArgs(options), { cwd: options.cwd, stdin: options.prompt, env: context.env })
    const out: Buffer[] = []
    const err: Buffer[] = []
    let size = 0
    let settled = false
    const stop = () => (child.pid ? killTree(child.pid) : Promise.resolve(false))
    const finish = (fn: () => void) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      fn()
    }
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      const reason = new Error(`Claude didn't answer within ${options.timeoutMs / 1000} s`)
      void stop().then(() => reject(reason))
    }, options.timeoutMs)

    child.stdout?.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_OUTPUT_BYTES) {
        finish(() => reject(new Error('Claude answered with more than 8 MB')))
        void stop()
        return
      }
      out.push(chunk)
    })
    child.stderr?.on('data', (chunk: Buffer) => err.push(chunk))
    child.on('error', (error: NodeJS.ErrnoException) => finish(() => reject(new Error(`Couldn't start Claude: ${error.code ?? error.message}`))))
    child.on('close', (code) => {
      finish(() => {
        const stdout = Buffer.concat(out).toString('utf8')
        const parsed = lastJson(stdout)
        if (parsed) return resolve(parsed)
        const reason = Buffer.concat(err).toString('utf8').trim() || stdout.trim()
        reject(new Error(reason || `Claude stopped with exit code ${code}`))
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
