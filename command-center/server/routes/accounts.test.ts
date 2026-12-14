import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { Store } from '../../shared/model.ts'
import { STUB_CLAUDE, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { installFixtureStore } from '../../tests/fixtures/stores.ts'
import { createApp } from '../app.ts'
import type { App } from '../app.ts'
import { start } from '../main.ts'

let root = ''
let claudeHome = ''
let dataDir = ''
let base = ''
let app: App | undefined
let close: () => Promise<unknown>

async function boot(env: Record<string, string> = {}, flags: { accountChecks?: boolean; beforeStart?: (dataDir: string) => void } = {}) {
  await app?.close()
  await close?.()
  root = tempFolder('cc-accounts-route-')
  dataDir = path.join(root, 'data')
  const sandbox = path.join(root, 'sandbox')
  mkdirSync(dataDir)
  mkdirSync(sandbox)
  claudeHome = tempFolder('cc-accounts-route-home-')
  installFixtureStore('accounts', dataDir, sandbox)
  flags.beforeStart?.(dataDir)
  const full = { ...process.env, CC_FAKE_SDK: '1', CC_CLAUDE_BIN: STUB_CLAUDE, CC_CLAUDE_HOME: claudeHome, CC_OPENER_LOG: path.join(root, 'opener.log'), ...env }
  const server = await start({ appRoot: root, dataDir, port: 0 }, (config) => (app = createApp({ ...config, accountChecks: flags.accountChecks, env: full })))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  close = () => new Promise((resolve) => server.close(resolve))
}
afterEach(async () => {
  await app?.close()
  await close?.()
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  rmSync(claudeHome, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

const post = async (url: string, body?: unknown, headers: Record<string, string> = { origin: base }) => {
  const res = await fetch(`${base}${url}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body ?? {}) })
  return { status: res.status, body: (await res.json().catch(() => undefined)) as Record<string, unknown> }
}
const accounts = async () => ((await (await fetch(`${base}/api/state`)).json()) as { store: Store }).store.settings.claudeAccounts ?? []

/** Reads the event stream until `until` is true of the text so far. */
async function events(until: (text: string) => boolean) {
  const res = await fetch(`${base}/api/events`)
  const reader = res.body!.getReader()
  let text = ''
  const timer = setTimeout(() => void reader.cancel(), 15_000)
  while (!until(text)) {
    const { value, done } = await reader.read()
    if (done) break
    text += new TextDecoder().decode(value)
  }
  clearTimeout(timer)
  void reader.cancel()
  return text
}

describe('account routes (T21.05)', () => {
  it('T21.05 sign-in answers the link, the event stream shows done, and the account is in the state (QA step 1)', async () => {
    await boot({ CC_STUB_LOGIN: 'ok' })
    const stream = events((text) => text.includes('"state":"done"'))
    await new Promise((resolve) => setTimeout(resolve, 200))
    const started = await post('/api/accounts/sign-in', { label: 'QA', mode: 'open' })
    expect(started).toMatchObject({ status: 200, body: { attemptId: expect.any(String), link: expect.stringContaining('https://claude.ai/oauth/authorize') } })
    expect(readFileSync(path.join(root, 'opener.log'), 'utf8')).toContain(started.body.link as string)
    const text = await stream
    expect(text).toContain('event: account.signIn')
    expect(text).toMatch(/"attemptId":"[^"]+","state":"waiting"/)
    expect(await accounts()).toEqual(expect.arrayContaining([expect.objectContaining({ label: 'QA', email: 'qa.person@example.test', signedIn: 'yes' })]))
  })

  it('T21.05 the same email as Work answers duplicate on the stream and adds nothing (QA step 2)', async () => {
    await boot({ CC_STUB_LOGIN: 'ok', CC_STUB_EMAIL: 'work.person@example.test' })
    const before = (await accounts()).length
    const stream = events((text) => text.includes('"state":"duplicate"'))
    await new Promise((resolve) => setTimeout(resolve, 200))
    await post('/api/accounts/sign-in', { label: 'QA', mode: 'copy' })
    expect(await stream).toContain('"label":"Work"')
    expect(await accounts()).toHaveLength(before)
  })

  it('T21.05 refuses a bad body, a second attempt and answers cancel and code for the right attempt only (QA steps 3 and 4)', async () => {
    await boot({ CC_STUB_LOGIN: 'hang' })
    expect(await post('/api/accounts/sign-in', { label: '', mode: 'copy' })).toMatchObject({ status: 400, body: { error: expect.any(String) } })
    expect(await post('/api/accounts/sign-in', { label: 'QA', mode: 'x' })).toMatchObject({ status: 400 })
    const first = await post('/api/accounts/sign-in', { label: 'QA', mode: 'copy' })
    expect(first.status).toBe(200)
    expect(await post('/api/accounts/sign-in', { label: 'Two', mode: 'copy' })).toMatchObject({ status: 409, body: { error: expect.stringContaining('already waiting') } })
    expect(await post(`/api/accounts/sign-in/${first.body.attemptId}/code`, { code: 'x' })).toMatchObject({ status: 409 })
    expect(await post('/api/accounts/sign-in/other/cancel')).toMatchObject({ status: 404 })
    expect(await post(`/api/accounts/sign-in/${first.body.attemptId}/cancel`)).toMatchObject({ status: 200 })
    expect(await post(`/api/accounts/sign-in/${first.body.attemptId}/cancel`)).toMatchObject({ status: 404 })
  })

  it('T21.05 a pasted code reaches the CLI through the code route', async () => {
    await boot({})
    const first = await post('/api/accounts/sign-in', { label: 'QA', mode: 'code' })
    const stream = events((text) => text.includes('"state":"done"'))
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(await post(`/api/accounts/sign-in/${first.body.attemptId}/code`, { code: '' })).toMatchObject({ status: 400 })
    expect(await post(`/api/accounts/sign-in/${first.body.attemptId}/code`, { code: 'abc' })).toMatchObject({ status: 200 })
    expect(await stream).toContain('"state":"done"')
  })

  it('T21.05 check says whether an account is signed in and writes it down; an unknown account is 404', async () => {
    await boot()
    const home = path.join(dataDir, 'claude-accounts', 'acc-work0001', 'home')
    mkdirSync(home, { recursive: true })
    writeFileSync(path.join(home, '.claude.json'), JSON.stringify({ oauthAccount: { emailAddress: 'work.person@example.test' } }))
    expect(await post('/api/accounts/acc-work0001/check')).toMatchObject({ status: 200, body: { signedIn: 'yes' } })
    rmSync(path.join(home, '.claude.json'))
    expect(await post('/api/accounts/acc-work0001/check')).toMatchObject({ status: 200, body: { signedIn: 'no' } })
    expect((await accounts()).find((a) => a.id === 'acc-work0001')).toMatchObject({ signedIn: 'no', checkedAt: expect.any(Number) })
    expect(await post('/api/accounts/acc-nothere1/check')).toMatchObject({ status: 404 })
    expect(await post('/api/accounts/system/check')).toMatchObject({ status: 404 })
  })

  it('T21.05 the helper checks every account when it starts, unless the fixture environment says off', async () => {
    const workHome = (dir: string) => path.join(dir, 'claude-accounts', 'acc-work0001', 'home')
    const beforeStart = (dir: string) => {
      mkdirSync(workHome(dir), { recursive: true })
      writeFileSync(path.join(workHome(dir), '.claude.json'), JSON.stringify({ oauthAccount: { emailAddress: 'work.person@example.test' } }))
    }
    await boot({ CC_ACCOUNT_CHECKS: '' }, { accountChecks: true, beforeStart })
    for (let i = 0; i < 100 && (await accounts()).some((a) => a.checkedAt === undefined); i++) await new Promise((resolve) => setTimeout(resolve, 50))
    expect((await accounts()).map((a) => [a.id, a.signedIn])).toEqual([['acc-work0001', 'yes'], ['acc-old00001', 'no']])

    await boot({ CC_ACCOUNT_CHECKS: 'off' }, { accountChecks: true, beforeStart })
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect((await accounts()).map((a) => a.checkedAt)).toEqual([undefined, undefined])
  })

  it('T21.05 every route is guarded: no Origin or a foreign one is refused (AC 10)', async () => {
    await boot()
    for (const url of ['/api/accounts/sign-in', '/api/accounts/sign-in/a1/code', '/api/accounts/sign-in/a1/cancel', '/api/accounts/acc-work0001/check']) {
      expect(await post(url, { label: 'QA', mode: 'copy' }, {}), url).toMatchObject({ status: 403 })
      expect(await post(url, { label: 'QA', mode: 'copy' }, { origin: 'http://evil.example' }), url).toMatchObject({ status: 403 })
    }
    expect(await accounts()).toHaveLength(2)
  })
})
