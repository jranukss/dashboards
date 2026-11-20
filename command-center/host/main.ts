/**
 * The helper (ADR-013 amended, ADR-020): the v1 server (`createApp`, ADR-001) running in its own
 * process, which the app starts as its own executable run as Node (`ELECTRON_RUN_AS_NODE=1`). It
 * listens on a free port of 127.0.0.1, serves the built renderer (or proxies Vite's in development),
 * and answers `hello` on the control pipe so the app learns the port.
 *
 * T14.02: an ordinary child of the app. It exits when the app quits or dies (its IPC channel
 * closes). Detaching, adopting and surviving the app are T20.01.
 */
import { createServer } from 'node:http'
import path from 'node:path'
import { createApp, listeningPort } from '../server/app.ts'
import { loadConfig } from '../server/config.ts'
import { controlPath, PROTOCOL, startControl } from '../server/host/control.ts'
import { logServer } from '../server/host/log.ts'
import { serveStatic } from '../server/http/static.ts'
import { rendererUrl, withDevProxy } from './devProxy.ts'
import { APP_VERSION } from './version.ts'

const HOST = '127.0.0.1'
const NOT_BUILT = 'The app is not built yet. Run npm run app:build.'

async function main() {
  // Built to out/main/host.js, so the command-center folder is two levels up.
  const { appRoot, dataDir, v1Dir } = loadConfig(path.resolve(import.meta.dirname, '..', '..'))
  const distDir = path.join(appRoot, 'out', 'renderer')
  const startedAt = Date.now()

  const server = createServer()
  // hooks stay off until T14.06: the hook command must run through the app's executable first.
  const app = createApp({ dataDir, v1Dir, port: () => listeningPort(server), calendar: true })
  const fallback = withDevProxy(rendererUrl(process.env.ELECTRON_RENDERER_URL), (req, res) => void serveStatic(dataDir, distDir, NOT_BUILT, req, res))
  server.on('request', (req, res) => app(req, res, () => fallback(req, res)))
  server.on('close', () => void app.close())
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, HOST, resolve)
  })

  // CC_HOST_FAIL=1 (tests only): a helper that never answers hello, to see the app's error page.
  if (process.env.CC_HOST_FAIL !== '1') {
    await startControl(controlPath(dataDir), () => ({ version: APP_VERSION, protocol: PROTOCOL, pid: process.pid, startedAt, port: listeningPort(server) }))
  }

  const stop = () => {
    server.close()
    server.closeAllConnections()
    void app.close().finally(() => process.exit(0))
  }
  process.on('disconnect', stop)
  process.on('SIGTERM', stop)
  void logServer(dataDir, 'host', `helper ${process.pid} listening on ${HOST}:${listeningPort(server)}`)
}

main().catch((e: Error) => {
  console.error(e.message)
  process.exit(1)
})
