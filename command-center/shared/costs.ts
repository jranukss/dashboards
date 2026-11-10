/** What `GET /api/claude/costs` answers (T12.06): the cost log summed over the last `days` days. */
export const COST_KINDS = ['assistant', 'command-bar', 'calendar', 'conversation'] as const
export type CostKind = (typeof COST_KINDS)[number]

export interface CostSummary {
  days: number
  /** The sum of `total_cost_usd`, in US dollars. */
  totalCostUsd: number
  calls: number
  /** Calls per kind; every kind is present, with 0 when it had none. */
  kinds: Record<CostKind, number>
}
