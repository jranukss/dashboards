import { useEffect, useState } from 'react'
import type { CostKind, CostSummary } from '../../../shared/costs.ts'
import { fetchCosts } from '../../data/api.ts'

const LABELS: Record<CostKind, string> = { assistant: 'Assistant', 'command-bar': 'command bar', calendar: 'calendar', conversation: 'conversation' }

/** The line under the Model field (product/screens/settings.md, Q-053): "Last 7 days: $1.84 across 212 calls · Assistant 31 · command bar 40 · calendar 141." */
export function costText(summary: CostSummary): string {
  if (summary.calls === 0) return 'No Claude calls in the last 7 days.'
  const kinds = (Object.keys(LABELS) as CostKind[]).filter((k) => summary.kinds[k] > 0).map((k) => `${LABELS[k]} ${summary.kinds[k]}`)
  const calls = `${summary.calls} ${summary.calls === 1 ? 'call' : 'calls'}`
  return `Last 7 days: $${summary.totalCostUsd.toFixed(2)} across ${[calls, ...kinds].join(' · ')}.`
}

const isSummary = (value: unknown): value is CostSummary => {
  const s = value as CostSummary | null
  return typeof s?.calls === 'number' && typeof s.totalCostUsd === 'number' && typeof s.kinds === 'object' && s.kinds !== null
}

/** The cost summary, fetched when the reader mounts; undefined until it answers, and for good when the server does not. */
export function useCosts() {
  const [summary, setSummary] = useState<CostSummary>()
  useEffect(() => {
    let current = true
    fetchCosts().then((s) => current && isSummary(s) && setSummary(s), () => {})
    return () => {
      current = false
    }
  }, [])
  return summary
}

/** Read-only text: it is linked to the Model field by `aria-describedby`, and nothing announces it. */
export function CostLine({ id, summary }: { id: string; summary: CostSummary }) {
  return (
    <p id={id} className="caption text-muted">
      {costText(summary)}
    </p>
  )
}
