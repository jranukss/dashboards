import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { HooksRecord, Store } from '../../shared/model.ts'
import { FIXTURES_DIR, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { installFixtureStore } from '../../tests/fixtures/stores.ts'
import { MARKER } from '../claude/hooks/install.ts'
import { createApp } from '../app.ts'
import { start } from '../main.ts'

let root = ''
let base = ''
let home = ''
let close: () => Promise<unknown>
beforeAll(async () => {
  root = tempFolder('cc-hooks-route-')
  const dataDir = path.join(root, 'data')
  mkdirSync(dataDir)
  installFixtureStore('default', dataDir, path.join(root, 'sandbox'))
  home = path.join(root, 'claude-home')
  mkdirSync(home)
  const env = { ...process.env, CC_CLAUDE_HOME: home }
  const server = await start({ appRoot: root, dataDir, port: 0 }, (config) => createApp({ ...config, env }))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  close = () => new Promise((resolve) => server.close(resolve))
})
afterAll(async () => {
  await close()
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

const post = (route: string, origin: string | null = base) => fetch(`${base}/api/hooks/${route}`, { method: 'POST', headers: { ...(origin && { origin }), 'content-type': 'application/json' }, body: '{}' })
const settings = () => path.join(home, 'settings.json')
const kept = async () => ((await (await fetch(`${base}/api/state`)).json()) as { store: Store }).store.meta.hooks

describe('hooks routes', () => {
  it('T12.05 install writes the entries and keeps the record, remove takes them out and keeps that', async () => {
    const installed = (await (await post('install')).json()) as { record: HooksRecord }
    expect(installed.record).toMatchObject({ state: 'installed', path: settings() })
    expect(readFileSync(settings(), 'utf8')).toContain(MARKER)
    expect(await kept()).toMatchObject({ state: 'installed' })

    const removed = (await (await post('remove')).json()) as { record: HooksRecord }
    expect(removed.record).toMatchObject({ state: 'removed' })
    expect(readFileSync(settings(), 'utf8')).not.toContain(MARKER)
    expect(await kept()).toMatchObject({ state: 'removed' })
  })

  it('T12.05 a settings file of the wrong shape answers a failed record with the shape reason and is not changed', async () => {
    const text = readFileSync(path.join(FIXTURES_DIR, 'settings-json', 'wrong-shape-hooks-string.json'), 'utf8')
    writeFileSync(settings(), text)
    const res = await post('install')
    expect(res.status).toBe(200)
    expect(((await res.json()) as { record: HooksRecord }).record).toMatchObject({ state: 'failed', reason: "settings file isn't in the format Claude Code uses" })
    expect(readFileSync(settings(), 'utf8')).toBe(text)
  })

  it('T12.05 a request with no Origin, or another one, is refused and changes nothing (negative)', async () => {
    const before = readFileSync(settings(), 'utf8')
    for (const route of ['install', 'remove']) {
      expect((await post(route, null)).status).toBe(403)
      expect((await post(route, 'http://evil.example')).status).toBe(403)
    }
    expect(readFileSync(settings(), 'utf8')).toBe(before)
  })
})
