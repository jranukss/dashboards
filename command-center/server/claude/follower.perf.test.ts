import { afterAll, describe, expect, it } from 'vitest'
import { createHarness, T0 } from '../../tests/follow-harness.ts'

const harness = await createHarness()
afterAll(() => harness.close())

const timed = async (label: string) => {
  const start = performance.now()
  await harness.poll()
  const ms = performance.now() - start
  console.log(`${label}: ${ms.toFixed(1)} ms`)
  return ms
}

describe('follower poll timing', () => {
  it('T07.03 a poll of 30 tracked sessions takes under 300 ms, changed or not (R-Q-4)', async () => {
    for (let i = 0; i < 30; i++) {
      harness.linked(`t${i}`)
      // A transcript the size of a long session, so the tail read has real work to do.
      for (let step = 0; step < 40; step++) harness.say(`cli-t${i}`, 'work', T0 + step)
    }
    await harness.poll()
    const steady = [await timed('steady 1'), await timed('steady 2'), await timed('steady 3')]
    expect(Math.max(...steady)).toBeLessThan(300)

    // Every session ends its turn at once: 30 transitions written in one change.
    for (let i = 0; i < 30; i++) harness.say(`cli-t${i}`, 'finish', T0 + 10_000)
    expect(await timed('30 transitions')).toBeLessThan(300)
    expect(harness.task('t29').status).toBe('review')
  })
})
