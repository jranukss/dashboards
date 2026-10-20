/**
 * Position of a task inside its board column: a float, lower is higher up.
 * Only the moved task's order changes; the column is renumbered when a gap gets too small.
 */

export const ORDER_STEP = 1024

/** Below this gap a midpoint is no longer trusted, and the caller renumbers the column. */
export const MIN_GAP = 1e-6

/**
 * Order for a task placed between `prev` and `next` (either may be missing).
 * Returns null when the gap is too small to split; the caller renumbers the column and retries.
 */
export function orderBetween(prev: number | undefined, next: number | undefined): number | null {
  if (prev === undefined && next === undefined) return 0
  if (prev === undefined) return next! - ORDER_STEP
  if (next === undefined) return prev + ORDER_STEP
  if (!(next - prev >= MIN_GAP)) return null
  const mid = (prev + next) / 2
  // At large magnitudes (epoch-ms orders from the POC) the float spacing exceeds MIN_GAP and the midpoint rounds onto a neighbour.
  return prev < mid && mid < next ? mid : null
}

/** Order that puts a task above every other in the column (a task that changed column on its own). */
export const topOf = (orders: readonly number[]) => (orders.length ? Math.min(...orders) - ORDER_STEP : 0)

/** Order that puts a task below every other in the column (a new task in Pending). */
export const bottomOf = (orders: readonly number[]) => (orders.length ? Math.max(...orders) + ORDER_STEP : 0)

/** Fresh orders for a column already sorted top to bottom: same sequence, gaps of ORDER_STEP. */
export const renumber = (orders: readonly number[]) => orders.map((_, i) => (i + 1) * ORDER_STEP)
