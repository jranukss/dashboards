import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { get, request } from 'node:http'
import { createRequire } from 'node:module'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { askHello, askStop, controlPath } from '../../server/host/control.ts'
import { removeSandbox, tempFolder } from '../fixtures/sandbox.ts'
import { launchApp } from './launch.ts'
import type { App } from './launch.ts'
import { isAlive, waitForExit } from './launchEnv.ts'

// T20.01: the helper is detached, adopted on the next launch, and exits when idle. Each test launches its own
// app on its own pipe. `electron` resolves to the path of the Electron executable, which runs the helper as Node.
const electronPath = createRequire(import.meta.url)('electron') as string
const HOST_ENTRY = path.resolve(import.meta.dirname, '..', '..', 'out', 'main', 'host.js')
const WS_TOKEN_HEADER = 'x-cc-host-token'

const hostLog = (app: App) => readFileSync(path.join(app.dataDir, 'logs', 'host.log'), 'utf8')
const startLines = (app: App) => hostLog(app).split('\n').filter((line) => line.includes('helper started:'))

/** The HTTP status of GET `route` on the helper, with its own Origin as the page sends it. */
function status(port: number, route: string): Promise<number> {
  return new Promise((resolve, reject) => {
    get({ host: '127.0.0.1', port, path: route, headers: { Origin: `http://127.0.0.1:${port}` } }, (res) => {
      res.resume()
      resolve(res.statusCode ?? 0)
    }).on('error', reject)
  })
}

/** The status the helper answers a WebSocket upgrade to `/api/_ws-echo` with: 101 means the socket opened. */
function upgrade(port: number, headers: Record<string, string>, query = ''): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = request({
      host: '127.0.0.1',
      port,
      path: `/api/_ws-echo${query}`,
      headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==', ...headers },
    })
    req.on('upgrade', (res, socket) => {
      socket.destroy()
      resolve(res.statusCode ?? 0)
    })
    req.on('response', (res) => {
      res.resume()
      resolve(res.statusCode ?? 0)
    })
    req.on('error', reject)
    req.end()
  })
}

test('T20.01 quit leaves the helper serving; relaunch adopts the same pid', async () => {
  const first = await launchApp({ store: 'default' })
  let second: App | undefined
  try {
    expect(first.page.url()).toMatch(new RegExp(`^http://127\\.0\\.0\\.1:${first.helperPort}/`))
    await first.quit()
    expect(isAlive(first.helperPid), 'the helper outlives the app').toBe(true)
    expect(await status(first.helperPort, '/api/state'), '/api/state still answers').toBe(200)

    second = await launchApp({ store: 'default', root: first.root, pipe: first.pipe })
    expect(second.helperPid, 'the same helper').toBe(first.helperPid)
    expect(second.helperPort).toBe(first.helperPort)
    await expect(second.page.getByRole('main').getByRole('link', { name: /^Playground/ })).toBeVisible()
    expect(startLines(first), 'no second helper started').toHaveLength(1)
  } finally {
    await second?.stop()
    await first.stop()
  }
})

test('T20.01 a second helper started by hand exits at once, without touching the pipe or the store', async () => {
  const app = await launchApp({ store: 'default' })
  const spare = tempFolder('cc-second-helper-')
  try {
    // On Windows the pipe is named by CC_HOST_PIPE alone, so the second helper gets an empty data folder of its own:
    // if it touched the store, a cc-store.json would appear there. On macOS the socket is in the data folder, so it shares it.
    const dataDir = process.platform === 'win32' ? spare : app.dataDir
    const startedAt = Date.now()
    const second = spawn(electronPath, [HOST_ENTRY], { env: { ...app.env, CC_DATA: dataDir, ELECTRON_RUN_AS_NODE: '1' }, stdio: 'ignore', windowsHide: true })
    const code = await new Promise<number | null>((resolve) => second.once('exit', resolve))
    expect(code).toBe(0)
    expect(Date.now() - startedAt, 'exits within 1 s').toBeLessThan(1000)
    expect(readFileSync(path.join(dataDir, 'logs', 'host.log'), 'utf8')).toContain('another helper is running')
    if (dataDir === spare) expect(existsSync(path.join(spare, 'cc-store.json')), 'the second helper never opened the store').toBe(false)
    // The first helper still owns the pipe.
    expect((await askHello(controlPath(app.dataDir, app.env))).pid).toBe(app.helperPid)
  } finally {
    await app.stop()
    removeSandbox(spare)
  }
})

