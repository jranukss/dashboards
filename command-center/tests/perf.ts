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
  const median = [...times].sort((a, b) => a - b)[Math.floor(runs / 2)]
  console.log(`${label}: median ${median.toFixed(2)} ms of ${runs} runs (${times.map((t) => t.toFixed(2)).join(', ')})`)
  return median
}
