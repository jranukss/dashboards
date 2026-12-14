import { readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import path from 'node:path'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { rawRequest } from '../../../tests/request.ts'
import { removeSandbox, tempFolder } from '../../../tests/fixtures/sandbox.ts'
import { claudeSession, project, task } from '../../../tests/store-builders.ts'
import { createRouter } from '../../http/router.ts'
import { fileBackend } from '../../store/backend.ts'
import { openStore } from '../../store/store.ts'
import type { Store } from '../../store/store.ts'
import type { Follower } from '../follower.ts'
import { hookRoute, hookToken, MAX_HOOK_BODY_BYTES } from './endpoint.ts'
import { createHookFeed } from './events.ts'
import type { HookFeed, HookPayload } from './events.ts'
import { configFile, writeSupport } from './install.ts'

const root = tempFolder('cc-hook-endpoint-')
afterAll(() => removeSandbox(root))

const fixture = readFileSync(path.join(import.meta.dirname, '../../../tests/fixtures/hooks/stop-with-text.json'), 'utf8')
const TOKEN = 'a'.repeat(64)
const SYSTEM_HOME = path.join(root, 'homes', 'system')
const WORK_HOME = path.join(root, 'homes', 'work')
const homeOf = (accountId: string) => (accountId === 'system' ? SYSTEM_HOME : WORK_HOME)
const transcriptIn = (home: string) => path.join(home, 'projects', 'C--p', 'cli-work.jsonl')
const HEADERS = { 'content-type': 'application/json', 'x-cc-hook-token': TOKEN }

interface Rig {
  port: number
  store: Store
  feed: HookFeed
  logs: string[]
  /** How many times a hook event nudged the follower. */
  nudged: number
  heard: HookPayload[]
  clock: { now: number }
  post(body: string, headers?: Record<string, string>): Promise<{ status: number; body: string }>
  close(): Promise<void>
}

let rig: Rig
let count = 0

async function startRig(): Promise<Rig> {
  const store = await openStore(fileBackend(path.join(root, `data-${count++}`), { log: () => undefined }))
  store.apply((d) => {
    d.projects.push(project('p'))
    d.tasks.push(task({ id: 'a', projectId: 'p', status: 'progress', session: { kind: 'background', folder: 'C:\\fixtures\\playground', prompt: 'p', startedAt: 1, cliSessionId: 'cli-a' } }))
    d.sessions.push(claudeSession({ id: 'app-work', claudeSessionId: 'cli-work', accountId: 'acc-work0001' }), claudeSession({ id: 'app-system', claudeSessionId: 'cli-system', accountId: 'system' }))
    d.meta.hooks = { state: 'installed', at: 1000 }
  })
  const feed = createHookFeed(0)
  const logs: string[] = []
  let nudged = 0
  const heard: HookPayload[] = []
  const clock = { now: 50_000 }
  const follower = { nudge: async () => void nudged++ } as unknown as Follower
  const handler = createRouter([hookRoute({ feed, token: () => TOKEN, store: Promise.resolve(store), follower: Promise.resolve(follower), onEvent: async (payload) => void heard.push(payload), homeOf, log: (m) => logs.push(m), now: () => clock.now })], { port: () => port })
  const server: Server = createServer((req, res) => void handler(req, res))
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = (server.address() as { port: number }).port
  return {
    port,
    store,
    feed,
    logs,
    get nudged() {
      return nudged
    },
    heard,
    clock,
    post: (body, headers = HEADERS) => rawRequest(port, { method: 'POST', path: '/api/hooks', headers, body }),
    async close() {
      server.closeAllConnections()
      await new Promise((resolve) => server.close(resolve))
      await store.close()
    },
  }
}

beforeEach(async () => {
  rig = await startRig()
})
afterEach(async () => {
  await rig.close()
})

describe('POST /api/hooks', () => {
  it('T12.04 refuses a request without the token, or with a wrong one, with 403 (AC 2, negative)', async () => {
    expect((await rig.post('{}', { 'content-type': 'application/json' })).status).toBe(403)
    expect((await rig.post(fixture, { 'content-type': 'application/json', 'x-cc-hook-token': 'b'.repeat(64) })).status).toBe(403)
    // A web page's request carries an Origin that is not ours.
    expect((await rig.post(fixture, { ...HEADERS, origin: 'http://evil.example' })).status).toBe(403)
    expect(rig.feed.recent()).toEqual([])
    expect(rig.nudged).toBe(0)
  })

  it('T12.04 answers 204 to the whole payload with its extra keys, and keeps the event (AC 6)', async () => {
    expect((await rig.post(fixture)).status).toBe(204)
    expect(rig.feed.recent()).toEqual([{ event: 'Stop', session: 'b1eff7d7', at: 50_000 }])
    await vi.waitFor(() => expect(rig.nudged).toBe(1))
  })

  it('T17.03 hands every event, with the tool and the app session the script picked, to the terminal status', async () => {
    const body = JSON.stringify({ hook_event_name: 'Notification', session_id: 's-1', notification_type: 'permission_prompt', tool: 'Bash', cc_app_session: 'app-1', message: 'ignored', prompt: 'ignored' })
    expect((await rig.post(body)).status).toBe(204)
    await vi.waitFor(() => expect(rig.heard).toEqual([{ event: 'Notification', sessionId: 's-1', notificationType: 'permission_prompt', tool: 'Bash', appSession: 'app-1' }]))
  })

  it('T12.04 answers 400 when hook_event_name or session_id is missing or not text', async () => {
    const original = JSON.parse(fixture) as Record<string, unknown>
    const without = (key: string) => JSON.stringify({ ...original, [key]: undefined })
    expect((await rig.post(without('session_id'))).status).toBe(400)
    expect((await rig.post(without('hook_event_name'))).status).toBe(400)
    expect((await rig.post(JSON.stringify({ ...original, session_id: 7 }))).status).toBe(400)
    expect((await rig.post('[]')).status).toBe(400)
    expect((await rig.post('{}')).status).toBe(400)
    expect(rig.feed.recent()).toEqual([])
    expect(rig.nudged).toBe(0)
  })

  it('T12.04 accepts optional fields of the wrong type without a 400', async () => {
    const body = JSON.stringify({ hook_event_name: 'Notification', session_id: 's-1', cwd: 3, transcript_path: null, notification_type: ['x'], source: {} })
    expect((await rig.post(body)).status).toBe(204)
    expect(rig.feed.latest('s-1')).toEqual({ event: 'Notification', at: 50_000 })
  })

  it('T12.04 an event for a session with no task answers 204 and changes no task (AC 8, negative)', async () => {
    const before = structuredClone(rig.store.get().tasks)
    const body = JSON.stringify({ hook_event_name: 'UserPromptSubmit', session_id: 'terminal-session', cwd: 'C:\\somewhere\\else' })
    expect((await rig.post(body)).status).toBe(204)
    expect(rig.store.get().tasks).toEqual(before)
    await vi.waitFor(() => expect(rig.nudged).toBe(1))
  })

  it('T12.04 logs and stored events hold no payload text, only the event name and 8 characters of the session id (AC 10, negative)', async () => {
    await rig.post(fixture)
    await rig.post(JSON.stringify({ ...JSON.parse(fixture), hook_event_name: 'Notification', notification_type: 'idle_prompt' }))
    expect(rig.logs).toEqual(['Stop b1eff7d7', 'Notification b1eff7d7'])
    const everything = JSON.stringify([rig.logs, rig.feed.recent(), rig.store.get().meta])
    expect(everything).not.toMatch(/FAKE-|confidential|onboarding/)
    expect(JSON.stringify([rig.logs, rig.feed.recent()])).not.toContain('440b-4e81')
  })

  it('T12.04 refuses a direct post over 64 KB with 413, and takes one just under it', async () => {
    const pad = (n: number) => JSON.stringify({ hook_event_name: 'Stop', session_id: 's-big', prompt: 'x'.repeat(n) })
    const over = pad(MAX_HOOK_BODY_BYTES)
    expect(Buffer.byteLength(over)).toBeGreaterThan(MAX_HOOK_BODY_BYTES)
    const refused = await rig.post(over)
    expect(refused.status).toBe(413)
    expect(refused.body).toContain('64 KB')
    expect((await rig.post(pad(MAX_HOOK_BODY_BYTES - 200))).status).toBe(204)
  })

  it('T12.04 records lastEventAt on the installed record, at most once a second', async () => {
    await rig.post(fixture)
    await vi.waitFor(() => expect(rig.store.get().meta.hooks?.lastEventAt).toBe(50_000))
    rig.clock.now = 50_400
    await rig.post(fixture)
    rig.clock.now = 51_200
    await rig.post(fixture)
    await vi.waitFor(() => expect(rig.store.get().meta.hooks?.lastEventAt).toBe(51_200))
    expect(rig.store.get().meta.hooks).toMatchObject({ state: 'installed', at: 1000 })
  })

  it('T12.04 writes no hooks record when none is installed', async () => {
    rig.store.apply((d) => void delete d.meta.hooks)
    expect((await rig.post(fixture)).status).toBe(204)
    expect(rig.store.get().meta.hooks).toBeUndefined()
    rig.store.apply((d) => void (d.meta.hooks = { state: 'removed', at: 5 }))
    await rig.post(fixture)
    expect(rig.store.get().meta.hooks).toEqual({ state: 'removed', at: 5 })
  })
})

describe('POST /api/hooks across account homes (T21.04)', () => {
  const event = (over: Record<string, unknown>) => JSON.stringify({ hook_event_name: 'Stop', session_id: 'cli-work', ...over })
  const mismatches = () => rig.logs.filter((line) => line.startsWith('account-mismatch'))

  it('AC 3: an event whose transcript is under another home keeps the record and logs one account-mismatch line, once per session', async () => {
    const before = structuredClone(rig.store.get().sessions)
    for (let n = 0; n < 3; n++) expect((await rig.post(event({ cc_app_session: 'app-work', transcript_path: transcriptIn(SYSTEM_HOME) }))).status).toBe(204)
    await vi.waitFor(() => expect(mismatches()).toEqual([`account-mismatch session app-work expected ${WORK_HOME} saw ${SYSTEM_HOME}`]))
    expect(rig.store.get().sessions).toEqual(before)
    await vi.waitFor(() => expect(rig.heard).toHaveLength(3))
    expect(rig.heard.every((p) => p.appSession === 'app-work' && p.sessionId === 'cli-work')).toBe(true)
  })

  it('AC 2: finds the record by CC_APP_SESSION, and by Claude session_id, and logs nothing when the home is the one the record names', async () => {
    await rig.post(event({ cc_app_session: 'app-work', transcript_path: transcriptIn(WORK_HOME) }))
    await rig.post(event({ transcript_path: transcriptIn(WORK_HOME) }))
    await rig.post(event({ session_id: 'cli-system', transcript_path: path.join(SYSTEM_HOME, 'projects', 'C--p', 'cli-system.jsonl') }))
    await vi.waitFor(() => expect(rig.heard).toHaveLength(3))
    expect(mismatches()).toEqual([])
  })

  it('AC 3: the record is found by CC_APP_SESSION when the Claude session id is new, and by the id when no app session is named', async () => {
    await rig.post(event({ session_id: 'cli-after-clear', cc_app_session: 'app-work', transcript_path: transcriptIn(SYSTEM_HOME) }))
    await rig.post(event({ session_id: 'cli-system', transcript_path: transcriptIn(WORK_HOME) }))
    await vi.waitFor(() => expect(mismatches()).toHaveLength(2))
  })

  it('AC 7: an unknown session_id with no CC_APP_SESSION changes nothing and logs no mismatch, whatever home its transcript is in', async () => {
    const before = structuredClone(rig.store.get())
    for (const home of [SYSTEM_HOME, WORK_HOME]) expect((await rig.post(event({ session_id: 'unknown-session', transcript_path: transcriptIn(home) }))).status).toBe(204)
    await vi.waitFor(() => expect(rig.heard).toHaveLength(2))
    expect(mismatches()).toEqual([])
    expect(rig.store.get().sessions).toEqual(before.sessions)
    expect(rig.store.get().tasks).toEqual(before.tasks)
  })

  it('AC 8: an event without the token is refused for an account session too, and logs nothing (negative)', async () => {
    const body = event({ cc_app_session: 'app-work', transcript_path: transcriptIn(SYSTEM_HOME) })
    expect((await rig.post(body, { 'content-type': 'application/json' })).status).toBe(403)
    expect((await rig.post(body, { ...HEADERS, 'x-cc-hook-token': 'b'.repeat(64) })).status).toBe(403)
    expect(rig.logs).toEqual([])
    expect(rig.heard).toEqual([])
  })

  it('a transcript path that is not under a projects folder says nothing about a home', async () => {
    await rig.post(event({ cc_app_session: 'app-work', transcript_path: path.join(root, 'elsewhere', 'cli-work.jsonl') }))
    await vi.waitFor(() => expect(rig.heard).toHaveLength(1))
    expect(mismatches()).toEqual([])
  })
})

describe('hookToken', () => {
  it('T12.04 reads the secret from config.json on every call, and is undefined once the file is gone', async () => {
    const dataDir = path.join(root, 'token')
    expect(hookToken(dataDir)).toBeUndefined()
    await writeSupport(dataDir, 5280)
    const token = hookToken(dataDir)
    expect(token).toMatch(/^[0-9a-f]{64}$/)
    rmSync(configFile(dataDir))
    expect(hookToken(dataDir)).toBeUndefined()
  })
})
