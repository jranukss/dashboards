/**
 * The helper (ADR-013 amended, ADR-020): the v1 server (`createApp`, ADR-001) running in its own
 * process, which the app starts as its own executable run as Node (`ELECTRON_RUN_AS_NODE=1`). It
 * listens on a free port of 127.0.0.1, serves the built renderer (or proxies Vite's in development),
 * and answers `hello` on the control pipe so the app learns the port and the WebSocket token.
 *
 * T20.01: detached and long-lived. Listening on the control pipe comes first and is the singleton lock:
 * a second helper exits at once, before it touches the store. The helper outlives the app and exits when
 * it is told to `stop`, when it has been idle for ten minutes (host/idle.ts), or on a fatal error. It has
 * no console, so it writes `data/logs/host.log`.
 *
 * T20.02: before it serves anything it sweeps what a dead helper left (host/sweep.ts).
 *
 * T20.03: `stop` ends every Claude process tree and records the sessions it stopped (host/stop.ts) before the helper exits.
 * T20.06: `stop` with `quitting: true` also checks that every recorded `claude` is gone and reports the ones that are not (host/stop.ts `stopAndCheck`).
 * T20.09: the app's subscription on the control pipe is told what needs Juan (`attention`, `notify`, server/host/attention.ts) and, before the helper ends on purpose, `exiting`.
 * T17.01: the terminal WebSocket (`/api/terminal/:sessionId`) is served here, behind the upgrade guard.
 */
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'
import { createApp, listeningPort } from '../server/app.ts'
import { loadConfig } from '../server/config.ts'
import { createAttentionFeed } from '../server/host/attention.ts'
import type { AttentionFeed } from '../server/host/attention.ts'
import { controlPath, newToken, PROTOCOL, startControl, writeToken } from '../server/host/control.ts'
import type { Hello } from '../server/host/control.ts'
import type { QuitReport } from '../server/host/quitStop.ts'
import { logHost, startLine } from '../server/host/hostLog.ts'
import { hostEnv } from '../server/host/paths.ts'
import { guardUpgrades, wsEchoRoute } from '../server/http/wsGuard.ts'
import { serveStatic } from '../server/http/static.ts'
import { rendererUrl, withDevProxy } from './devProxy.ts'
import { idleMsFromEnv, watchIdle } from './idle.ts'
import { sweepAtStart } from './sweep.ts'
import { helperVersion } from './version.ts'

const HOST = '127.0.0.1'
const NOT_BUILT = 'The app is not built yet. Run npm run app:build.'

// Built to out/main/host.js, so the command-center folder is two levels up.
const { appRoot, dataDir, v1Dir } = loadConfig(path.resolve(import.meta.dirname, '..', '..'))

/** Logs `message` to host.log, then exits with `code`. */
function exitWith(code: number, message: string): Promise<never> {
  return logHost(dataDir, message).then(() => process.exit(code))
}

