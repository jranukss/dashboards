import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { HooksHome, HooksRecord } from '../../shared/model.ts'
import { tempFolder } from '../../tests/fixtures/sandbox.ts'
import { installFixtureStore } from '../../tests/fixtures/stores.ts'
import { accountHome } from '../claude/accounts/homes.ts'
import { MARKER } from '../claude/hooks/install.ts'
import { createApp } from '../app.ts'
import { start } from '../main.ts'

// T21.04: hooks go in every Claude home, the helper start installs them, and GET /api/hooks lists one state per home.
let root = ''
let base = ''
let system = ''
let dataDir = ''
let close: () => Promise<unknown>
const homes = ['acc-work0001', 'acc-old00001']

beforeAll(async () => {
  root = tempFolder('cc-hooks-accounts-')
  dataDir = path.join(root, 'data')
  mkdirSync(dataDir)
  installFixtureStore('accounts', dataDir, path.join(root, 'sandbox'))
  system = path.join(root, 'claude-home')
  mkdirSync(system)
  for (const id of homes) mkdirSync(accountHome(dataDir, id), { recursive: true })
  const env = { ...process.env, CC_CLAUDE_HOME: system }
  const server = await start({ appRoot: root, dataDir, port: 0 }, (config) => createApp({ ...config, env }), { hooks: true })
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  close = () => new Promise((resolve) => server.close(resolve))
})
afterAll(async () => {
  await close()
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

const list = async () => ((await (await fetch(`${base}/api/hooks`)).json()) as { homes: HooksHome[] }).homes
const post = (route: string) => fetch(`${base}/api/hooks/${route}`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: '{}' })
const settings = (home: string) => path.join(home, 'settings.json')

describe('hooks across account homes', () => {
  it('T21.04 AC 1: the start installs in System default and both account homes, and GET /api/hooks lists three installed', async () => {
    await vi.waitFor(async () => expect((await list()).map((h) => h.state)).toEqual(['installed', 'installed', 'installed']), { timeout: 5000 })
    expect((await list()).map((h) => [h.accountId, h.home])).toEqual([['system', system], ...homes.map((id) => [id, accountHome(dataDir, id)])])
    for (const home of [system, ...homes.map((id) => accountHome(dataDir, id))]) expect(readFileSync(settings(home), 'utf8')).toContain(MARKER)
  })

  it('T21.04 AC 6: Remove hooks takes ours out of every home, and Install hooks puts them back in every one', async () => {
    const removed = (await (await post('remove')).json()) as { record: HooksRecord }
    expect(removed.record.state).toBe('removed')
    expect((await list()).map((h) => h.state)).toEqual(['removed', 'removed', 'removed'])
    for (const home of [system, ...homes.map((id) => accountHome(dataDir, id))]) expect(readFileSync(settings(home), 'utf8')).not.toContain(MARKER)
    expect(((await (await post('install')).json()) as { record: HooksRecord }).record.state).toBe('installed')
    expect((await list()).map((h) => h.state)).toEqual(['installed', 'installed', 'installed'])
  })
})
