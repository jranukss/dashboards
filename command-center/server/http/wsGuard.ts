/**
 * The guard every WebSocket upgrade on the helper passes before anything else sees it (architecture §8,
 * CR14.01-01, T20.01). Stricter than the HTTP guard, because a page on any site can open a WebSocket to
 * 127.0.0.1 and a browser always sends its `Origin` on one:
 *
 * - `Host` must be the helper's own address and port (DNS rebinding), as for HTTP.
 * - An `Origin` header must be the helper's own origin. Another site's page is refused.
 * - No `Origin` means a local client (the app's main process, a test). It must carry the helper's per-start
 *   token in `x-cc-host-token` or `?token=`; only `hello` on the per-user control pipe hands it out.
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
  if (typeof header === 'string') return header
  return new URL(req.url ?? '/', 'http://localhost').searchParams.get('token') ?? undefined
}

/** Why the upgrade is refused (answer 403 with it), or undefined when it may go on. */
export function checkUpgrade(req: IncomingMessage, { port, token }: UpgradeGuard): string | undefined {
  if (!isOwnHost(req.headers.host, port)) return 'Command Center only answers on this computer’s own address'
  const { origin } = req.headers
  if (origin !== undefined) return isOwnOrigin(origin, port) ? undefined : 'Command Center only answers its own page'
  const given = givenToken(req)
  return given !== undefined && sameSecret(given, token) ? undefined : 'Command Center needs its helper token here'
}

const STATUS_TEXT = { 400: 'Bad Request', 403: 'Forbidden', 404: 'Not Found' }

function refuse(socket: Duplex, status: keyof typeof STATUS_TEXT, reason: string) {
  const body = JSON.stringify({ error: reason })
  socket.end([`HTTP/1.1 ${status} ${STATUS_TEXT[status]}`, 'Content-Type: application/json', `Content-Length: ${Buffer.byteLength(body)}`, 'Connection: close', '', body].join(CRLF))
  socket.destroy()
}

/** What runs for an upgrade that passed the guard. */
export type UpgradeRoute = (req: IncomingMessage, socket: Duplex, head: Buffer) => void

/** Sends every upgrade on `server` through the guard, then to the route at its path; an unknown path is a 404. */
export function guardUpgrades(server: Server, guard: () => UpgradeGuard, routes: Record<string, UpgradeRoute>) {
  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy())
    const refused = checkUpgrade(req, guard())
    if (refused) return refuse(socket, 403, refused)
    const route = routes[new URL(req.url ?? '/', 'http://localhost').pathname]
    if (!route) return refuse(socket, 404, 'Not found')
    route(req, socket, head)
  })
}

/**
 * The test-only route `/api/_ws-echo` (registered only when `CC_TEST_ROUTES=1`): completes the WebSocket
 * handshake and keeps the socket open, so a test sees whether the guard let an upgrade through. T17.01
 * brings the `ws` package and the real terminal route.
 */
export const wsEchoRoute: UpgradeRoute = (req, socket) => {
  const key = req.headers['sec-websocket-key']
  if (typeof key !== 'string') return refuse(socket, 400, 'Not a WebSocket upgrade')
  const accept = createHash('sha1').update(key + WS_GUID).digest('base64')
  socket.write(['HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade', `Sec-WebSocket-Accept: ${accept}`, '', ''].join(CRLF))
}
