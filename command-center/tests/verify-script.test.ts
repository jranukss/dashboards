import { describe, expect, it } from 'vitest'
// @ts-expect-error plain JavaScript script, no types
import { failingFiles, runSteps, STEPS, summary } from '../scripts/verify.mjs'

type Outcome = { ok: boolean; output?: string }

describe('T19.08 npm run verify', () => {
  it('runs every step even when one fails, and reports the failure (AC 1, AC 5)', async () => {
    const ran: string[] = []
    const { results, ok } = await runSteps(STEPS, async (step: string): Promise<Outcome> => {
      ran.push(step)
      return step === 'e2e' ? { ok: false, output: '  1) [chromium] › tests/e2e/board.spec.ts:12:3 › moves' } : { ok: true }
    })
    expect(ran).toEqual(['typecheck', 'lint', 'test', 'e2e', 'e2e:app'])
    expect(ok).toBe(false)
    expect(results.map((r: { ok: boolean }) => r.ok)).toEqual([true, true, true, false, true])
    expect(results[3].files).toEqual(['tests/e2e/board.spec.ts'])
    const table = summary(results)
    expect(table).toMatch(/e2e\s+FAIL/)
    expect(table).toMatch(/e2e:app\s+pass/)
  })

  it('shows five passes when every step passes (AC 2)', async () => {
    const { results, ok } = await runSteps(STEPS, async (): Promise<Outcome> => ({ ok: true }))
    expect(ok).toBe(true)
    expect(summary(results).match(/pass/g)).toHaveLength(5)
  })

  it('counts a step that throws as failed and never reports pass (AC 5)', async () => {
    const { results, ok } = await runSteps(['a', 'b'], async (step: string): Promise<Outcome> => {
      if (step === 'a') throw new Error('spawn failed')
      return { ok: true }
    })
    expect(ok).toBe(false)
    expect(results.map((r: { ok: boolean }) => r.ok)).toEqual([false, true])
  })

  it('names failing vitest and Playwright files once, without colours', () => {
    const output = ' \u001b[31mFAIL\u001b[39m  |node| server/a.test.ts > x\n FAIL  src/b.test.tsx\n  [chromium] › tests/e2e/c.spec.ts:3:1 › t\n  [chromium] › tests/e2e/c.spec.ts:9:1 › u'
    expect(failingFiles(output)).toEqual(['server/a.test.ts', 'src/b.test.tsx', 'tests/e2e/c.spec.ts'])
  })
})
