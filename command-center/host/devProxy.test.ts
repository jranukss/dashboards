import { createServer } from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DEV_CSP } from '../server/http/csp.ts'
import { isProxied, rendererUrl, withDevProxy } from './devProxy.ts'

let vite: Server
let viteUrl: URL
let upstreamHost: string | undefined
const fallbackSeen: string[] = []

function listen(server: Server) {
  return new Promise<number>((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)))
}

/** The helper's HTTP server with `renderer` as the dev proxy target; `run` gets its base URL. */
async function withFront(renderer: URL | undefined, run: (base: string) => Promise<void>) {
  const front = createServer(
    withDevProxy(renderer, (req, res) => {
      fallbackSeen.push(`${req.method} ${req.url}`)
      res.end('built')
    }),
  )
  const base = `http://127.0.0.1:${await listen(front)}`
  try {
    await run(base)
  } finally {
    await new Promise((resolve) => front.close(resolve))
  }
}

beforeAll(async () => {
  vite = createServer((req, res) => {
    upstreamHost = req.headers.host
    res.setHeader('content-type', req.url === '/' ? 'text/html; charset=utf-8' : 'text/javascript')
    res.end(req.url === '/' ? '<script type="module" src="/src/main.tsx"></script>' : `// vite ${req.url}`)
  })
  viteUrl = new URL(`http://127.0.0.1:${await listen(vite)}`)
})

afterAll(async () => {
  await new Promise((resolve) => vite.close(resolve))
})

describe('dev proxy', () => {
  it('non-API GETs are proxied in dev only; /api is never proxied', async () => {
    fallbackSeen.length = 0
    await withFront(viteUrl, async (base) => {
      expect(await (await fetch(`${base}/src/main.tsx?t=1`)).text()).toBe('// vite /src/main.tsx?t=1')
      expect(upstreamHost).toBe(viteUrl.host)
      expect(await (await fetch(`${base}/api/state`)).text()).toBe('built')
      expect(await (await fetch(`${base}/api`)).text()).toBe('built')
      expect(await (await fetch(`${base}/x`, { method: 'POST' })).text()).toBe('built')
    })
    expect(fallbackSeen).toEqual(['GET /api/state', 'GET /api', 'POST /x'])
  })

  it('sends the dev Content-Security-Policy on proxied HTML only', async () => {
    await withFront(viteUrl, async (base) => {
      expect((await fetch(`${base}/`)).headers.get('content-security-policy')).toBe(DEV_CSP)
      expect((await fetch(`${base}/src/main.tsx`)).headers.get('content-security-policy')).toBeNull()
    })
  })

  it('serves the built app when no renderer is set', async () => {
    fallbackSeen.length = 0
    await withFront(undefined, async (base) => {
      expect(await (await fetch(`${base}/src/main.tsx`)).text()).toBe('built')
    })
    expect(fallbackSeen).toEqual(['GET /src/main.tsx'])
  })

  it('answers 502 when the renderer server is down', async () => {
    await withFront(new URL('http://127.0.0.1:1'), async (base) => {
      expect((await fetch(`${base}/`)).status).toBe(502)
    })
  })
})

describe('isProxied and rendererUrl', () => {
  it.each([
    ['GET', '/', true],
    ['HEAD', '/assets/a.js', true],
    ['GET', '/api/state', false],
    ['GET', '/api?x=1', false],
    ['GET', '/apix', true],
    ['POST', '/', false],
  ])('%s %s -> %s', (method, url, expected) => {
    expect(isProxied(method, url)).toBe(expected)
  })

  it('accepts only an http URL on this computer', () => {
    expect(rendererUrl('http://localhost:5173')?.port).toBe('5173')
    expect(rendererUrl('http://127.0.0.1:5173/')?.hostname).toBe('127.0.0.1')
    for (const value of [undefined, '', 'nope', 'https://127.0.0.1:5173', 'http://evil.example:5173', 'http://127.0.0.1.evil.example']) expect(rendererUrl(value)).toBeUndefined()
  })
})
