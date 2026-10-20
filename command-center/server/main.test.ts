import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { start } from './main.ts'

const appRoot = mkdtempSync(path.join(os.tmpdir(), 'cc-main-'))
let server: Server
let base: string

beforeAll(async () => {
  mkdirSync(path.join(appRoot, 'dist', 'assets'), { recursive: true })
  writeFileSync(path.join(appRoot, 'dist', 'index.html'), '<!doctype html><title>Command Center</title>')
  writeFileSync(path.join(appRoot, 'dist', 'assets', 'app.js'), 'console.log(1)')
  server = await start({ appRoot, dataDir: path.join(appRoot, 'data'), port: 0 })
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve))
  rmSync(appRoot, { recursive: true, force: true })
})

describe('main', () => {
  it('binds 127.0.0.1', () => {
    expect((server.address() as AddressInfo).address).toBe('127.0.0.1')
  })

  it('answers the API', async () => {
    const res = await fetch(`${base}/api/health`)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
  })

  it('keeps unknown /api/* routes a JSON 404, not the SPA page', async () => {
    const res = await fetch(`${base}/api/nope`)
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'Not found' })
  })

  it('serves files from dist/ with their type', async () => {
    const res = await fetch(`${base}/assets/app.js`)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('text/javascript; charset=utf-8')
    expect(await res.text()).toBe('console.log(1)')
  })

  it('falls back to index.html for app routes', async () => {
    for (const route of ['/', '/projects/anything']) {
      const res = await fetch(`${base}${route}`)
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8')
      expect(await res.text()).toContain('<title>Command Center</title>')
    }
  })

  it('answers 404 for a missing file instead of the page', async () => {
    expect((await fetch(`${base}/assets/missing.js`)).status).toBe(404)
  })

  it('never serves files outside dist/', async () => {
    writeFileSync(path.join(appRoot, 'secret.txt'), 'secret')
    for (const route of ['/..%2fsecret.txt', '/%2e%2e/secret.txt', '/..%5csecret.txt']) {
      const res = await fetch(`${base}${route}`)
      expect(await res.text()).not.toBe('secret')
    }
  })

  it('refuses methods other than GET and HEAD outside the API', async () => {
    const res = await fetch(`${base}/`, { method: 'POST', headers: { origin: base } })
    expect(res.status).toBe(405)
  })

  it('fails with "port in use" when the port is taken', async () => {
    const port = (server.address() as AddressInfo).port
    await expect(start({ appRoot, dataDir: path.join(appRoot, 'data'), port })).rejects.toThrow(`Port ${port} is already in use`)
  })
})
