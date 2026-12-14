import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Store } from '../../shared/model.ts'
import { STUB_CLAUDE, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { installFixtureStore } from '../../tests/fixtures/stores.ts'
import { createApp } from '../app.ts'
import type { App } from '../app.ts'
import { start } from '../main.ts'

// T21.03 AC 5: a session on a signed-out account is refused by the API before any `claude` starts.
let root = ''
let claudeHome = ''
let base = ''
let app: App | undefined
let close: () => Promise<unknown>

beforeEach(async () => {
  root = tempFolder('cc-sessions-account-')
  const dataDir = path.join(root, 'data')
  const sandbox = path.join(root, 'sandbox')
  mkdirSync(dataDir)
  mkdirSync(sandbox)
  claudeHome = tempFolder('cc-sessions-account-home-')
  installFixtureStore('accounts', dataDir, sandbox)
  const file = path.join(dataDir, 'cc-store.json')
  const store = JSON.parse(readFileSync(file, 'utf8')) as Store
  store.settings.claudeAccounts!.find((a) => a.id === 'acc-work0001')!.signedIn = 'no'
  writeFileSync(file, JSON.stringify(store))
  const env = { ...process.env, CC_FAKE_SDK: '1', CC_CLAUDE_BIN: STUB_CLAUDE, CC_CLAUDE_HOME: claudeHome }
  const server = await start({ appRoot: root, dataDir, port: 0 }, (config) => (app = createApp({ ...config, env })))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  close = () => new Promise((resolve) => server.close(resolve))
})
afterEach(async () => {
  await app?.close()
  await close()
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  rmSync(claudeHome, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

async function post(url: string, body: unknown) {
  const res = await fetch(`${base}${url}`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify(body) })
  return { status: res.status, body: (await res.json().catch(() => undefined)) as Record<string, unknown> }
}
const sessions = async () => ((await (await fetch(`${base}/api/state`)).json()) as { store: Store }).store.sessions

describe('sessions on a signed-out account (T21.03 AC 5)', () => {
  it('T21.03 continuing a session answers account-signed-out with the account id and starts nothing', async () => {
    const sent = await post('/api/sessions/s-work/send', { text: 'hello' })
    expect(sent).toMatchObject({ status: 409, body: { code: 'account-signed-out', accountId: 'acc-work0001', error: expect.stringContaining('signed out') } })
  })

  it('T21.03 a new session in a project on it is refused the same way and leaves no session record behind', async () => {
    const before = (await sessions()).length
    const made = await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-work' }, prompt: 'start' })
    expect(made).toMatchObject({ status: 409, body: { code: 'account-signed-out', accountId: 'acc-work0001' } })
    expect(await sessions()).toHaveLength(before)
  })

  it('T21.03 a project on System default still starts', async () => {
    const made = await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-home' }, prompt: 'start' })
    expect(made.status).toBe(201)
  })
})
