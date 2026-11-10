/**
 * The calendar route (R-MEET-1). `POST /api/calendar/refresh` answers when the refresh is done (about 10 s) with
 * the cache `{events, fetchedAt?, lastError?, state}`; pressing it again while one runs waits for the same call.
 * A failed refresh is still a 200: its reason is in `lastError`, with the cached meetings kept.
 */
import type { Agenda } from '../calendar/agenda.ts'
import type { Route } from '../http/router.ts'
import { send } from '../http/router.ts'

export function calendarRoutes(agenda: Promise<Agenda>): Route[] {
  return [
    {
      method: 'POST',
      path: '/api/calendar/refresh',
      handler: async ({ res }) => send(res, 200, await (await agenda).refresh()),
    },
  ]
}
