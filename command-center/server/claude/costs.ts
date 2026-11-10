/**
 * What the cost log adds up to (T12.06, ADR-006): the calls of the last `days` days in `claude-calls.jsonl` and its rotated
 * file `claude-calls.jsonl.1` (which holds older lines, so no call is counted twice). A missing file, an unreadable one and a
 * line that is not a call are skipped.
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { CostKind, CostSummary } from '../../shared/costs.ts'
import { COST_KINDS } from '../../shared/costs.ts'
import { COST_LOG_NAME } from './costlog.ts'

const DAY_MS = 86_400_000

const isKind = (kind: unknown): kind is CostKind => COST_KINDS.some((k) => k === kind)

async function lines(file: string): Promise<string[]> {
  try {
    return (await readFile(file, 'utf8')).split('\n')
  } catch {
    return []
  }
}

/** The calls logged under `dataDir` in the `days` days before `now`. */
export async function sumCosts(dataDir: string, days: number, now: number = Date.now()): Promise<CostSummary> {
  const file = path.join(dataDir, 'logs', COST_LOG_NAME)
  const since = now - days * DAY_MS
  const summary: CostSummary = { days, totalCostUsd: 0, calls: 0, kinds: { assistant: 0, 'command-bar': 0, calendar: 0, conversation: 0 } }
  for (const line of [...(await lines(`${file}.1`)), ...(await lines(file))]) {
    let entry: { at?: unknown; kind?: unknown; total_cost_usd?: unknown }
    try {
      entry = JSON.parse(line)
    } catch {
      continue
    }
    if (typeof entry !== 'object' || entry === null || typeof entry.at !== 'string') continue
    const at = Date.parse(entry.at)
    if (!Number.isFinite(at) || at < since) continue
    summary.calls += 1
    if (typeof entry.total_cost_usd === 'number' && Number.isFinite(entry.total_cost_usd)) summary.totalCostUsd += entry.total_cost_usd
    if (isKind(entry.kind)) summary.kinds[entry.kind] += 1
  }
  return summary
}
