/**
 * The guard every WebSocket upgrade on the helper passes before anything else sees it (architecture §8,
 * CR14.01-01, T20.01). Stricter than the HTTP guard, because a page on any site can open a WebSocket to
 * 127.0.0.1 and a browser always sends its `Origin` on one:
 *
 * - `Host` must be the helper's own address and port (DNS rebinding), as for HTTP.
 * - An `Origin` header must be the helper's own origin. Another site's page is refused.
 * - No `Origin` means a local client (the app's main process, a test). It must carry the helper's per-start
 *   token in one `x-cc-host-token` header, never in the URL (a URL ends up in logs); only `hello` on the per-user
 *   control pipe hands it out. A header sent twice is refused.
 *
 * A refused upgrade is answered 403 and its socket destroyed, so nothing past this file ever sees it.
 */
import { createHash } from 'node:crypto'
import type { IncomingMessage, Server } from 'node:http'
import type { Duplex } from 'node:stream'
import { isOwnHost, isOwnOrigin, sameSecret } from './guard.ts'

export const WS_TOKEN_HEADER = 'x-cc-host-token'
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
const CRLF = String.fromCharCode(13, 10)

export interface UpgradeGuard {
  /** The port the helper really listens on. */
  port: number
  /** The helper's per-start token. */
  token: string
}

function givenToken(req: IncomingMessage): string | undefined {
  const header = req.headers[WS_TOKEN_HEADER]
  if (typeof header !== 'string') return undefined
  // Node joins a repeated header into one string: only the raw header list shows it was sent twice.
  const sent = req.rawHeaders.filter((name, i) => i % 2 === 0 && name.toLowerCase() === WS_TOKEN_HEADER).length
  return sent === 1 ? header : undefined
}

/** Why the upgrade is refused (answer 403 with it), or undefined when it may go on. */
export function checkUpgrade(req: IncomingMessage, { port, token }: UpgradeGuard): string | undefined {
  if (!isOwnHost(req.headers.host, port)) return 'Command Center only answers on this computer’s own address'
  const { origin } = req.headers
  if (origin !== undefined) return isOwnOrigin(origin, port) ? undefined : 'Command Center only answers its own page'
  const given = givenToken(req)
  return given !== undefined && sameSecret(given, token) ? undefined : 'Command Center needs its helper token here'
}

const STATUS_TEXT = { 400: 'Bad Request', 403: 'Forbidden', 404: 'Not Found', 503: 'Service Unavailable' }

/** Answers an upgrade with `status` and `reason` as JSON and destroys its socket. */
export function refuseUpgrade(socket: Duplex, status: keyof typeof STATUS_TEXT, reason: string) {
  const body = JSON.stringify({ error: reason })
  socket.end([`HTTP/1.1 ${status} ${STATUS_TEXT[status]}`, 'Content-Type: application/json', `Content-Length: ${Buffer.byteLength(body)}`, 'Connection: close', '', body].join(CRLF))
  socket.destroy()
}

/** What runs for an upgrade that passed the guard. */
export type UpgradeRoute = (req: IncomingMessage, socket: Duplex, head: Buffer) => void

/** The path of the request, or undefined when the request line is not a URL. */
function pathOf(req: IncomingMessage): string | undefined {
  try {
    return new URL(req.url ?? '/', 'http://localhost').pathname
  } catch {
    return undefined
  }
}

/** The route for `pathname`: the one named by exactly that path, else the one whose key ends in `/` and starts it. */
function routeFor(routes: Record<string, UpgradeRoute>, pathname: string): UpgradeRoute | undefined {
  const prefix = Object.keys(routes).find((key) => key.endsWith('/') && pathname.startsWith(key))
  return routes[pathname] ?? (prefix === undefined ? undefined : routes[prefix])
}

/**
 * Sends every upgrade on `server` through the guard, then to the route at its path; an unknown path is a 404. A route
 * key ending in `/` takes every path under it. With `only`, an upgrade for any other path is left alone: Vite's own
 * HMR socket shares the server in the browser harness.
 */
export function guardUpgrades(server: Server, guard: () => UpgradeGuard, routes: Record<string, UpgradeRoute>, only?: (pathname: string) => boolean) {
  server.on('upgrade', (req, socket, head) => {
    const pathname = pathOf(req)
    if (pathname !== undefined && only && !only(pathname)) return
    socket.on('error', () => socket.destroy())
    const refused = checkUpgrade(req, guard())
    if (refused) return refuseUpgrade(socket, 403, refused)
    const route = pathname === undefined ? undefined : routeFor(routes, pathname)
    if (!route) return refuseUpgrade(socket, 404, 'Not found')
    route(req, socket, head)
  })
}

/**
 * The test-only route `/api/_ws-echo` (registered only when `CC_TEST_ROUTES=1`): completes the WebSocket
 * handshake and keeps the socket open, so a test sees whether the guard let an upgrade through, without a session
 * or a terminal behind it. The real route is `server/routes/terminal.ts` (T17.01).
 */
export const wsEchoRoute: UpgradeRoute = (req, socket) => {
  const key = req.headers['sec-websocket-key']
  if (typeof key !== 'string') return refuseUpgrade(socket, 400, 'Not a WebSocket upgrade')
  const accept = createHash('sha1').update(key + WS_GUID).digest('base64')
  socket.write(['HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade', `Sec-WebSocket-Accept: ${accept}`, '', ''].join(CRLF))
}
