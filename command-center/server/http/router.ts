/**
 * A small route table for the API: `{ method, path, handler, guard? }`, where a path segment `:name`
 * matches one segment and hands it to the handler as `params.name`. Every request, routed or not, passes
 * the localhost guard first; POST/PUT/PATCH bodies are read and parsed before the handler runs, so a
 * refused request never reaches it.
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { HttpError, hasBody, readJson } from './body.ts'
import { checkRequest } from './guard.ts'
import type { RouteGuard } from './guard.ts'

/** Answers what it routes. Anything else outside `/api/` goes to `next`; without one it gets a 404. */
export type RequestHandler = (req: IncomingMessage, res: ServerResponse, next?: () => void) => void

export interface RouteContext {
  req: IncomingMessage
  res: ServerResponse
  url: URL
  params: Record<string, string>
  /** The parsed JSON body on POST, PUT and PATCH; undefined otherwise. */
  body: unknown
}

export interface Route {
  method: string
  path: string
  handler: (ctx: RouteContext) => unknown
  guard?: RouteGuard
  /** A smaller cap on the JSON body than the default 4 MB. */
  maxBodyBytes?: number
}

export function send(res: ServerResponse, status: number, data?: unknown) {
  res.statusCode = status
  if (data === undefined) return res.end()
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify(data))
}

/** The route for this method and path with its `:param` values, or undefined. */
export function matchRoute(routes: Route[], method: string, pathname: string): { route: Route; params: Record<string, string> } | undefined {
  const parts = pathname.split('/')
  for (const route of routes) {
    if (route.method !== method) continue
    const pattern = route.path.split('/')
    if (pattern.length !== parts.length) continue
    const params: Record<string, string> = {}
    const matched = pattern.every((seg, i) => {
      if (!seg.startsWith(':')) return seg === parts[i]
      if (!parts[i]) return false
      try {
        params[seg.slice(1)] = decodeURIComponent(parts[i])
        return true
      } catch {
        return false
      }
    })
    if (matched) return { route, params }
  }
}

/** `port` is the port the server really listens on; the guard checks `Host` and `Origin` against it. */
export function createRouter(routes: Route[], options: { port: () => number }): RequestHandler {
  return async (req, res, next) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const found = matchRoute(routes, req.method ?? 'GET', url.pathname)
    const refused = checkRequest(req, options.port(), found?.route.guard)
    if (refused) return send(res, 403, { error: refused })
    if (!found) return next && !url.pathname.startsWith('/api/') ? next() : send(res, 404, { error: 'Not found' })
    try {
      const body = hasBody(req.method) ? await readJson(req, found.route.maxBodyBytes) : undefined
      await found.route.handler({ req, res, url, params: found.params, body })
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, { error: e.message })
      return send(res, 500, { error: e instanceof Error ? e.message : String(e) })
    }
  }
}
