import { createServer, request } from 'node:http'
import type { IncomingMessage, IncomingHttpHeaders, Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkUpgrade, guardUpgrades, WS_TOKEN_HEADER, wsEchoRoute } from './wsGuard.ts'

const TOKEN = 'ab'.repeat(32)
const guard = { port: 5555, token: TOKEN }
/** A request as Node hands it over: `headers` merged and lower-cased, `rawHeaders` as sent (a repeated header is joined in the first and listed twice in the second). */
function upgrade(headers: IncomingHttpHeaders, url = '/api/_ws-echo', sentTwice: string[] = []): IncomingMessage {
  const all: Record<string, unknown> = { host: '127.0.0.1:5555', ...headers }
  const rawHeaders = [...Object.entries(all), ...sentTwice.map((name): [string, unknown] => [name, all[name.toLowerCase()]])].flatMap(([name, value]) => [name, String(value)])
  return { headers: all, rawHeaders, url } as IncomingMessage
}

describe('checkUpgrade', () => {
  it('foreign Origin refused; own Origin accepted; no Origin needs the token; wrong token refused', () => {
    // Another site's page: refused, even with the right token.
    expect(checkUpgrade(upgrade({ origin: 'http://evil.example' }), guard)).toMatch(/own page/)
    expect(checkUpgrade(upgrade({ origin: 'http://evil.example', [WS_TOKEN_HEADER]: TOKEN }), guard)).toMatch(/own page/)
    expect(checkUpgrade(upgrade({ origin: 'null' }), guard)).toMatch(/own page/)
    expect(checkUpgrade(upgrade({ origin: 'http://127.0.0.1:6666' }), guard)).toMatch(/own page/)
    expect(checkUpgrade(upgrade({ origin: 'https://127.0.0.1:5555' }), guard)).toMatch(/own page/)
    // The window's own page needs no token.
    expect(checkUpgrade(upgrade({ origin: 'http://127.0.0.1:5555' }), guard)).toBeUndefined()
    expect(checkUpgrade(upgrade({ origin: 'http://localhost:5555' }), guard)).toBeUndefined()
    // No Origin: a local client with the token in the header.
    expect(checkUpgrade(upgrade({ [WS_TOKEN_HEADER]: TOKEN }), guard)).toBeUndefined()
    expect(checkUpgrade(upgrade({}), guard)).toMatch(/token/)
    expect(checkUpgrade(upgrade({ [WS_TOKEN_HEADER]: 'ab'.repeat(31) + 'cd' }), guard)).toMatch(/token/)
    expect(checkUpgrade(upgrade({ [WS_TOKEN_HEADER]: 'short' }), guard)).toMatch(/token/)
    expect(checkUpgrade(upgrade({}, '/api/_ws-echo?token=wrong'), guard)).toMatch(/token/)
  })

  it('a token in the URL is refused, even the right one (CR20.01-03)', () => {
    expect(checkUpgrade(upgrade({}, `/api/_ws-echo?token=${TOKEN}`), guard)).toMatch(/token/)
    expect(checkUpgrade(upgrade({ [WS_TOKEN_HEADER]: 'wrong' }, `/api/_ws-echo?token=${TOKEN}`), guard)).toMatch(/token/)
  })

  it('a token header sent twice or with a list of values is refused, even when every copy is right', () => {
    expect(checkUpgrade(upgrade({ [WS_TOKEN_HEADER]: `${TOKEN}, ${TOKEN}` }, '/', [WS_TOKEN_HEADER]), guard)).toMatch(/token/)
    expect(checkUpgrade(upgrade({ [WS_TOKEN_HEADER]: TOKEN }, '/', ['X-CC-Host-Token']), guard)).toMatch(/token/)
    expect(checkUpgrade(upgrade({ [WS_TOKEN_HEADER]: [TOKEN, TOKEN] as unknown as string }), guard)).toMatch(/token/)
  })

  it('a rebound Host is refused before the Origin is looked at', () => {
    expect(checkUpgrade(upgrade({ host: 'evil.example', origin: 'http://127.0.0.1:5555' }), guard)).toMatch(/own address/)
    expect(checkUpgrade(upgrade({ host: '127.0.0.1:6666', [WS_TOKEN_HEADER]: TOKEN }), guard)).toMatch(/own address/)
  })
})

