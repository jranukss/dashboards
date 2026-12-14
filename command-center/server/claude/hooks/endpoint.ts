/**
 * `POST /api/hooks`: where the hook script reports Claude Code's events (R-CL-27, ADR-009). The guard
 * lets it in without an `Origin` when `x-cc-hook-token` carries the secret from `data/hooks/config.json`
 * (R-RUN-2 exception). It picks the six fields it knows, ignores every other key, accepts events for any
 * session on the machine, and never writes tasks: it feeds the follower, which links and decides status, and the terminal
 * status (T17.03), which does the same for sessions open in the app's terminal. Which account an event belongs to is the
 * session record's; a transcript under another home is only logged once (T21.04, `account-mismatch`).
 */
import { readFileSync } from 'node:fs'
import { allowTokenWithoutOrigin } from '../../http/guard.ts'
import { send } from '../../http/router.ts'
import type { Route } from '../../http/router.ts'
import type { Store } from '../../store/store.ts'
import type { Follower } from '../follower.ts'
import { homeOfTranscript, sameHome, sessionOfEvent } from './account.ts'
import { configFile } from './install.ts'
import { readHookPayload, shortId } from './events.ts'
import type { HookFeed, HookPayload } from './events.ts'

export const HOOK_TOKEN_HEADER = 'x-cc-hook-token'
export const MAX_HOOK_BODY_BYTES = 64 * 1024
/** `lastEventAt` is written at most this often, so a burst of events is not a burst of saves. */
const RECORD_EVERY_MS = 1000

/** The secret the script was given, read on every request so a removal (which deletes the file) closes the endpoint at once. */
export function hookToken(dataDir: string): string | undefined {
  try {
    const { token } = JSON.parse(readFileSync(configFile(dataDir), 'utf8')) as { token?: unknown }
    return typeof token === 'string' && token ? token : undefined
  } catch {
    return undefined
  }
}

export interface HookRouteOptions {
  feed: HookFeed
  token: () => string | undefined
  store: Promise<Store>
  follower: Promise<Follower | undefined>
  /** Told of every event after it is answered: the terminal sessions' status (T17.03). */
  onEvent?: (payload: HookPayload) => Promise<void>
  /** The Claude home of an account id (`system` is System default's), to tell where an event's transcript should be. */
  homeOf?: (accountId: string) => string
  /** Gets the event name and the first 8 characters of the session id, and once per session an `account-mismatch` line with the two homes; nothing else. */
  log: (message: string) => void
  now?: () => number
}

export function hookRoute({ feed, token, store, follower, onEvent, homeOf, log, now = Date.now }: HookRouteOptions): Route {
  let recordedAt = 0
  const mismatched = new Set<string>()
  /** The record's account is kept whatever home the transcript is in; a different one is worth one line. */
  function checkHome(data: Store, payload: HookPayload) {
    if (!homeOf || !payload.transcriptPath) return
    const session = sessionOfEvent(data.get().sessions, payload)
    const seen = homeOfTranscript(payload.transcriptPath)
    if (!session || !seen || mismatched.has(session.id)) return
    try {
      const expected = homeOf(session.accountId)
      if (sameHome(seen, expected)) return
      mismatched.add(session.id)
      log(`account-mismatch session ${session.id} expected ${expected} saw ${seen}`)
    } catch {
      // An account id that no longer names a home: nothing to compare with.
    }
  }
  return {
    method: 'POST',
    path: '/api/hooks',
    guard: allowTokenWithoutOrigin(HOOK_TOKEN_HEADER, token),
    maxBodyBytes: MAX_HOOK_BODY_BYTES,
    handler: async ({ res, body }) => {
      const payload = readHookPayload(body)
      if (!payload) return send(res, 400, { error: 'hook_event_name and session_id must be text' })
      const at = now()
      feed.take(payload, at)
      log(`${payload.event} ${shortId(payload.sessionId)}`)
      send(res, 204)
      // The answer is out: the script aborts after 700 ms, and the follower's poll can take longer.
      void follower.then((f) => f?.nudge())
      void onEvent?.(payload).catch(() => undefined)
      const data = await store.catch(() => undefined)
      if (data) checkHome(data, payload)
      if (at - recordedAt < RECORD_EVERY_MS) return
      recordedAt = at
      if (data?.get().meta.hooks?.state !== 'installed') return
      data.apply((draft) => {
        if (draft.meta.hooks?.state === 'installed') draft.meta.hooks.lastEventAt = at
      })
    },
  }
}
