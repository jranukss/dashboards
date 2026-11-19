/**
 * Development only: while `npm run app:dev` runs, the helper answers everything that is not `/api`
 * from Vite's renderer server (`ELECTRON_RENDERER_URL`), so the window can load the helper's own
 * origin and still get HMR. The API is never proxied and the guard in front of it is unchanged.
 */
import { request } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { setCsp } from '../server/http/csp.ts'

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]'])
const HOP_BY_HOP = new Set(['connection', 'keep-alive', 'transfer-encoding', 'upgrade'])
const FORWARDED = ['accept', 'accept-language', 'if-none-match', 'if-modified-since']

/** The renderer server's URL, or undefined when it is not set or is not on this computer. */
export function rendererUrl(value: string | undefined): URL | undefined {
  if (!value) return undefined
  try {
    const url = new URL(value)
    if (url.protocol === 'http:' && LOOPBACK.has(url.hostname)) return url
  } catch {
    // Not a URL: treated as not set.
  }
}

/** GET (or HEAD) of anything outside `/api`. */
export function isProxied(method: string | undefined, url: string | undefined): boolean {
  if (method !== 'GET' && method !== 'HEAD') return false
  const pathname = (url ?? '/').split('?')[0]
  return pathname !== '/api' && !pathname.startsWith('/api/')
}

function forward(renderer: URL, req: IncomingMessage, res: ServerResponse) {
  const headers: Record<string, string> = { host: renderer.host }
  for (const name of FORWARDED) {
    const value = req.headers[name]
    if (typeof value === 'string') headers[name] = value
  }
  const upstream = request({ hostname: renderer.hostname, port: renderer.port, path: req.url, method: req.method, headers }, (answer) => {
    res.statusCode = answer.statusCode ?? 502
    for (const [name, value] of Object.entries(answer.headers)) {
      if (value !== undefined && !HOP_BY_HOP.has(name)) res.setHeader(name, value)
    }
    if (String(answer.headers['content-type']).startsWith('text/html')) setCsp(res, true)
    answer.pipe(res)
  })
  upstream.on('error', () => {
    if (res.headersSent) return res.destroy()
    res.statusCode = 502
    res.setHeader('content-type', 'text/plain; charset=utf-8')
    res.end('The renderer dev server is not answering.')
  })
  upstream.end()
}

/** What the helper does with a request the API did not take: the renderer server in development, `fallback` (the built app) otherwise. */
export function withDevProxy(renderer: URL | undefined, fallback: (req: IncomingMessage, res: ServerResponse) => void) {
  return (req: IncomingMessage, res: ServerResponse) => {
    if (renderer && isProxied(req.method, req.url)) forward(renderer, req, res)
    else fallback(req, res)
  }
}
