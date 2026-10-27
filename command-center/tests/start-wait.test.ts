import { expect, test } from 'vitest'
import { lastLines, START_POLL_MS, START_TIMEOUT_MS, waitForStart } from './start-wait.ts'

const hundredLines = Array.from({ length: 100 }, (_, i) => `line ${i + 1}`).join('\n')

test('T01.13 waits up to 120 s, asking every 500 ms', () => {
  expect([START_TIMEOUT_MS, START_POLL_MS]).toEqual([120_000, 500])
})

test('T01.13 resolves as soon as the server answers', async () => {
  let asked = 0
  await waitForStart(async () => ++asked === 3, () => false, () => '', 1000, 1)
  expect(asked).toBe(3)
})

test('T01.13 a timeout shows the last 40 lines of the child output, not a bare "did not start" (negative)', async () => {
  const failure = await waitForStart(async () => false, () => false, () => hundredLines, 30, 5).catch((e: Error) => e)
  expect(failure).toBeInstanceOf(Error)
  const message = (failure as Error).message
  expect(message).toMatch(/did not answer within/)
  expect(message).toContain('line 100')
  expect(message).toContain('line 61')
  expect(message).not.toContain('line 60\n')
})

test('T01.13 a child that exited fails at once with its output', async () => {
  const started = Date.now()
  await expect(waitForStart(async () => false, () => true, () => 'unknown store "nope"', 60_000, 500)).rejects.toThrow(/exited[\s\S]*unknown store "nope"/)
  expect(Date.now() - started).toBeLessThan(1000)
})

test('T01.13 lastLines keeps the tail', () => {
  expect(lastLines(hundredLines, 2)).toBe('line 99\nline 100')
})
