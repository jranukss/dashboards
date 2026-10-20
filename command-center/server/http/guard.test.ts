import type { IncomingMessage } from 'node:http'
import { describe, expect, it } from 'vitest'
import { allowTokenWithoutOrigin, checkRequest } from './guard.ts'

const PORT = 5291
const OWN = `http://127.0.0.1:${PORT}`
const TOKEN = 'secret-token-123'
const hookGuard = allowTokenWithoutOrigin('X-CC-Hook-Token', () => TOKEN)

function req(method: string, headers: Record<string, string>): IncomingMessage {
  return { method, headers: { host: `127.0.0.1:${PORT}`, ...headers } } as unknown as IncomingMessage
}

describe('checkRequest: Host (AC 1, 7)', () => {
  it.each([
    ['127.0.0.1:5291', true],
    ['localhost:5291', true],
    ['[::1]:5291', true],
    ['LOCALHOST:5291', true],
    ['LocalHost:5291', true],
    ['evil.example', false],
    ['evil.example:5291', false],
    ['localhost.evil.example:5291', false],
    ['127.0.0.1.evil.example:5291', false],
    ['127.0.0.1:5291@evil.example', false],
    ['127.0.0.1:5280', false],
    ['127.0.0.1', false],
    ['::1:5291', false],
    ['[::1]', false],
    ['0.0.0.0:5291', false],
    ['192.168.1.10:5291', false],
    ['', false],
  ])('Host %j is accepted: %s', (host, ok) => {
    expect(checkRequest(req('GET', { host }), PORT) === undefined).toBe(ok)
  })

  it('refuses a request with no Host', () => {
    expect(checkRequest({ method: 'GET', headers: {} } as IncomingMessage, PORT)).toBeDefined()
  })

  it('uses the port it is given, not 5280', () => {
    expect(checkRequest(req('GET', { host: '127.0.0.1:5280' }), 5280)).toBeUndefined()
    expect(checkRequest(req('GET', { host: '127.0.0.1:5280' }), PORT)).toBeDefined()
  })

  it('accepts port 80 written or left out only when that is the port', () => {
    expect(checkRequest(req('GET', { host: 'localhost' }), 80)).toBeUndefined()
    expect(checkRequest(req('GET', { host: 'localhost:80' }), 80)).toBeUndefined()
  })
})

describe('checkRequest: Origin (AC 2)', () => {
  it.each([
    ['http://127.0.0.1:5291', true],
    ['http://localhost:5291', true],
    ['http://[::1]:5291', true],
    ['HTTP://LOCALHOST:5291', true],
    ['https://example.com', false],
    ['http://evil.example:5291', false],
    ['http://127.0.0.1:5280', false],
    ['https://127.0.0.1:5291', false],
    ['http://127.0.0.1:5291/path', false],
    ['http://127.0.0.1', false],
    ['null', false],
    ['', false],
  ])('Origin %j is accepted: %s', (origin, ok) => {
    for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
      expect(checkRequest(req(method, { origin }), PORT) === undefined, method).toBe(ok)
    }
  })
})

describe('checkRequest: methods without Origin (AC 3)', () => {
  it.each(['GET', 'HEAD'])('%s with no Origin is accepted', (method) => {
    expect(checkRequest(req(method, {}), PORT)).toBeUndefined()
  })

  it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])('%s with no Origin is refused', (method) => {
    expect(checkRequest(req(method, {}), PORT)).toBeDefined()
  })

  it('a POST with our own Origin is accepted', () => {
    expect(checkRequest(req('POST', { origin: OWN }), PORT)).toBeUndefined()
  })
})

describe('checkRequest: allowTokenWithoutOrigin (AC 3)', () => {
  it('a POST with no Origin and the right token is accepted (header name in any case)', () => {
    expect(checkRequest(req('POST', { 'x-cc-hook-token': TOKEN }), PORT, hookGuard)).toBeUndefined()
  })

  it.each([
    ['no token', {}],
    ['a wrong token', { 'x-cc-hook-token': 'secret-token-124' }],
    ['a shorter token', { 'x-cc-hook-token': 'secret' }],
    ['an empty token', { 'x-cc-hook-token': '' }],
    ['the token in another header', { 'x-other': TOKEN }],
  ])('a POST with no Origin and %s is refused', (_, headers) => {
    expect(checkRequest(req('POST', headers), PORT, hookGuard)).toBeDefined()
  })

  it('refuses every request while there is no token yet', () => {
    const notInstalled = allowTokenWithoutOrigin('x-cc-hook-token', () => undefined)
    expect(checkRequest(req('POST', {}), PORT, notInstalled)).toBeDefined()
    expect(checkRequest(req('POST', { 'x-cc-hook-token': '' }), PORT, notInstalled)).toBeDefined()
  })

  it('reads the token at each request', () => {
    let token = 'old'
    const guard = allowTokenWithoutOrigin('x-cc-hook-token', () => token)
    token = 'new'
    expect(checkRequest(req('POST', { 'x-cc-hook-token': 'old' }), PORT, guard)).toBeDefined()
    expect(checkRequest(req('POST', { 'x-cc-hook-token': 'new' }), PORT, guard)).toBeUndefined()
  })

  it('the token does not excuse a wrong Host or a foreign Origin', () => {
    expect(checkRequest(req('POST', { host: 'evil.example', 'x-cc-hook-token': TOKEN }), PORT, hookGuard)).toBeDefined()
    expect(checkRequest(req('POST', { origin: 'https://example.com', 'x-cc-hook-token': TOKEN }), PORT, hookGuard)).toBeDefined()
  })

  it('routes without the option ignore the token', () => {
    expect(checkRequest(req('POST', { 'x-cc-hook-token': TOKEN }), PORT)).toBeDefined()
  })
})
