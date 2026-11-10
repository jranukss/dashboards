import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { CalendarCache, Store } from '../../shared/model.ts'
import type { MachineReport } from '../../shared/machine.ts'
import { STUB_CLAUDE, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { installFixtureStore } from '../../tests/fixtures/stores.ts'
import { createApp } from '../app.ts'
import type { AppConfig } from '../app.ts'
import { start } from '../main.ts'

let root = ''
let base = ''
let calls = ''
let server: Server
let env: NodeJS.ProcessEnv

async function boot(options: Pick<AppConfig, 'calendar'> = {}) {
  root = tempFolder('cc-calendar-route-')
  const dataDir = path.join(root, 'data')
  mkdirSync(dataDir)
  installFixtureStore('empty', dataDir, path.join(root, 'sandbox'))
  calls = path.join(root, 'calls.jsonl')
  env = { ...process.env, CC_CLAUDE_BIN: STUB_CLAUDE, CC_CLAUDE_HOME: tempFolder('cc-calendar-route-home-'), CC_CLAUDE_ARGS_LOG: calls }
  delete env.CC_STUB_CALENDAR
  server = await start({ appRoot: root, dataDir, port: 0 }, (config) => createApp({ ...config, env }), options)
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}

afterEach(async () => {
  server.closeAllConnections()
  await new Promise((resolve) => server.close(resolve))
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

const refresh = (origin = base) => fetch(`${base}/api/calendar/refresh`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: '{}' })
const state = async () => ((await (await fetch(`${base}/api/state`)).json()) as { store: Store }).store
const machineRow = async () => ((await (await fetch(`${base}/api/machine`)).json()) as MachineReport).rows.find((r) => r.id === 'calendar')!
const callCount = () => {
  try {
    return readFileSync(calls, 'utf8').split('\n').filter(Boolean).length
  } catch {
    return 0
  }
}
async function until(done: () => boolean | Promise<boolean>) {
  for (let i = 0; i < 200 && !(await done()); i++) await new Promise((r) => setTimeout(r, 50))
  expect(await done()).toBe(true)
}

describe('POST /api/calendar/refresh', { timeout: 30_000 }, () => {
  beforeEach(() => boot())

  it('T09.04 two refreshes at once run one stub call, and the cache is in /api/state and the machine report', async () => {
    const [a, b] = await Promise.all([refresh(), refresh()])
    expect(a.status).toBe(200)
    const cache = (await a.json()) as CalendarCache
    expect(await b.json()).toEqual(cache)
    expect(callCount()).toBe(1)
    expect(cache).toMatchObject({ state: 'ok', events: [{ title: 'Team standup' }, { title: 'Design review' }, { title: 'Client call' }] })

    expect((await state()).calendar).toEqual(cache)
    expect(await machineRow()).toMatchObject({ state: 'found', reason: expect.stringMatching(/^Connected through your claude\.ai account · last updated \d\d:\d\d$/) })
  })

  it('T09.04 a failing call keeps the old cache, stale with the reason, and the row says so', async () => {
    await refresh()
    env.CC_STUB_CALENDAR = 'error'
    const cache = (await (await refresh()).json()) as CalendarCache
    expect(cache).toMatchObject({ state: 'stale', lastError: expect.stringMatching(/asked to fail/) })
    expect(cache.events).toHaveLength(3)
    expect(await machineRow()).toMatchObject({ state: 'cant-read', reason: expect.stringMatching(/^Couldn't refresh: .*asked to fail.* · last updated \d\d:\d\d$/) })
  })

  it('T09.04 a call with no calendar tool is made twice, then fails as "The calendar was not checked" and keeps the cache', async () => {
    await refresh()
    const before = callCount()
    env.CC_STUB_CALENDAR = 'notool'
    const cache = (await (await refresh()).json()) as CalendarCache
    expect(callCount() - before).toBe(2)
    expect(cache).toMatchObject({ state: 'stale', lastError: 'The calendar was not checked' })
    expect(cache.events).toHaveLength(3)
  })

  it('T09.04 the next refresh uses the model Settings names', async () => {
    const model = () => readFileSync(calls, 'utf8').split('\n').filter(Boolean).map((l) => (JSON.parse(l) as { args: string[] }).args).map((a) => a[a.indexOf('--model') + 1])
    await refresh()
    const current = (await state()).settings.assistantModel
    const next = current === 'haiku' ? 'sonnet' : 'haiku'
    const patched = await fetch(`${base}/api/commands`, {
      method: 'POST',
      headers: { origin: base, 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'settings.patch', payload: { set: { assistantModel: next } }, expect: { assistantModel: current } }),
    })
    expect(patched.status).toBe(200)
    await refresh()
    expect(model()).toEqual([current, next])
  })

  it('T09.04 a request from another origin is refused before any call (R-RUN-2)', async () => {
    expect((await refresh('http://evil.example')).status).toBe(403)
    expect(callCount()).toBe(0)
  })

  it('T09.04 a server that is not started with calendar never refreshes on its own when a tab connects (negative)', async () => {
    const controller = new AbortController()
    const events = await fetch(`${base}/api/events`, { signal: controller.signal })
    expect(events.status).toBe(200)
    await new Promise((r) => setTimeout(r, 500))
    controller.abort()
    expect(callCount()).toBe(0)
    expect((await state()).calendar).toBeUndefined()
  })
})

describe('a server started with calendar (T09.04)', { timeout: 30_000 }, () => {
  beforeEach(() => boot({ calendar: true }))

  it('T09.04 refreshes at once when a tab connects to an empty cache, and the cache is saved', async () => {
    expect(callCount()).toBe(0)
    const controller = new AbortController()
    await fetch(`${base}/api/events`, { signal: controller.signal })
    await until(async () => (await state()).calendar?.state === 'ok')
    controller.abort()
    expect(callCount()).toBe(1)
    expect((await state()).calendar!.events).toHaveLength(3)
  })
})
