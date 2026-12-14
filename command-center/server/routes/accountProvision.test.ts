import { lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { tempFolder } from '../../tests/fixtures/sandbox.ts'
import { installFixtureStore } from '../../tests/fixtures/stores.ts'
import { createApp } from '../app.ts'
import { start } from '../main.ts'

let root = ''
let base = ''
let dataDir = ''
let close: () => Promise<unknown>
beforeAll(async () => {
  root = tempFolder('cc-provision-route-')
  dataDir = path.join(root, 'data')
  mkdirSync(dataDir)
  installFixtureStore('accounts', dataDir, path.join(root, 'sandbox'))
  const home = path.join(root, 'claude-home')
  mkdirSync(path.join(home, 'skills'), { recursive: true })
  writeFileSync(path.join(home, 'settings.json'), JSON.stringify({ model: 'opus' }))
  const env = { ...process.env, CC_CLAUDE_HOME: home, USERPROFILE: root, HOME: root }
  const server = await start({ appRoot: root, dataDir, port: 0 }, (config) => createApp({ ...config, env }))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  close = () => new Promise((resolve) => server.close(resolve))
})
afterAll(async () => {
  await close()
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

const post = (id: string, origin: string | null = base) => fetch(`${base}/api/accounts/${id}/provision`, { method: 'POST', headers: { ...(origin && { origin }), 'content-type': 'application/json' }, body: '{}' })

describe('POST /api/accounts/:id/provision (T21.02)', () => {
  it('T21.02 shares the default home into the account and reports each surface; a second call changes nothing', async () => {
    const first = (await (await post('acc-work0001')).json()) as { report: { surface: string; outcome: string }[] }
    const by = Object.fromEntries(first.report.map((r) => [r.surface, r.outcome]))
    expect(by).toMatchObject({ skills: 'linked', 'settings.json': 'synced' })
    const home = path.join(dataDir, 'claude-accounts', 'acc-work0001', 'home')
    expect(lstatSync(path.join(home, 'skills')).isSymbolicLink()).toBe(true)
    expect(JSON.parse(readFileSync(path.join(home, 'settings.json'), 'utf8'))).toEqual({ model: 'opus' })
    const second = (await (await post('acc-work0001')).json()) as { report: { outcome: string }[] }
    expect(new Set(second.report.map((r) => r.outcome))).toEqual(new Set(['unchanged', 'absent']))
  })

  it('T21.02 answers 404 for an account that is not there and for an id that is not plain', async () => {
    expect((await post('acc-nothere1')).status).toBe(404)
    expect((await post('system')).status).toBe(404)
    expect((await post('..%2F..')).status).toBe(404)
  })

  it('T21.02 refuses a request from another origin', async () => {
    expect((await post('acc-work0001', 'http://evil.test')).status).toBe(403)
  })
})
