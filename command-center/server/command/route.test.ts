import { mkdirSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { installFixtureStore } from '../../tests/fixtures/stores.ts'
import { STUB_CLAUDE, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { createApp } from '../app.ts'
import { start } from '../main.ts'

let root = ''
let base = ''
let close: () => Promise<unknown>
beforeAll(async () => {
  root = tempFolder('cc-parse-route-')
  const dataDir = path.join(root, 'data')
  mkdirSync(dataDir)
  installFixtureStore('default', dataDir, path.join(root, 'sandbox'))
  const env = { ...process.env, CC_CLAUDE_BIN: STUB_CLAUDE, CC_CLAUDE_HOME: tempFolder('cc-parse-route-home-') }
  const server = await start({ appRoot: root, dataDir, port: 0 }, (config) => createApp({ ...config, env }))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  close = () => new Promise((resolve) => server.close(resolve))
})
afterAll(async () => {
  await close()
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

const post = (body: unknown, origin = base) => fetch(`${base}/api/command/parse`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) })

describe('POST /api/command/parse', () => {
  it('T11.01 answers the proposal with the project resolved', async () => {
    const res = await post({ text: '#reply:{"action":"add_task","title":"Hook up calendar","projectId":"p-dashboards","due":"2026-10-23"}' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ result: 'proposal', proposal: { action: 'add_task', title: 'Hook up calendar', projectId: 'p-dashboards', due: '2026-10-23' } })
  })

  it('T11.01 answers the archived marker, never the id', async () => {
    const out = await (await post({ text: '#reply:{"action":"add_task","title":"A","projectId":"p-oldsite"}' })).json()
    expect(out).toMatchObject({ result: 'archived' })
    expect(JSON.stringify(out)).not.toContain('p-oldsite')
  })

  it('T11.01 refuses bad input and foreign origins', async () => {
    expect((await post({})).status).toBe(400)
    expect((await post({ text: 'x'.repeat(2001) })).status).toBe(400)
    expect((await post({ text: 'x', currentProjectId: 3 })).status).toBe(400)
    expect((await post({ text: 'hi' }, 'https://example.com')).status).toBe(403)
  })
})
