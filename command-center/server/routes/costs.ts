/**
 * `GET /api/claude/costs?days=7` (T12.06): what Command Center's own Claude calls cost over the last `days` days (1 to 90,
 * default 7), from the cost log. Answers `{days, totalCostUsd, calls, kinds}`; the Origin guard is the only protection it needs.
 */
import { sumCosts } from '../claude/costs.ts'
import type { Route } from '../http/router.ts'
import { send } from '../http/router.ts'

const DEFAULT_DAYS = 7
const MAX_DAYS = 90

export function costsRoutes(dataDir: string, now: () => number = Date.now): Route[] {
  return [
    {
      method: 'GET',
      path: '/api/claude/costs',
      handler: async ({ res, url }) => {
        const raw = url.searchParams.get('days')
        const days = raw === null ? DEFAULT_DAYS : Number(raw)
        if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS) return send(res, 400, { error: `days must be a whole number from 1 to ${MAX_DAYS}.` })
        return send(res, 200, await sumCosts(dataDir, days, now()))
      },
    },
  ]
}
