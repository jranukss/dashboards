import { request } from 'node:http'

export interface RawResponse {
  status: number
  body: string
}

/**
 * One HTTP request to 127.0.0.1 with exactly these headers. Unlike fetch, it can set `Host` and leave
 * out `Origin` and `Content-Type`, which the guard tests need.
 */
export function rawRequest(port: number, options: { method?: string; path?: string; headers?: Record<string, string>; body?: string | Buffer } = {}): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, method: options.method ?? 'GET', path: options.path ?? '/api/health', headers: { host: `127.0.0.1:${port}`, ...options.headers } }, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (d) => (body += d))
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body }))
    })
    req.on('error', reject)
    req.end(options.body)
  })
}
