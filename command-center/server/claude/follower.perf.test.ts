import { afterAll, describe, expect, it } from 'vitest'
import { withinBudget } from '../../tests/perf.ts'
import { createHarness, T0 } from '../../tests/follow-harness.ts'

const harness = await createHarness()
afterAll(() => harness.close())

describe('follower poll timing', () => {
  it('T07.03 a poll of 30 tracked sessions takes under 300 ms, changed or not (R-Q-4)', async () => {
    for (let i = 0; i < 30; i++) {
      harness.linked(`t${i}`)
      // A transcript the size of a long session, so the tail read has real work to do.
      for (let step = 0; step < 40; step++) harness.say(`cli-t${i}`, 'work', T0 + step)
    }
    await harness.poll()
    await withinBudget('steady poll, 30 sessions', () => harness.poll(), 300)

    // Every session ends its turn at once: 30 transitions written in one change. Each run first puts
    // the sessions back to work, so the timed poll is the same 30 transitions every time.
    let at = T0 + 10_000
    const everySession = (what: 'work' | 'finish') => {
      at += 1000
      for (let i = 0; i < 30; i++) harness.say(`cli-t${i}`, what, at)
    }
    const backToWork = async () => {
      everySession('work')
      await harness.poll()
      everySession('finish')
    }
    await withinBudget('30 transitions in one poll', () => harness.poll(), 300, { before: backToWork })
    expect(harness.task('t29').status).toBe('review')
  }, 60_000)
})
