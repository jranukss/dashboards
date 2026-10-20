/** `npm run dev`: mounts the API in the Vite dev server (ADR-001). */
import type { Plugin } from 'vite'
import { createApp, listeningPort } from './app.ts'
import { loadConfig, requireNode } from './config.ts'

export function commandCenterApi(appRoot: string, makeApp = createApp): Plugin {
  return {
    name: 'command-center-api',
    configureServer(server) {
      requireNode()
      const { dataDir } = loadConfig(appRoot)
      const app = makeApp({ dataDir, port: () => listeningPort(server.httpServer) })
      server.httpServer?.once('close', () => void app.close())
      server.middlewares.use(app)
    },
  }
}
