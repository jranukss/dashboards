/**
 * The localhost guard (R-RUN-2, architecture §8), run on every request before anything else:
 *
 * - `Host` must be `localhost`, `127.0.0.1` or `[::1]` with the port we really listen on. Binding to
 *   127.0.0.1 alone is not enough: a page on `evil.example` re-pointed at 127.0.0.1 (DNS rebinding)
 *   reaches us as same-origin, but its requests still carry `Host: evil.example`.
 * - `Origin`, when present, must be our own page. Stops another site's page from calling us (CSRF).
 * - A state-changing request with no `Origin` is refused: browsers always send one on POST/PUT/PATCH/
 *   DELETE, so its absence means the caller is not our page. The one exception is a route marked
 *   `allowTokenWithoutOrigin` (the hook endpoint, Q-042), which instead needs its secret token.
 */
import { timingSafeEqual } from 'node:crypto'
import type { IncomingMessage } from 'node:http'

const SAFE_METHODS = new Set(['GET', 'HEAD'])

/** Per-route relaxation of the guard. */
export interface RouteGuard {
  /** No `Origin` is accepted when the request carries this header with the current token. */
  tokenWithoutOrigin?: { header: string; token: () => string | undefined }
}

/** For a route that local commands call (the hook script): no `Origin` needed, but `headerName` must carry the token. */
export function allowTokenWithoutOrigin(headerName: string, tokenProvider: () => string | undefined): RouteGuard {
  return { tokenWithoutOrigin: { header: headerName.toLowerCase(), token: tokenProvider } }
}

/** The port of a `localhost`, `127.0.0.1` or `[::1]` host (80 when it has none), or undefined for any other host. */
function loopbackPort(host: string): number | undefined {
  const m = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::(\d{1,5}))?$/.exec(host.toLowerCase())
  if (m) return m[1] === undefined ? 80 : Number(m[1])
}

export function isOwnHost(value: string | undefined, port: number): boolean {
  return !!value && loopbackPort(value) === port
}

export function isOwnOrigin(origin: string, port: number): boolean {
  if (!origin.toLowerCase().startsWith('http://')) return false
  return isOwnHost(origin.slice('http://'.length), port)
}

export function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

function hasToken(req: IncomingMessage, rule: NonNullable<RouteGuard['tokenWithoutOrigin']>): boolean {
  const given = req.headers[rule.header]
  const expected = rule.token()
  return typeof given === 'string' && !!expected && sameSecret(given, expected)
}

/** Why the request is refused (answer 403 with it), or undefined when it may go on. `port` is the real listening port. */
export function checkRequest(req: IncomingMessage, port: number, routeGuard?: RouteGuard): string | undefined {
  if (!isOwnHost(req.headers.host, port)) return 'Command Center only answers on this computer’s own address'
  const origin = req.headers.origin
  if (origin !== undefined) return isOwnOrigin(origin, port) ? undefined : 'Command Center only answers its own page'
  if (SAFE_METHODS.has(req.method ?? 'GET')) return undefined
  const rule = routeGuard?.tokenWithoutOrigin
  if (rule && hasToken(req, rule)) return undefined
  return 'Command Center only accepts changes from its own page'
}