test('T20.01 host.log has the start line with version, pid and port, and never the token', async () => {
  const app = await launchApp({ store: 'default' })
  try {
    const [line] = startLines(app)
    expect(line).toMatch(new RegExp(`helper started: version \\S+, pid ${app.helperPid}, port ${app.helperPort}$`))
    expect(app.helperToken).toMatch(/^[0-9a-f]{64}$/)
    expect(hostLog(app)).not.toContain(app.helperToken)
  } finally {
    await app.stop()
  }
})

test('T20.01 idle helper exits; with a window connected it stays', async () => {
  const app = await launchApp({ store: 'default', env: { CC_HOST_IDLE_MS: '2000' } })
  try {
    // A window is connected: well past the idle time the helper is still there.
    await app.page.waitForTimeout(5000)
    expect(isAlive(app.helperPid), 'a connected window keeps the helper').toBe(true)
    await app.quit()
    expect(await waitForExit(app.helperPid, 15_000), 'the idle helper exits').toBe(true)
    expect(hostLog(app)).toContain('stopping: idle')
  } finally {
    await app.stop()
  }
})

test.describe('WebSocket upgrade', () => {
  test('T20.01 WebSocket upgrade: page origin opens; foreign origin and missing token get 403', async () => {
    const app = await launchApp({ store: 'default', env: { CC_TEST_ROUTES: '1' } })
    try {
      const { helperPort: port, helperToken: token } = app
      // The window's own page: its WebSocket carries the helper's Origin and needs no token.
      const opened = await app.page.evaluate((url) => new Promise<boolean>((resolve) => {
        const socket = new WebSocket(url)
        socket.onopen = () => (socket.close(), resolve(true))
        socket.onerror = () => resolve(false)
      }), `ws://127.0.0.1:${port}/api/_ws-echo`)
      expect(opened, 'the page opens its own WebSocket').toBe(true)

      expect(await upgrade(port, { Origin: `http://127.0.0.1:${port}` })).toBe(101)
      expect(await upgrade(port, { [WS_TOKEN_HEADER]: token })).toBe(101)

      expect(await upgrade(port, { Origin: 'http://evil.example' })).toBe(403)
      expect(await upgrade(port, { Origin: 'http://evil.example', [WS_TOKEN_HEADER]: token }), 'a foreign page is refused even with the token').toBe(403)
      expect(await upgrade(port, {})).toBe(403)
      expect(await upgrade(port, { [WS_TOKEN_HEADER]: 'f'.repeat(64) })).toBe(403)
      expect(await upgrade(port, {}, `?token=${token}`), 'a token in the URL is not accepted (CR20.01-03)').toBe(403)
    } finally {
      await app.stop()
    }
  })

  test('T20.01 a restarted helper refuses the old token', async () => {
    const first = await launchApp({ store: 'default', env: { CC_TEST_ROUTES: '1' } })
    let second: App | undefined
    try {
      const old = first.helperToken
      await first.quit()
      await askStop(controlPath(first.dataDir, first.env))
      expect(await waitForExit(first.helperPid, 10_000)).toBe(true)

      second = await launchApp({ store: 'default', root: first.root, pipe: first.pipe, env: { CC_TEST_ROUTES: '1' } })
      expect(second.helperPid).not.toBe(first.helperPid)
      expect(second.helperToken).not.toBe(old)
      expect(await upgrade(second.helperPort, { [WS_TOKEN_HEADER]: second.helperToken })).toBe(101)
      expect(await upgrade(second.helperPort, { [WS_TOKEN_HEADER]: old })).toBe(403)
    } finally {
      await second?.stop()
      await first.stop()
    }
  })
})
