/** The middle value; for an even count, the mean of the two middle values. */
export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/**
 * Times `fn` for a perf test (T01.10): one warm-up run, then the median of `runs` timed runs. It
 * prints every run and the median so `npm run perf` shows the numbers behind each budget.
 */
export function medianMs(label: string, fn: () => void, runs = 5): number {
  fn()
  const times: number[] = []
  for (let i = 0; i < runs; i++) {
    const start = performance.now()
    fn()
    times.push(performance.now() - start)
  }
  const result = median(times)
  console.log(`${label}: median ${result.toFixed(2)} ms of ${runs} runs (${times.map((t) => t.toFixed(2)).join(', ')})`)
  return result
}
