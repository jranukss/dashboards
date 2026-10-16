import type { Task } from '../state/types'

/**
 * Position of a task inside its board column (lower is higher up).
 * Tasks never dragged keep a default: Done by most recent first, the rest by creation time.
 */
export const orderOf = (t: Task) => t.order ?? (t.status === 'done' ? -t.updatedAt : t.createdAt)

/** A task that changes column on its own (Claude finished, Mark done…) goes to the top of it. */
export const topOrder = (now: number) => -now

export const byOrder = (a: Task, b: Task) => orderOf(a) - orderOf(b)

/**
 * Order for a task dropped between `prev` and `next` (either may be missing).
 * Returns null when the gap is too small to split; the caller renumbers the column and retries.
 */
export function orderBetween(prev: Task | undefined, next: Task | undefined, now: number): number | null {
  const p = prev ? orderOf(prev) : undefined
  const n = next ? orderOf(next) : undefined
  if (p === undefined && n === undefined) return topOrder(now)
  if (p === undefined) return n! - 1024
  if (n === undefined) return p + 1024
  const mid = (p + n) / 2
  return mid > p && mid < n ? mid : null
}
