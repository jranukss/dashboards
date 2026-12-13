import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { createServer } from 'vite'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { STUB_CLAUDE, tempFolder } from '../tests/fixtures/sandbox.ts'
import { installFixtureStore } from '../tests/fixtures/stores.ts'
import { freePort } from '../tests/port.ts'
import { rawRequest } from '../tests/request.ts'
import { processStartTime } from './host/processes.ts'
import { createApp } from './app.ts'
import type { AppConfig } from './app.ts'
import { start } from './main.ts'
import { commandCenterApi } from './vite-plugin.ts'

// The fake SDK, with the closes of the queries it made counted: a session's process ends by closing its query.
const closed = vi.hoisted(() => ({ queries: 0 }))
vi.mock('../tests/fixtures/fake-sdk.ts', async (original) => {
  const fake = await original<typeof import('../tests/fixtures/fake-sdk.ts')>()
  return {
    ...fake,
    fakeQuery: (params: Parameters<typeof fake.fakeQuery>[0]) => {
      const query = fake.fakeQuery(params)
      const close = query.close.bind(query)
      query.close = () => (closed.queries++, close())
      return query
    },
  }
})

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

  it('has no /api/data route: the browser cannot write the store (T04.01, BUG-007)', async () => {
    const dataDir = path.join(appRoot, 'custom-data')
    const server = await start({ appRoot, dataDir, port: 0 })
    try {
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
      expect((await fetch(`${base}/api/data`)).status).toBe(404)
      const put = await fetch(`${base}/api/data`, { method: 'PUT', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ data: { saved: true }, baseRev: '' }) })
      expect(put.status).toBe(404)
      expect(existsSync(path.join(dataDir, 'store.json'))).toBe(false)
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })

  it('GET /api/state returns the empty schema-6 store on first start (T02.02 AC 1)', async () => {
    const dataDir = path.join(appRoot, 'state-data')
    const server = await start({ appRoot, dataDir, port: 0 })
    try {
      const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/state`)
      expect(res.status).toBe(200)
      const { store, rev } = (await res.json()) as { store: Record<string, unknown>; rev: number }
      expect(store).toMatchObject({ schemaVersion: 6, projects: [], tasks: [], sessions: [], notebooks: [], deletedFolders: [], pendingDeletes: [] })
      expect(rev).toBe(0)
      expect(existsSync(path.join(dataDir, 'cc-store.json'))).toBe(true)
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })

  it('POST /api/commands creates a task, refuses a stale patch with 409 and needs the app Origin (T02.04)', async () => {
    const dataDir = path.join(appRoot, 'commands-data')
    const server = await start({ appRoot, dataDir, port: 0 })
    try {
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
      const post = (command: unknown, origin = base) =>
        fetch(`${base}/api/commands`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(command) })

      const created = await post({ type: 'task.create', payload: { title: 'QA one' } })
      expect(created.status).toBe(200)
      const [task] = ((await created.json()) as { changed: { id: string; status: string }[] }).changed
      expect(task).toMatchObject({ status: 'pending' })

      const stale = await post({ type: 'task.patch', payload: { id: task.id, set: { details: 'new' } }, expect: { details: 'wrong' } })
      expect(stale.status).toBe(409)
      expect(await stale.json()).toEqual({ current: [task] })

      expect((await post({ type: 'task.create', payload: { title: 'Evil' } }, 'https://example.com')).status).toBe(403)
      const { store } = (await (await fetch(`${base}/api/state`)).json()) as { store: { tasks: unknown[] } }
      expect(store.tasks).toEqual([task])
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })

  it('POST /api/commands checks the folder of project.create before running it (T02.05)', async () => {
    const dataDir = path.join(appRoot, 'project-data')
    const server = await start({ appRoot, dataDir, port: 0 })
    try {
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
      const post = (payload: unknown) =>
        fetch(`${base}/api/commands`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ type: 'project.create', payload }) })
      const error = async (payload: unknown) => {
        const res = await post(payload)
        expect(res.status).toBe(400)
        return ((await res.json()) as { error: string }).error
      }
      expect(await error({ folder: path.join(appRoot, 'missing') })).toMatch(/not on this machine/)
      expect(await error({ folder: appRoot })).toBe('Pick a project folder, not a temporary folder.')
      expect(await error({ folder: dataDir })).toBeTruthy()
      const { store } = (await (await fetch(`${base}/api/state`)).json()) as { store: { projects: unknown[] } }
      expect(store.projects).toEqual([])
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

describe('startup sweep of Assistant prompt files', () => {
  it('T10.07 startup sweeps prompt files now and again after 60 s', async () => {
    const dataDir = path.join(appRoot, 'sweep-data')
    const tmp = path.join(dataDir, 'tmp')
    mkdirSync(tmp, { recursive: true })
    const put = (name: string, ageMs: number) => {
      writeFileSync(path.join(tmp, name), 'Juan instructions')
      const when = new Date(Date.now() - ageMs)
      utimesSync(path.join(tmp, name), when, when)
    }
    put('prompt-a.txt', 5 * 60_000)
    put('prompt-fresh.txt', 2_000)
    put('notes.txt', 5 * 60_000)
    const realSetTimeout = globalThis.setTimeout
    const names = async (want: string[]) => {
      for (let i = 0; i < 200 && readdirSync(tmp).sort().join() !== want.join(); i++) await new Promise((r) => realSetTimeout(r, 25))
      expect(readdirSync(tmp).sort()).toEqual(want)
    }
    const home = path.join(appRoot, 'sweep-home')
    mkdirSync(home, { recursive: true })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    const app = createApp({ dataDir, port: () => 0, env: { ...process.env, CC_CLAUDE_HOME: home } })
    try {
      await names(['notes.txt', 'prompt-fresh.txt'])
      vi.advanceTimersByTime(60_000)
      await names(['notes.txt'])
    } finally {
      vi.useRealTimers()
      await app.close()
    }
  })
})

describe('hooks on start (T12.03)', () => {
  const settingsAfterStart = async (hooks: boolean) => {
    const dir = path.join(appRoot, `hooks-${hooks}`)
    const home = path.join(dir, 'claude')
    mkdirSync(home, { recursive: true })
    const dataDir = path.join(dir, 'data')
    const env = { ...process.env, CC_CLAUDE_HOME: home }
    const server = await start({ appRoot, dataDir, port: 0 }, (config) => createApp({ ...config, env }), hooks ? { hooks } : {})
    try {
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
      const file = path.join(home, 'settings.json')
      for (let i = 0; i < 100 && hooks && !existsSync(file); i++) await new Promise((r) => setTimeout(r, 50))
      const row = ((await (await fetch(`${base}/api/machine`)).json()) as { rows: { id: string; state: string }[] }).rows.find((r) => r.id === 'hooks')
      return { settings: existsSync(file) ? readFileSync(file, 'utf8') : undefined, config: existsSync(path.join(dataDir, 'hooks', 'config.json')), row, port: (server.address() as AddressInfo).port, dataDir }
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  }

  it('T12.03 a server started with hooks creates the settings file with ours and the real port', async () => {
    const got = await settingsAfterStart(true)
    expect(got.settings).toContain('--command-center-hook')
    expect(got.row?.state).toBe('found')
    expect(JSON.parse(readFileSync(path.join(got.dataDir, 'hooks', 'config.json'), 'utf8')).port).toBe(got.port)
  })

  it('T12.03 a server started without hooks never touches Claude settings (negative)', async () => {
    const got = await settingsAfterStart(false)
    expect(got.settings).toBeUndefined()
    expect(got.config).toBe(false)
    expect(got.row?.state).toBe('pending')
  })
})

describe('close (T15.07, CR15.06-01)', () => {
  it('T15.07 close ends the processes of the app sessions before it resolves, and their queued messages are paused, not delivered (AC 13)', async () => {
    const root = tempFolder('cc-app-close-')
    const dataDir = path.join(root, 'data')
    const claudeHome = tempFolder('cc-app-close-home-')
    mkdirSync(dataDir)
    installFixtureStore('default', dataDir, path.join(root, 'sandbox'))
    const env = { ...process.env, CC_FAKE_SDK: '1', CC_CLAUDE_BIN: STUB_CLAUDE, CC_CLAUDE_HOME: claudeHome }
    let app!: ReturnType<typeof createApp>
    const server = await start({ appRoot, dataDir, port: 0 }, (config) => (app = createApp({ ...config, env })))
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    const post = (url: string, body: unknown) => fetch(`${base}${url}`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify(body) })
    try {
      const created = await post('/api/sessions', { owner: { kind: 'task', taskId: 't-overdue' }, prompt: 'Start #scenario:slow' })
      expect(created.status).toBe(201)
      const { sessionId } = (await created.json()) as { sessionId: string }
      expect((await post(`/api/sessions/${sessionId}/send`, { text: 'queued behind it' })).status).toBe(200)
      const before = closed.queries

      await app.close()

      // Its query was closed, so its process is gone: nothing alive is recorded, and the session says it stopped.
      expect(closed.queries).toBe(before + 1)
      expect(await app.liveProcesses()).toBe(0)
      const saved = JSON.parse(readFileSync(path.join(dataDir, 'cc-store.json'), 'utf8')) as { sessions: { id: string; state: string; pid?: number }[] }
      expect(saved.sessions.find((s) => s.id === sessionId)).toMatchObject({ state: 'stopped' })
      expect(saved.sessions.find((s) => s.id === sessionId)).not.toHaveProperty('pid')
      // Only the first prompt reached Claude: the queued message waited (paused) instead of starting a turn.
      const transcripts = readdirSync(path.join(claudeHome, 'projects'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.jsonl'))
      const text = transcripts.map((f) => readFileSync(path.join(claudeHome, 'projects', f), 'utf8')).join('')
      expect(text).toContain('Start #scenario:slow')
      expect(text).not.toContain('queued behind it')
    } finally {
      await new Promise((resolve) => server.close(resolve))
      rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
      rmSync(claudeHome, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
    }
  })

  it('T20.03 stopSessions ends a working session process and records why, on the task too (AC 1)', async () => {
    const root = tempFolder('cc-app-stop-')
    const dataDir = path.join(root, 'data')
    const claudeHome = tempFolder('cc-app-stop-home-')
    mkdirSync(dataDir)
    installFixtureStore('default', dataDir, path.join(root, 'sandbox'))
    const env = { ...process.env, CC_FAKE_SDK: '1', CC_CLAUDE_BIN: STUB_CLAUDE, CC_CLAUDE_HOME: claudeHome }
    let app!: ReturnType<typeof createApp>
    const server = await start({ appRoot, dataDir, port: 0 }, (config) => (app = createApp({ ...config, env })))
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    const post = (url: string, body: unknown) => fetch(`${base}${url}`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify(body) })
    try {
      const created = await post('/api/sessions', { owner: { kind: 'task', taskId: 't-overdue' }, prompt: 'Start #scenario:slow' })
      const { sessionId } = (await created.json()) as { sessionId: string }
      const before = closed.queries

      // The slow session, and t-waiting: a v1 desktop conversation that loaded as a waiting app session (T18.03).
      expect(await app.stopSessions()).toBe(2)

      expect(closed.queries).toBe(before + 1)
      const saved = JSON.parse(readFileSync(path.join(dataDir, 'cc-store.json'), 'utf8')) as { sessions: { id: string; state: string }[]; tasks: { id: string; status: string; session?: { stopped?: { by: string } } }[] }
      expect(saved.sessions.find((s) => s.id === sessionId)).toMatchObject({ state: 'stopped', stopped: { by: 'helper-stop' } })
      expect(saved.tasks.find((t) => t.id === 't-overdue')).toMatchObject({ status: 'waiting', session: { stopped: { by: 'helper-stop' } } })
      // Nothing is working any more, so a second stop has nothing to record.
      expect(await app.stopSessions()).toBe(0)
    } finally {
      await app.close()
      await new Promise((resolve) => server.close(resolve))
      rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
      rmSync(claudeHome, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
    }
  })

  it('T15.07 close resolves at once when no session was ever started (negative)', async () => {
    const dataDir = path.join(appRoot, 'close-idle-data')
    const server = await start({ appRoot, dataDir, port: 0 })
    await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/health`)
    await new Promise((resolve) => server.close(resolve))
  })
})

