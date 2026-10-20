import { createServer } from 'node:http'
import type { Server } from 'node:http'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { rawRequest } from '../../tests/request.ts'
import { listeningPort } from '../app.ts'
import { HttpError } from './body.ts'
import { allowTokenWithoutOrigin } from './guard.ts'
import { createRouter, matchRoute, send } from './router.ts'
import type { Route, RouteContext } from './router.ts'

const MB = 1024 * 1024
const TOKEN = 'hook-token'

let server: Server
let port: number
let own: string
/** What each handler saw, in order. */
let calls: { path: string; params: Record<string, string>; body: unknown }[]

const record = (ctx: RouteContext) => {
  calls.push({ path: ctx.url.pathname, params: ctx.params, body: ctx.body })
  send(ctx.res, 200, { ok: true })
}

const routes: Route[] = [
  { method: 'GET', path: '/api/health', handler: record },
  { method: 'GET', path: '/api/projects/:id/claude-md', handler: record },
  { method: 'POST', path: '/api/things', handler: record },
  { method: 'PUT', path: '/api/things/:id', handler: record },
  { method: 'POST', path: '/api/hooks', handler: record, guard: allowTokenWithoutOrigin('x-cc-hook-token', () => TOKEN) },
  {
    method: 'GET',
    path: '/api/teapot',
    handler: () => {
      throw new HttpError(418, 'I am a teapot')
    },
  },
  {
    method: 'GET',
    path: '/api/broken',
    handler: async () => {
      throw new Error('Something broke')
    },
  },
]

beforeAll(async () => {
  const router = createRouter(routes, { port: () => listeningPort(server) })
  server = createServer((req, res) => router(req, res, req.url === '/next' ? () => send(res, 200, { from: 'next' }) : undefined))
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  port = listeningPort(server)
  own = `http://127.0.0.1:${port}`
})

afterAll(() => new Promise((resolve) => server.close(resolve)))

beforeEach(() => {
  calls = []
})

const json = { 'content-type': 'application/json' }

describe('matchRoute', () => {
  it('matches literal paths by method', () => {
    expect(matchRoute(routes, 'GET', '/api/health')?.route).toBe(routes[0])
    expect(matchRoute(routes, 'POST', '/api/health')).toBeUndefined()
  })

  it('hands :param segments over, decoded', () => {
    expect(matchRoute(routes, 'GET', '/api/projects/p%201/claude-md')?.params).toEqual({ id: 'p 1' })
    expect(matchRoute(routes, 'PUT', '/api/things/42')?.params).toEqual({ id: '42' })
  })

  it('does not match an empty, extra, missing or malformed segment', () => {
    for (const p of ['/api/projects//claude-md', '/api/projects/a/b/claude-md', '/api/projects/claude-md', '/api/projects/%E0%A4%A/claude-md', '/api/health/', '/api']) {
      expect(matchRoute(routes, 'GET', p), p).toBeUndefined()
    }
  })
})

describe('createRouter', () => {
  it('routes with params and the query string left out', async () => {
    const res = await rawRequest(port, { path: '/api/projects/abc/claude-md?x=1' })
    expect(res.status).toBe(200)
    expect(calls).toEqual([{ path: '/api/projects/abc/claude-md', params: { id: 'abc' }, body: undefined }])
  })

  it('answers 404 JSON for an unknown /api/* route or method', async () => {
    for (const [method, path] of [['GET', '/api/nope'], ['DELETE', '/api/health'], ['GET', '/api/']]) {
      const res = await rawRequest(port, { method, path, headers: { origin: own } })
      expect(res.status, `${method} ${path}`).toBe(404)
      expect(JSON.parse(res.body)).toEqual({ error: 'Not found' })
    }
  })

  it('passes other paths to next, or answers 404 without one', async () => {
    expect(JSON.parse((await rawRequest(port, { path: '/next' })).body)).toEqual({ from: 'next' })
    expect((await rawRequest(port, { path: '/elsewhere' })).status).toBe(404)
  })

  it('hands the parsed JSON body to the handler', async () => {
    const res = await rawRequest(port, { method: 'PUT', path: '/api/things/7', headers: { origin: own, ...json }, body: '{"name":"x"}' })
    expect(res.status).toBe(200)
    expect(calls).toEqual([{ path: '/api/things/7', params: { id: '7' }, body: { name: 'x' } }])
  })

  it('answers with the status of an HttpError, and 500 with the reason for anything else', async () => {
    expect(await rawRequest(port, { path: '/api/teapot' })).toEqual({ status: 418, body: JSON.stringify({ error: 'I am a teapot' }) })
    expect(await rawRequest(port, { path: '/api/broken' })).toEqual({ status: 500, body: JSON.stringify({ error: 'Something broke' }) })
  })
})

