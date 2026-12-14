/**
 * Settings → Claude → Install hooks and Remove hooks (T12.05). Both answer 200 with the record they kept,
 * `{record}`: a refusal is a `failed` record with its reason, and Settings reads the reason from it. They act on every
 * Claude home (System default's and each account's, T21.04); `GET /api/hooks` lists the state of each, `{homes}`. Only the
 * Origin guard protects them; the event route `POST /api/hooks` is the one with a token (server/claude/hooks/endpoint.ts).
 */
import { hooksHomes, installHooks, removeHooks } from '../claude/hooks/start.ts'
import type { HooksContext } from '../claude/hooks/start.ts'
import type { Route } from '../http/router.ts'
import { send } from '../http/router.ts'

export function hooksRoutes(context: () => Promise<HooksContext>): Route[] {
  return [
    { method: 'GET', path: '/api/hooks', handler: async ({ res }) => send(res, 200, { homes: hooksHomes(await context()) }) },
    { method: 'POST', path: '/api/hooks/install', handler: async ({ res }) => send(res, 200, { record: await installHooks(await context()) }) },
    { method: 'POST', path: '/api/hooks/remove', handler: async ({ res }) => send(res, 200, { record: await removeHooks(await context()) }) },
  ]
}
