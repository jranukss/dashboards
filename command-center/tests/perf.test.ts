import { afterEach, expect, test, vi } from 'vitest'
import { median, medianMs, withinBudget } from './perf.ts'

afterEach(() => vi.restoreAllMocks())

test('median of an even count is the mean of the two middle values', () => {
  expect(median([6, 1, 5, 2, 4, 3])).toBe(3.5)
  expect(median([1, 2])).toBe(1.5)
})

test('odd count is the middle value', () => {
  expect(median([5, 1, 3, 2, 4])).toBe(3)
  expect(median([7])).toBe(7)
})

test('medianMs times the runs after one warm-up and returns their median', async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  const now = vi.spyOn(performance, 'now')
  for (let i = 1; i <= 6; i++) now.mockReturnValueOnce(100 * i).mockReturnValueOnce(100 * i + i)
  const fn = vi.fn()
  expect(await medianMs('six runs', fn, { runs: 6 })).toBe(3.5)
  expect(fn).toHaveBeenCalledTimes(7)
})

/** A function whose n-th call takes `durations[n]` ms (the last repeats), on a clock that only it moves. */
function slowThen(durations: number[]) {
  let calls = 0
  let clock = 0
  vi.spyOn(performance, 'now').mockImplementation(() => clock)
  return () => {
    clock += durations[Math.min(calls++, durations.length - 1)]
  }
}

test('withinBudget passes when the re-measure is within budget, and prints both medians', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  // First batch (warm-up + 3 runs) takes 30 ms a call; every call after that takes 5 ms.
  const fn = slowThen([30, 30, 30, 30, 5])
  await expect(withinBudget('counts', fn, 20, { runs: 3, retryPauseMs: 0 })).resolves.toBeUndefined()
  const lines = log.mock.calls.map((c) => String(c[0]))
  expect(lines.some((l) => l.includes('median 30.00 ms'))).toBe(true)
  expect(lines.some((l) => l.includes('median 5.00 ms'))).toBe(true)
})

test('withinBudget fails with both medians when both are over', async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  const fn = slowThen([30])
  await expect(withinBudget('counts', fn, 20, { runs: 3, retryPauseMs: 0 })).rejects.toThrow(/medians 30\.00 ms and 30\.00 ms are both over the 20 ms budget/)
})

test('withinBudget measures once when the first median is within budget', async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  const fn = vi.fn()
  await withinBudget('quick', fn, 20, { runs: 3, retryPauseMs: 0 })
  expect(fn).toHaveBeenCalledTimes(4)
})

test('withinBudget runs `before` outside the timing, once per run and warm-up', async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  const order: string[] = []
  await withinBudget('hooked', () => void order.push('fn'), 20, { runs: 2, before: () => void order.push('before') })
  expect(order).toEqual(['before', 'fn', 'before', 'fn', 'before', 'fn'])
})
