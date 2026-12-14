/**
 * `npm start`: the daily server (ADR-001). Serves the built app from dist/, with every other path
 * falling back to index.html, and the API through the same handler the dev server uses.
 */
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { createApp, listeningPort } from './app.ts'
import type { AppConfig } from './app.ts'
import { loadConfig, requireNode } from './config.ts'
import type { Config } from './config.ts'
import { serveStatic } from './http/static.ts'

/** Only the loopback interface: nothing on the network can reach the server (R-RUN-2). */
export const HOST = '127.0.0.1'

const NOT_BUILT = 'The app is not built yet. Run npm run build, then npm start.'

/** Listens on 127.0.0.1 at `config.port`. Rejects with "Port N is already in use" instead of moving. */
export function start(config: Config, makeApp = createApp, options: Pick<AppConfig, 'hooks' | 'calendar' | 'accountChecks'> = {}): Promise<Server> {
  const distDir = path.join(config.appRoot, 'dist')
  const server = createServer()
  const app = makeApp({ dataDir: config.dataDir, v1Dir: config.v1Dir, port: () => listeningPort(server), ...options })
  server.on('request', (req, res) => app(req, res, () => void serveStatic(config.dataDir, distDir, NOT_BUILT, req, res)))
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
  start(config, createApp, { hooks: true, calendar: true, accountChecks: true }).then(
    (server) => console.log(`Command Center listening on http://${HOST}:${listeningPort(server)}`),
    (e: Error) => {
      console.error(e.message)
      process.exit(1)
    },
  )
}