describe('guardUpgrades', () => {
  const servers: Server[] = []
  afterEach(() => {
    for (const server of servers.splice(0)) {
      server.closeAllConnections()
      server.close()
    }
  })

  async function listening(token: string) {
    const server = createServer((_req, res) => res.end())
    servers.push(server)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as AddressInfo
    guardUpgrades(server, () => ({ port, token }), { '/api/_ws-echo': wsEchoRoute })
    return port
  }

  /** The status the server answers an upgrade request with: 101 when the socket opened. */
  function attempt(port: number, headers: Record<string, string>, pathAndQuery = '/api/_ws-echo'): Promise<number> {
    return new Promise((resolve, reject) => {
      const req = request({
        host: '127.0.0.1',
        port,
        path: pathAndQuery,
        headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==', ...headers },
      })
      req.on('upgrade', (res, socket) => {
        socket.destroy()
        resolve(res.statusCode ?? 0)
      })
      req.on('response', (res) => {
        res.resume()
        resolve(res.statusCode ?? 0)
      })
      req.on('error', reject)
      req.end()
    })
  }

  it('opens for the helper’s own Origin, and for no Origin with the token in the header', async () => {
    const port = await listening(TOKEN)
    expect(await attempt(port, { Origin: `http://127.0.0.1:${port}` })).toBe(101)
    expect(await attempt(port, { [WS_TOKEN_HEADER]: TOKEN })).toBe(101)
  })

  it('answers 403 for a token only in the URL', async () => {
    const port = await listening(TOKEN)
    expect(await attempt(port, {}, `/api/_ws-echo?token=${TOKEN}`)).toBe(403)
  })

  it('a path that ends in / is a prefix route; `only` leaves other paths to other listeners', async () => {
    const server = createServer((_req, res) => res.end())
    servers.push(server)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as AddressInfo
    const other = vi.fn()
    server.on('upgrade', (req, socket) => {
      if (req.url === '/vite-hmr') {
        other()
        socket.destroy()
      }
    })
    guardUpgrades(server, () => ({ port, token: TOKEN }), { '/api/things/': wsEchoRoute }, (pathname) => pathname.startsWith('/api/'))
    expect(await attempt(port, { [WS_TOKEN_HEADER]: TOKEN }, '/api/things/one')).toBe(101)
    expect(await attempt(port, { [WS_TOKEN_HEADER]: TOKEN }, '/api/things')).toBe(404)
    expect(await attempt(port, { [WS_TOKEN_HEADER]: TOKEN }, '/api/other/one')).toBe(404)
    await attempt(port, {}, '/vite-hmr').catch(() => undefined)
    expect(other).toHaveBeenCalledOnce()
  })

  it('answers 403 and opens no socket for a foreign Origin, a missing token or a wrong one', async () => {
    const port = await listening(TOKEN)
    expect(await attempt(port, { Origin: 'http://evil.example' })).toBe(403)
    expect(await attempt(port, {})).toBe(403)
    expect(await attempt(port, { [WS_TOKEN_HEADER]: 'f'.repeat(64) })).toBe(403)
  })

  it('answers 404 for a path with no route, after the guard', async () => {
    const port = await listening(TOKEN)
    expect(await attempt(port, { [WS_TOKEN_HEADER]: TOKEN }, '/api/nothing')).toBe(404)
    expect(await attempt(port, {}, '/api/nothing')).toBe(403)
  })

  it('a restarted helper refuses the old token', async () => {
    const old = await listening(TOKEN)
    const fresh = await listening('cd'.repeat(32))
    expect(await attempt(old, { [WS_TOKEN_HEADER]: TOKEN })).toBe(101)
    expect(await attempt(fresh, { [WS_TOKEN_HEADER]: TOKEN })).toBe(403)
  })
})
