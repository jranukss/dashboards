import { createServer, request } from 'node:http'
import type { IncomingMessage, IncomingHttpHeaders, Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { checkUpgrade, guardUpgrades, WS_TOKEN_HEADER, wsEchoRoute } from './wsGuard.ts'

const TOKEN = 'ab'.repeat(32)
const guard = { port: 5555, token: TOKEN }
const upgrade = (headers: IncomingHttpHeaders, url = '/api/_ws-echo') => ({ headers: { host: '127.0.0.1:5555', ...headers }, url }) as IncomingMessage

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
    // No Origin: a local client with the token, in the header or in the query.
    expect(checkUpgrade(upgrade({ [WS_TOKEN_HEADER]: TOKEN }), guard)).toBeUndefined()
    expect(checkUpgrade(upgrade({}, `/api/_ws-echo?token=${TOKEN}`), guard)).toBeUndefined()
    expect(checkUpgrade(upgrade({}), guard)).toMatch(/token/)
    expect(checkUpgrade(upgrade({ [WS_TOKEN_HEADER]: 'ab'.repeat(31) + 'cd' }), guard)).toMatch(/token/)
    expect(checkUpgrade(upgrade({ [WS_TOKEN_HEADER]: 'short' }), guard)).toMatch(/token/)
    expect(checkUpgrade(upgrade({}, '/api/_ws-echo?token=wrong'), guard)).toMatch(/token/)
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

  it('opens for the helper’s own Origin, and for no Origin with the token', async () => {
    const port = await listening(TOKEN)
    expect(await attempt(port, { Origin: `http://127.0.0.1:${port}` })).toBe(101)
    expect(await attempt(port, { [WS_TOKEN_HEADER]: TOKEN })).toBe(101)
    expect(await attempt(port, {}, `/api/_ws-echo?token=${TOKEN}`)).toBe(101)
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