async function main() {
  // CC_HOST_FAIL_START=1 (tests only): a helper that exits at once, to see the app's "couldn't start" page, while the file `fail-start` is in the data folder (delete it to remove the cause).
  if (process.env.CC_HOST_FAIL_START === '1' && existsSync(path.join(dataDir, 'fail-start'))) return exitWith(1, 'cannot start: fail-start is set (CC_HOST_FAIL_START, tests only)')
  const distDir = path.join(appRoot, 'out', 'renderer')
  const startedAt = Date.now()
  const token = newToken()
  let hello: Hello | undefined
  let stopping = false
  let stopIdle = () => {}
  let closeControl = async () => {}
  const server = createServer()
  let closeApp = async () => {}
  let stopAndCheck = async (): Promise<QuitReport> => ({ ok: true, survivors: [] })
  let stopSessions = async () => 0
  let stopAsked: Promise<QuitReport | undefined> | undefined
  let pushControl = (_message: object): Promise<void> => Promise.resolve()
  let feed: AttentionFeed | undefined

  /** Tells the app on the pipe that this helper ends on purpose, so its crash watch does not start another (T20.09). */
  const announceExit = (reason: 'idle' | 'stop') => pushControl({ cmd: 'exiting', reason })

  const shutdown = async (code: number, reason: string, exiting?: 'idle' | 'stop') => {
    if (stopping) return
    stopping = true
    stopIdle()
    feed?.stop()
    if (exiting) await announceExit(exiting)
    await logHost(dataDir, `helper ${process.pid} stopping: ${reason}`)
    server.close()
    server.closeAllConnections()
    await closeApp().catch(() => undefined)
    await closeControl()
    process.exit(code)
  }

  /** The stop of the sessions, once: a second `stop` (or the report that follows a quitting one) is the same one. `quitting` also checks that every `claude` is gone (T20.06). */
  const stopEverything = (quitting: boolean): Promise<QuitReport | undefined> =>
    (stopAsked ??= (async () => {
      try {
        if (quitting) {
          const report = await stopAndCheck()
          await logHost(dataDir, `stopped the sessions for Quit and stop Claude: ${report.ok ? 'every Claude process is gone' : `${report.survivors.length} Claude process(es) still running`}`)
          return report
        }
        await logHost(dataDir, `stopped ${await stopSessions()} working or waiting session(s)`)
      } catch (e) {
        await logHost(dataDir, `stopping the sessions failed: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`)
        if (quitting) return { ok: false, survivors: [] }
      }
      return undefined
    })())

  /** `stop` from the control pipe: the sessions are stopped and recorded, then the helper exits. */
  const stopRequested = async () => {
    await announceExit('stop')
    await stopEverything(false)
    await shutdown(0, 'stop requested')
  }

  process.on('uncaughtException', (e) => void exitWith(1, `uncaught error: ${e.stack ?? e.message}`))
  process.on('unhandledRejection', (e) => void exitWith(1, `unhandled rejection: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`))
  process.on('SIGTERM', () => void shutdown(0, 'SIGTERM'))

  // CC_HOST_FAIL=1 (tests only): a helper that never answers hello, to see the app's error page.
  if (process.env.CC_HOST_FAIL !== '1') {
    const control = await startControl(controlPath(dataDir), {
      hello: () => hello,
      stop: () => void stopRequested(),
      stopAndQuit: async () => (await stopEverything(true)) ?? { ok: true, survivors: [] },
      attention: () => {
        const numbers = feed?.current()
        return numbers && { cmd: 'attention', ...numbers }
      },
    })
    if (!control.listening) return exitWith(0, `another helper is running${control.other ? ` (pid ${control.other.pid})` : ''}: this one exits`)
    closeControl = control.close
    pushControl = control.push
  }

  let clients = 0
  // hooks: Claude's hook command runs through this executable as Node (T14.06), and the helper owns the endpoint and config (ADR-020).
  const app = createApp({
    dataDir,
    v1Dir,
    port: () => listeningPort(server),
    hooks: true,
    calendar: true,
    accountChecks: true,
    onConnections: (open) => (clients = open),
    onEvent: (event) => feed?.event(event),
    helper: { version: helperVersion(), pid: process.pid, startedAt },
    // Before anything is served: what a helper that died left running is stopped, and its working sessions say so (T20.02). A sweep that fails is logged and never keeps the helper from starting.
    onOpen: (store) =>
      sweepAtStart({ store, host: hostEnv(), log: (message) => void logHost(dataDir, message) }).then(
        ({ killed, stopped }) => (killed || stopped ? logHost(dataDir, `sweep: stopped ${killed} Claude process tree(s) and ${stopped} session(s) left by an earlier helper`) : undefined),
        (e: Error) => logHost(dataDir, `sweep failed: ${e.stack ?? e.message}`),
      ).then(() => {
        // What the app's tray shows (T20.09): from the swept store on, every change is recomputed and pushed to the subscribers.
        feed = createAttentionFeed({ store, push: (message) => void pushControl(message) })
      }),
  })
  closeApp = () => app.close()
  stopSessions = () => app.stopSessions()
  stopAndCheck = async () => app.stopAndCheck()
  const fallback = withDevProxy(rendererUrl(process.env.ELECTRON_RENDERER_URL), (req, res) => void serveStatic(dataDir, distDir, NOT_BUILT, req, res))
  server.on('request', (req, res) => app(req, res, () => fallback(req, res)))
  // Nothing is answered, not even hello, before the sweep is done (T20.02).
  await app.whenOpen
  guardUpgrades(server, () => ({ port: listeningPort(server), token }), { ...app.upgrades, ...(process.env.CC_TEST_ROUTES === '1' ? { '/api/_ws-echo': wsEchoRoute } : {}) })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, HOST, resolve)
  })

  // The token is a file only the user can read, not part of `hello` (T20.03, CR20.01-02). It is there before anyone is told the port.
  await writeToken(dataDir, token)
  hello = { version: helperVersion(), protocol: PROTOCOL, pid: process.pid, startedAt, port: listeningPort(server) }
  await logHost(dataDir, startLine(hello))
  stopIdle = watchIdle({ idleMs: idleMsFromEnv(), clients: () => clients, processes: () => app.liveProcesses(), held: () => app.heldMessages(), onIdle: () => void shutdown(0, 'idle', 'idle') })
}

main().catch((e: Error) => exitWith(1, `could not start: ${e.stack ?? e.message}`))
