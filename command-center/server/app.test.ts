import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { createServer } from 'vite'
import { afterAll, describe, expect, it } from 'vitest'
import { freePort } from '../tests/port.ts'
import { rawRequest } from '../tests/request.ts'
import { createApp } from './app.ts'
import type { AppConfig } from './app.ts'
import { start } from './main.ts'
import { commandCenterApi } from './vite-plugin.ts'

const appRoot = mkdtempSync(path.join(os.tmpdir(), 'cc-app-'))
afterAll(() => rmSync(appRoot, { recursive: true, force: true }))

/** createApp, remembering the config each entry hands it. */
function spyApp() {
  const seen: AppConfig[] = []
  return { seen, makeApp: (config: AppConfig) => (seen.push(config), createApp(config)) }
}

describe('AppConfig', () => {
  it('port() is the real listening port', async () => {
    // npm start: CC_PORT 0 lets the OS pick, so only the listening socket knows the port.
    const main = spyApp()
    const server = await start({ appRoot, dataDir: path.join(appRoot, 'data'), port: 0 }, main.makeApp)
    try {
      expect(main.seen).toHaveLength(1)
      expect(main.seen[0].port()).toBe((server.address() as AddressInfo).port)
      expect(main.seen[0].port()).not.toBe(0)
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }

    // npm run dev: `--port` decides, whatever CC_PORT says.
    const dev = spyApp()
    const port = await freePort()
    const vite = await createServer({
      configFile: false,
      root: appRoot,
      logLevel: 'silent',
      plugins: [commandCenterApi(appRoot, dev.makeApp)],
      server: { port, strictPort: true, host: '127.0.0.1' },
    })
    try {
      await vite.listen()
      expect(dev.seen).toHaveLength(1)
      expect(dev.seen[0].port()).toBe(port)
      expect(dev.seen[0].port()).not.toBe(5280)
    } finally {
      await vite.close()
    }
  })

  it('reads and writes the store in dataDir', async () => {
    const dataDir = path.join(appRoot, 'custom-data')
    const server = await start({ appRoot, dataDir, port: 0 })
    try {
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
      const { rev } = (await (await fetch(`${base}/api/data`)).json()) as { rev: string }
      const put = await fetch(`${base}/api/data`, {
        method: 'PUT',
        headers: { origin: base, 'content-type': 'application/json' },
        body: JSON.stringify({ data: { saved: true }, baseRev: rev }),
      })
      expect(put.status).toBe(200)
      expect(await (await fetch(`${base}/api/data`)).json()).toMatchObject({ data: { saved: true } })
      expect(existsSync(path.join(dataDir, 'store.json'))).toBe(true)
      expect(existsSync(path.join(appRoot, 'data', 'store.json'))).toBe(false)
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })

  it('GET /api/state returns the empty schema-4 store on first start (T02.02 AC 1)', async () => {
    const dataDir = path.join(appRoot, 'state-data')
    const server = await start({ appRoot, dataDir, port: 0 })
    try {
      const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/state`)
      expect(res.status).toBe(200)
      const { store, rev } = (await res.json()) as { store: Record<string, unknown>; rev: number }
      expect(store).toMatchObject({ schemaVersion: 4, projects: [], tasks: [], notebooks: [], deletedFolders: [], pendingDeletes: [] })
      expect(rev).toBe(0)
      expect(existsSync(path.join(dataDir, 'cc-store.json'))).toBe(true)
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })

  it('GET /api/state answers 500 and leaves an unreadable store file alone (negative)', async () => {
    const dataDir = path.join(appRoot, 'bad-data')
    mkdirSync(dataDir, { recursive: true })
    writeFileSync(path.join(dataDir, 'cc-store.json'), '{ not json')
    const server = await start({ appRoot, dataDir, port: 0 })
    try {
      const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/state`)
      expect(res.status).toBe(500)
      expect(((await res.json()) as { error: string }).error).toMatch(/cc-store\.json is not valid JSON/)
      expect(readFileSync(path.join(dataDir, 'cc-store.json'), 'utf8')).toBe('{ not json')
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })

  it('guards every request with the real port of the dev server (T01.03 AC 1, 2, 7)', async () => {
    const port = await freePort()
    const vite = await createServer({
      configFile: false,
      root: appRoot,
      logLevel: 'silent',
      plugins: [commandCenterApi(appRoot)],
      server: { port, strictPort: true, host: '127.0.0.1' },
    })
    try {
      await vite.listen()
      expect((await rawRequest(port, { headers: { host: `127.0.0.1:${port}` } })).status).toBe(200)
      expect((await rawRequest(port, { headers: { host: '127.0.0.1:5280' } })).status).toBe(403)
      expect((await rawRequest(port, { headers: { host: 'evil.example' } })).status).toBe(403)
      expect((await rawRequest(port, { headers: { origin: 'https://example.com' } })).status).toBe(403)
      // Pages and assets too, not only /api/*.
      expect((await rawRequest(port, { path: '/', headers: { host: 'evil.example' } })).status).toBe(403)
    } finally {
      await vite.close()
    }
  })
})
