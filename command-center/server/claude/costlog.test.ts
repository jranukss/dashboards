import { existsSync, readFileSync, rmSync, statSync, writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { tempFolder } from '../../tests/fixtures/sandbox.ts'
import { appendCost, COST_LOG_MAX_BYTES, COST_LOG_NAME } from './costlog.ts'
import type { CostEntry } from './costlog.ts'

let dir = ''
beforeEach(() => {
  dir = tempFolder('cc-costlog-')
})
afterEach(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))

const entry = (kind: string): CostEntry => ({ at: '2026-10-25T10:00:00.000Z', kind, model: 'opus', ms: 12, total_cost_usd: 0.01, input_tokens: 5, output_tokens: 6 })
const log = () => path.join(dir, 'logs', COST_LOG_NAME)

describe('appendCost', () => {
  it('T01.08 adds one JSON line per call and creates the logs folder', async () => {
    await appendCost(dir, entry('a'))
    await appendCost(dir, entry('b'))
    const lines = readFileSync(log(), 'utf8').trim().split('\n')
    expect(lines.map((l) => JSON.parse(l).kind)).toEqual(['a', 'b'])
    expect(JSON.parse(lines[0]!)).toEqual(entry('a'))
  })

  it('T01.08 keeps lines whole when calls finish together', async () => {
    await Promise.all(Array.from({ length: 20 }, (_, i) => appendCost(dir, entry(`k${i}`))))
    const lines = readFileSync(log(), 'utf8').trim().split('\n')
    expect(lines).toHaveLength(20)
    for (const l of lines) expect(() => JSON.parse(l)).not.toThrow()
  })

  it('T01.08 moves a full log to .1 and starts a new one, so it never grows without limit', async () => {
    mkdirSync(path.dirname(log()), { recursive: true })
    writeFileSync(log(), 'x'.repeat(COST_LOG_MAX_BYTES))
    await appendCost(dir, entry('new'))
    expect(statSync(log() + '.1').size).toBe(COST_LOG_MAX_BYTES)
    expect(readFileSync(log(), 'utf8').trim().split('\n')).toHaveLength(1)
    // A second rotation replaces the old .1 instead of adding a .2.
    writeFileSync(log(), 'y'.repeat(COST_LOG_MAX_BYTES))
    await appendCost(dir, entry('newer'))
    expect(readFileSync(log() + '.1', 'utf8').startsWith('y')).toBe(true)
    expect(existsSync(log() + '.2')).toBe(false)
  })

  it('T01.08 does not rotate a log under the limit', async () => {
    mkdirSync(path.dirname(log()), { recursive: true })
    writeFileSync(log(), 'x'.repeat(COST_LOG_MAX_BYTES - 1))
    await appendCost(dir, entry('a'))
    expect(existsSync(log() + '.1')).toBe(false)
  })

  it('T01.08 does not reject when the log cannot be written', async () => {
    mkdirSync(log(), { recursive: true })
    await expect(appendCost(dir, entry('a'))).resolves.toBeUndefined()
  })
})