describe('what the helper reports about itself (T20.02)', () => {
  const claudeSession = (id: string, over: Record<string, unknown>) => ({
    id,
    claudeSessionId: `claude-${id}`,
    owner: { kind: 'general' },
    cwd: appRoot,
    title: id,
    view: 'chat',
    permissionMode: 'default',
    state: 'idle',
    createdAt: 1,
    updatedAt: 1,
    rev: 1,
    ...over,
  })

  /** A data folder holding the empty store with these sessions in it. */
  function dataWith(name: string, sessions: unknown[]): string {
    const dataDir = path.join(appRoot, name)
    mkdirSync(dataDir, { recursive: true })
    installFixtureStore('empty', dataDir, path.join(appRoot, `${name}-sandbox`))
    const file = path.join(dataDir, 'cc-store.json')
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), sessions }))
    return dataDir
  }

  it('T20.02 liveProcesses leaves out a pid that now belongs to an unrelated program (AC 4a, negative)', async () => {
    const mine = (await processStartTime(process.pid))!
    const dataDir = dataWith('live-data', [
      claudeSession('ours', { state: 'working', pid: process.pid, pidStartedAt: mine }),
      claudeSession('reused', { state: 'working', pid: process.pid, pidStartedAt: mine - 3_600_000 }),
    ])
    let app!: ReturnType<typeof createApp>
    const server = await start({ appRoot, dataDir, port: 0 }, (config) => (app = createApp(config)))
    try {
      await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/state`)
      // Both records name a live pid; only the one with the right start time is a process Command Center started.
      expect(await app.liveProcesses()).toBe(1)
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })

  it('T20.02 onOpen runs on the open store before anything is served', async () => {
    const dataDir = dataWith('open-data', [claudeSession('a', { state: 'working' })])
    const server = await start({ appRoot, dataDir, port: 0 }, (config) =>
      createApp({
        ...config,
        onOpen: async (store) => {
          store.apply((draft) => void (draft.sessions[0].state = 'stopped'))
        },
      }),
    )
    try {
      const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/state`)
      const { store } = (await res.json()) as { store: { sessions: { state: string }[] } }
      expect(store.sessions[0].state).toBe('stopped')
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })

  it('T20.02 whenOpen resolves once onOpen is done, and also when the store cannot be opened', async () => {
    const order: string[] = []
    const dataDir = dataWith('when-open-data', [])
    const app = createApp({
      dataDir,
      port: () => 0,
      onOpen: async () => {
        await new Promise((resolve) => setTimeout(resolve, 50))
        order.push('onOpen done')
      },
    })
    await app.whenOpen
    order.push('whenOpen')
    expect(order).toEqual(['onOpen done', 'whenOpen'])
    await app.close()

    const broken = path.join(appRoot, 'when-open-broken')
    mkdirSync(broken, { recursive: true })
    writeFileSync(path.join(broken, 'cc-store.json'), '{ not json')
    const failing = createApp({ dataDir: broken, port: () => 0 })
    await expect(failing.whenOpen).resolves.toBeUndefined()
  })

  it('T20.02 GET /api/host reports the helper, with the sessions working or waiting but not the idle ones (AC 7)', async () => {
    const dataDir = dataWith('host-data', [claudeSession('w1', { state: 'working' }), claudeSession('w2', { state: 'waiting' }), claudeSession('i', { state: 'idle' }), claudeSession('s', { state: 'stopped' })])
    const server = await start({ appRoot, dataDir, port: 0 }, (config) => createApp({ ...config, helper: { version: '9.8.7', pid: 4242, startedAt: 1_700_000_000_000 } }))
    try {
      const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/host`)
      expect(res.status).toBe(200)
      expect(await res.json()).toEqual({
        version: '9.8.7',
        pid: 4242,
        startedAt: 1_700_000_000_000,
        logPath: path.join(dataDir, 'logs', 'host.log'),
        dataPath: dataDir,
        activeSessions: 2,
        waitingSessions: 1,
      })
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })

  it('T20.02 GET /api/host answers for the browser harness too, with this process', async () => {
    const dataDir = dataWith('host-default-data', [])
    const server = await start({ appRoot, dataDir, port: 0 })
    try {
      const body = (await (await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/host`)).json()) as Record<string, unknown>
      expect(body).toMatchObject({ pid: process.pid, activeSessions: 0, waitingSessions: 0, dataPath: dataDir })
      expect(typeof body.version).toBe('string')
      expect(typeof body.startedAt).toBe('number')
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })
})
