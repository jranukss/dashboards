/**
 * The cost log (ADR-006): one JSON line per helper call in `data/logs/claude-calls.jsonl`, so the
 * spend can be summed (T12.06). It holds numbers and a call kind, never a prompt or a reply.
 */
import { appendFile, mkdir, rename, stat } from 'node:fs/promises'
import path from 'node:path'

export const COST_LOG_NAME = 'claude-calls.jsonl'
/** The log moves to `claude-calls.jsonl.1` once it reaches this size. */
export const COST_LOG_MAX_BYTES = 1_000_000

export interface CostEntry {
  at: string
  kind: string
  model: string | null
  ms: number
  total_cost_usd: number
  input_tokens: number
  output_tokens: number
}

/** Appends are queued so two calls finishing together never interleave their rotation. */
let queue: Promise<void> = Promise.resolve()

/** Adds `entry` to the log under `dataDir`, rotating first when the log is full. Never rejects: a log problem must not fail a call. */
export function appendCost(dataDir: string, entry: CostEntry): Promise<void> {
  const next = queue.then(() => write(dataDir, entry)).catch(() => {})
  queue = next
  return next
}

async function write(dataDir: string, entry: CostEntry): Promise<void> {
  const dir = path.join(dataDir, 'logs')
  const file = path.join(dir, COST_LOG_NAME)
  await mkdir(dir, { recursive: true })
  const size = await stat(file).then(
    (s) => s.size,
    () => 0,
  )
  if (size >= COST_LOG_MAX_BYTES) await rename(file, `${file}.1`)
  await appendFile(file, JSON.stringify(entry) + '\n')
}
