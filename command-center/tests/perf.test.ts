import { afterEach, expect, test, vi } from 'vitest'
import { median, medianMs } from './perf.ts'

afterEach(() => vi.restoreAllMocks())

test('median of an even count is the mean of the two middle values', () => {
  expect(median([6, 1, 5, 2, 4, 3])).toBe(3.5)
  expect(median([1, 2])).toBe(1.5)
})

test('odd count is the middle value', () => {
  expect(median([5, 1, 3, 2, 4])).toBe(3)
  expect(median([7])).toBe(7)
})

test('medianMs times the runs after one warm-up and returns their median', () => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  const now = vi.spyOn(performance, 'now')
  for (let i = 1; i <= 6; i++) now.mockReturnValueOnce(100 * i).mockReturnValueOnce(100 * i + i)
  const fn = vi.fn()
  expect(medianMs('six runs', fn, 6)).toBe(3.5)
  expect(fn).toHaveBeenCalledTimes(7)
})
