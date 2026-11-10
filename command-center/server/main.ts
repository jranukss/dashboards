/**
 * `npm start`: the daily server (ADR-001). Serves the built app from dist/, with every other path
 * falling back to index.html, and the API through the same handler the dev server uses.
 */
import { createReadStream, promises as fs } from 'node:fs'
import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { createApp, listeningPort } from './app.ts'
import type { AppConfig } from './app.ts'
import { loadConfig, requireNode } from './config.ts'
import type { Config } from './config.ts'
import { logServer } from './host/log.ts'

/** Only the loopback interface: nothing on the network can reach the server (R-RUN-2). */
export const HOST = '127.0.0.1'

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
function sendFile(config: Config, distDir: string, req: IncomingMessage, res: ServerResponse, file: string) {
  res.statusCode = 200
  res.setHeader('content-type', TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream')
  if (req.method === 'HEAD') return res.end()
  const stream = createReadStream(file)
  stream.on('error', () => {
    void logServer(config.dataDir, 'static', `static file vanished: ${path.relative(distDir, file)}`)
    if (res.headersSent) return res.destroy()
    res.removeHeader('content-type')
    res.statusCode = 404
    res.end()
  })
  stream.pipe(res)
}

/** A file from dist/, or index.html for app routes (paths with no file extension). */
async function serveStatic(config: Config, distDir: string, req: IncomingMessage, res: ServerResponse) {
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
  if (file.startsWith(distDir + path.sep) && (await isFile(file))) return sendFile(config, distDir, req, res, file)
  if (path.extname(pathname)) {
    res.statusCode = 404
    return res.end()
  }
  const index = path.join(distDir, 'index.html')
  if (await isFile(index)) return sendFile(config, distDir, req, res, index)
  res.statusCode = 503
  res.setHeader('content-type', 'text/plain; charset=utf-8')
  res.end('The app is not built yet. Run npm run build, then npm start.')
}

/** Listens on 127.0.0.1 at `config.port`. Rejects with "Port N is already in use" instead of moving. */
export function start(config: Config, makeApp = createApp, options: Pick<AppConfig, 'hooks' | 'calendar'> = {}): Promise<Server> {
  const distDir = path.join(config.appRoot, 'dist')
  const server = createServer()
  const app = makeApp({ dataDir: config.dataDir, port: () => listeningPort(server), ...options })
  server.on('request', (req, res) => app(req, res, () => void serveStatic(config, distDir, req, res)))
  server.on('close', () => void app.close())
  return new Promise((resolve, reject) => {
    server.once('error', (e: NodeJS.ErrnoException) => {
      void app.close()
      reject(e.code === 'EADDRINUSE' ? new Error(`Port ${config.port} is already in use. Stop the other Command Center, or set CC_PORT.`) : e)
    })
    server.listen(config.port, HOST, () => resolve(server))
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  requireNode()
  // Built to dist-server/main.js, so the app folder is one level up (as it is for server/main.ts).
  let config: Config
  try {
    config = loadConfig(path.resolve(import.meta.dirname, '..'))
  } catch (e) {
    console.error((e as Error).message)
    process.exit(1)
  }
  start(config, createApp, { hooks: true, calendar: true }).then(
    (server) => console.log(`Command Center listening on http://${HOST}:${listeningPort(server)}`),
    (e: Error) => {
      console.error(e.message)
      process.exit(1)
    },
  )
}
