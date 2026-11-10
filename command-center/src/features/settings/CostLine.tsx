import type { CostSummary } from '../../../shared/costs.ts'
import { costText } from './useCosts.ts'

/** Read-only text: it is linked to the Model field by `aria-describedby`, and nothing announces it. */
export function CostLine({ id, summary }: { id: string; summary: CostSummary }) {
  return (
    <p id={id} className="caption text-muted">
      {costText(summary)}
    </p>
  )
}
