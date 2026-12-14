/** `npm run dev`: mounts the API in the Vite dev server (ADR-001). */
import type { Server } from 'node:http'
import type { Plugin } from 'vite'
import { createApp, listeningPort } from './app.ts'
import type { AppConfig } from './app.ts'
import { loadConfig, requireNode } from './config.ts'
import { setCsp } from './http/csp.ts'
import { guardUpgrades } from './http/wsGuard.ts'
import { newToken } from './host/control.ts'

export function commandCenterApi(appRoot: string, makeApp = createApp, options: Pick<AppConfig, 'hooks' | 'calendar' | 'accountChecks'> = {}): Plugin {
  return {
    name: 'command-center-api',
    configureServer(server) {
      requireNode()
      const { dataDir, v1Dir } = loadConfig(appRoot)
      const app = makeApp({ dataDir, v1Dir, port: () => listeningPort(server.httpServer), ...options })
      server.httpServer?.once('close', () => void app.close())
      // The terminal socket (T17.01). Only `/api/` upgrades come here: Vite's own HMR socket is left to Vite. A page sends its Origin, so the harness needs no token of its own.
      // Vite's server is a plain HTTP server here (no `https`, no HTTP/2 in vite.config.ts).
      const http = server.httpServer as Server | null
      const token = newToken()
      if (http) guardUpgrades(http, () => ({ port: listeningPort(http), token }), app.upgrades, (pathname) => pathname.startsWith('/api/'))
      server.middlewares.use((req, res, next) => {
        if (req.method === 'GET' && req.headers.accept?.includes('text/html')) setCsp(res, true)
        next()
      })
      server.middlewares.use(app)
    },
  }
}
