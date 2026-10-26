/** The middle value; for an even count, the mean of the two middle values. */
export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

interface MeasureOptions {
  /** How many timed runs the median is taken over. */
  runs?: number
  /** Runs before the warm-up and before every timed run, outside the timing. */
  before?: () => void | Promise<void>
}

/**
 * Times `fn` for a perf test (T01.10): one warm-up run, then the median of `runs` timed runs. It
 * prints every run and the median so `npm run perf` shows the numbers behind each budget.
 */
export async function medianMs(label: string, fn: () => void | Promise<void>, { runs = 9, before }: MeasureOptions = {}): Promise<number> {
  await before?.()
  await fn()
  const times: number[] = []
  for (let i = 0; i < runs; i++) {
    await before?.()
    const start = performance.now()
    await fn()
    times.push(performance.now() - start)
  }
  const result = median(times)
  console.log(`${label}: median ${result.toFixed(2)} ms of ${runs} runs (${times.map((t) => t.toFixed(2)).join(', ')})`)
  return result
}

interface BudgetOptions extends MeasureOptions {
  /** The wait before the one re-measure, so a burst of load elsewhere can pass. */
  retryPauseMs?: number
}

/**
 * Checks that the median time of `fn` is within `budgetMs` (T01.13). A median over budget is measured
 * once more after a pause: a busy machine passes on the second look, a real regression is over both
 * times and fails with both medians in the message. The budget is never raised.
 */
export async function withinBudget(label: string, fn: () => void | Promise<void>, budgetMs: number, { retryPauseMs = 250, ...options }: BudgetOptions = {}): Promise<void> {
  const first = await medianMs(label, fn, options)
  if (first <= budgetMs) return
  console.log(`${label}: median ${first.toFixed(2)} ms is over the ${budgetMs} ms budget, measuring once more in ${retryPauseMs} ms`)
  await new Promise((resolve) => setTimeout(resolve, retryPauseMs))
  const second = await medianMs(`${label} (re-measure)`, fn, options)
  if (second > budgetMs) throw new Error(`${label}: medians ${first.toFixed(2)} ms and ${second.toFixed(2)} ms are both over the ${budgetMs} ms budget`)
}