describe('createRouter: the guard runs first and the handler never sees a refused request', () => {
  it('403 for Host: evil.example on a route, an unknown route and a non-API path (AC 1)', async () => {
    for (const path of ['/api/health', '/api/nope', '/next']) {
      const res = await rawRequest(port, { path, headers: { host: 'evil.example' } })
      expect(res.status, path).toBe(403)
      expect(JSON.parse(res.body).error).toMatch(/only answers/)
    }
    expect(calls).toEqual([])
  })

  it('403 for a foreign Origin on any method (AC 2)', async () => {
    for (const [method, path] of [['GET', '/api/health'], ['POST', '/api/things'], ['GET', '/next']]) {
      const res = await rawRequest(port, { method, path, headers: { origin: 'https://example.com', ...json }, body: method === 'POST' ? '{}' : undefined })
      expect(res.status, `${method} ${path}`).toBe(403)
    }
    expect(calls).toEqual([])
  })

  it('403 for a POST with no Origin; the token route takes the right token only (AC 3)', async () => {
    expect((await rawRequest(port, { method: 'POST', path: '/api/things', headers: json, body: '{}' })).status).toBe(403)
    expect((await rawRequest(port, { method: 'POST', path: '/api/hooks', headers: json, body: '{}' })).status).toBe(403)
    expect((await rawRequest(port, { method: 'POST', path: '/api/hooks', headers: { ...json, 'x-cc-hook-token': 'wrong' }, body: '{}' })).status).toBe(403)
    expect(calls).toEqual([])
    const res = await rawRequest(port, { method: 'POST', path: '/api/hooks', headers: { ...json, 'x-cc-hook-token': TOKEN }, body: '{"event":"Stop"}' })
    expect(res.status).toBe(200)
    expect(calls).toEqual([{ path: '/api/hooks', params: {}, body: { event: 'Stop' } }])
  })

  it('413 for a 5 MB JSON body (AC 4)', async () => {
    const body = JSON.stringify({ text: 'x'.repeat(5 * MB) })
    const res = await rawRequest(port, { method: 'POST', path: '/api/things', headers: { origin: own, ...json }, body })
    expect(res.status).toBe(413)
    expect(calls).toEqual([])
  })

  it('413 for a 5 MB body sent without Content-Length (chunked)', async () => {
    const res = await rawRequest(port, { method: 'POST', path: '/api/things', headers: { origin: own, ...json, 'transfer-encoding': 'chunked' }, body: `"${'x'.repeat(5 * MB)}"` })
    expect(res.status).toBe(413)
    expect(calls).toEqual([])
  })

  it('415 for a POST with Content-Type: text/plain (AC 5)', async () => {
    const res = await rawRequest(port, { method: 'POST', path: '/api/things', headers: { origin: own, 'content-type': 'text/plain' }, body: '{}' })
    expect(res.status).toBe(415)
    expect(calls).toEqual([])
  })

  it('400 for invalid JSON', async () => {
    const res = await rawRequest(port, { method: 'POST', path: '/api/things', headers: { origin: own, ...json }, body: '{' })
    expect(res.status).toBe(400)
    expect(calls).toEqual([])
  })

  it('checks Host against the port it really listens on (AC 7)', async () => {
    expect((await rawRequest(port, { headers: { host: `127.0.0.1:${port}` } })).status).toBe(200)
    expect((await rawRequest(port, { headers: { host: `localhost:${port}` } })).status).toBe(200)
    expect((await rawRequest(port, { headers: { host: `[::1]:${port}` } })).status).toBe(200)
    expect((await rawRequest(port, { headers: { host: '127.0.0.1:5280' } })).status).toBe(port === 5280 ? 200 : 403)
  })
})
