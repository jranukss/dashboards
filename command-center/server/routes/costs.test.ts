import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { tempFolder } from '../../tests/fixtures/sandbox.ts'
import { sumCosts } from '../claude/costs.ts'
import { costsRoutes } from './costs.ts'

const NOW = Date.parse('2026-11-09T12:00:00Z')
const DAY = 86_400_000
const call = (kind: string, usd: number, ago: number) => JSON.stringify({ at: new Date(NOW - ago).toISOString(), kind, model: 'opus', ms: 1, total_cost_usd: usd, input_tokens: 1, output_tokens: 1 })

let dataDir = ''
const logs = () => path.join(dataDir, 'logs')
const write = (name: string, lines: string[]) => {
  mkdirSync(logs(), { recursive: true })
  writeFileSync(path.join(logs(), name), lines.join('\n') + '\n')
}
beforeEach(() => {
  dataDir = tempFolder('cc-costs-')
})
afterEach(() => rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))

describe('GET /api/claude/costs (T12.06)', () => {
  it('AC 1: sums the calls of the last 7 days and counts them per kind; an older call is not counted', async () => {
    write('claude-calls.jsonl', [call('assistant', 0.01, DAY), call('command-bar', 0.02, 2 * DAY), call('calendar', 0.03, 3 * DAY), call('assistant', 5, 8 * DAY)])
    const summary = await sumCosts(dataDir, 7, NOW)
    expect(summary.totalCostUsd).toBeCloseTo(0.06, 10)
    expect(summary).toMatchObject({ days: 7, calls: 3, kinds: { assistant: 1, 'command-bar': 1, calendar: 1, conversation: 0 } })
  })

  it('AC 2: no log file is no calls', async () => {
    expect(await sumCosts(dataDir, 7, NOW)).toEqual({ days: 7, totalCostUsd: 0, calls: 0, kinds: { assistant: 0, 'command-bar': 0, calendar: 0, conversation: 0 } })
  })

  it('AC 3: a malformed line, or one that is not a call, is skipped and the rest is summed', async () => {
    write('claude-calls.jsonl', [call('calendar', 0.5, DAY), '{"at": ', 'null', '[]', '{"kind":"assistant","total_cost_usd":1}', '{"at":"never","kind":"assistant","total_cost_usd":1}', call('calendar', 0.25, DAY)])
    expect(await sumCosts(dataDir, 7, NOW)).toMatchObject({ totalCostUsd: 0.75, calls: 2, kinds: { calendar: 2 } })
  })

  it('counts the rotated file once, together with the current one', async () => {
    write('claude-calls.jsonl.1', [call('assistant', 1, 6 * DAY), call('assistant', 1, 20 * DAY)])
    write('claude-calls.jsonl', [call('assistant', 2, DAY)])
    expect(await sumCosts(dataDir, 7, NOW)).toMatchObject({ totalCostUsd: 3, calls: 2 })
  })

  it('a call with an unknown kind or no cost still counts as a call', async () => {
    write('claude-calls.jsonl', [call('mystery', 0.1, DAY), JSON.stringify({ at: new Date(NOW - DAY).toISOString(), kind: 'assistant' })])
    expect(await sumCosts(dataDir, 7, NOW)).toMatchObject({ totalCostUsd: 0.1, calls: 2, kinds: { assistant: 1 } })
  })

  it('the route defaults to 7 days and refuses a days value that is not a whole number from 1 to 90', async () => {
    write('claude-calls.jsonl', [call('assistant', 1, 10 * DAY), call('assistant', 2, DAY)])
    const [route] = costsRoutes(dataDir, () => NOW)
    const ask = async (query: string) => {
      let status = 0
      let sent = ''
      const res = { statusCode: 0, setHeader: () => {}, end: (text?: string) => ((status = res.statusCode), (sent = text ?? '')) }
      await route.handler({ res, url: new URL(`http://x/api/claude/costs${query}`) } as unknown as Parameters<typeof route.handler>[0])
      return { status, body: sent ? JSON.parse(sent) : undefined }
    }
    expect((await ask('')).body).toMatchObject({ days: 7, calls: 1, totalCostUsd: 2 })
    expect((await ask('?days=30')).body).toMatchObject({ days: 30, calls: 2, totalCostUsd: 3 })
    for (const bad of ['0', '91', '1.5', 'x', '']) expect((await ask(`?days=${bad}`)).status).toBe(400)
  })
})
