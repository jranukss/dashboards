/**
 * Serves the built app: a file from the build folder, with every other path without a file extension
 * falling back to index.html (so a deep link such as /projects/x loads the app). Used by server/main.ts
 * (`npm start`) and by the helper (host/main.ts).
 */
import { createReadStream, promises as fs } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'
import { logServer } from '../host/log.ts'
import { setCsp } from './csp.ts'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
}

async function isFile(p: string) {
  return (await fs.stat(p).catch(() => undefined))?.isFile() ?? false
}

/** Streams `file`. If it vanishes after the existence check: 404 when nothing was sent yet, else the connection is dropped. */
function sendFile(dataDir: string, distDir: string, req: IncomingMessage, res: ServerResponse, file: string) {
  const type = TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream'
  res.statusCode = 200
  res.setHeader('content-type', type)
  if (type.startsWith('text/html')) setCsp(res)
  if (req.method === 'HEAD') return res.end()
  const stream = createReadStream(file)
  stream.on('error', () => {
    void logServer(dataDir, 'static', `static file vanished: ${path.relative(distDir, file)}`)
    if (res.headersSent) return res.destroy()
    res.removeHeader('content-type')
    res.removeHeader('content-security-policy')
    res.statusCode = 404
    res.end()
  })
  stream.pipe(res)
}

/** A file from `distDir`, or index.html for app routes (paths with no file extension). `notBuilt` is the 503 text when index.html is missing. */
export async function serveStatic(dataDir: string, distDir: string, notBuilt: string, req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405
    res.setHeader('allow', 'GET, HEAD')
    return res.end()
  }
  let pathname: string
  try {
    pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname)
  } catch {
    res.statusCode = 400
    return res.end()
  }
  const file = path.join(distDir, pathname)
  if (file.startsWith(distDir + path.sep) && (await isFile(file))) return sendFile(dataDir, distDir, req, res, file)
  if (path.extname(pathname)) {
    res.statusCode = 404
    return res.end()
  }
  const index = path.join(distDir, 'index.html')
  if (await isFile(index)) return sendFile(dataDir, distDir, req, res, index)
  res.statusCode = 503
  res.setHeader('content-type', 'text/plain; charset=utf-8')
  res.end(notBuilt)
}
