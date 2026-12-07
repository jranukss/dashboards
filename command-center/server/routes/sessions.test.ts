import { existsSync, mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatItem } from '../../shared/chat.ts'
import type { ClaudeSession, Store, Task } from '../../shared/model.ts'
import { STUB_CLAUDE, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { installFixtureStore } from '../../tests/fixtures/stores.ts'
import { createApp } from '../app.ts'
import type { App } from '../app.ts'
import { start } from '../main.ts'

let root = ''
let dataDir = ''
let sandbox = ''
let claudeHome = ''
let base = ''
let app: App | undefined
let close: () => Promise<unknown>
const streams: AbortController[] = []

beforeEach(async () => {
  root = tempFolder('cc-sessions-route-')
  dataDir = path.join(root, 'data')
  sandbox = path.join(root, 'sandbox')
  mkdirSync(dataDir)
  mkdirSync(sandbox)
  claudeHome = tempFolder('cc-sessions-route-home-')
  installFixtureStore('default', dataDir, sandbox)
  const env = { ...process.env, CC_FAKE_SDK: '1', CC_CLAUDE_BIN: STUB_CLAUDE, CC_CLAUDE_HOME: claudeHome }
  const server = await start({ appRoot: root, dataDir, port: 0 }, (config) => (app = createApp({ ...config, env })))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  close = () => new Promise((resolve) => server.close(resolve))
})
afterEach(async () => {
  streams.splice(0).forEach((c) => c.abort())
  // Ends the fake Claude processes of the test before its folders go.
  await app?.close()
  await close()
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  rmSync(claudeHome, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

async function call(method: string, url: string, body?: unknown, origin: string | null = base) {
  const res = await fetch(`${base}${url}`, {
    method,
    headers: { ...(origin === null ? {} : { origin }), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return { status: res.status, body: (await res.json().catch(() => undefined)) as Record<string, any> }
}
const post = (url: string, body?: unknown, origin?: string | null) => call('POST', url, body ?? {}, origin)

const state = async () => ((await call('GET', '/api/state')).body.store as Store)
const sessionOf = async (id: string) => (await state()).sessions.find((s: ClaudeSession) => s.id === id)!
const taskOf = async (id: string) => (await state()).tasks.find((t: Task) => t.id === id)!

interface ChatEvent {
  sessionId: string
  items?: ChatItem[]
  live?: { state: string }
  prompts?: { promptId: string; kind: string }[]
}

/** Listens to the event stream: every `chat` event so far, and the items of one session with the latest version of each id. */
async function watch() {
  const controller = new AbortController()
  streams.push(controller)
  const events: ChatEvent[] = []
  const res = await fetch(`${base}/api/events`, { signal: controller.signal })
  const reader = res.body!.getReader()
  const decoder = new TextDecoder()
  let text = ''
  void (async () => {
    for (;;) {
      const { value, done } = await reader.read().catch(() => ({ value: undefined, done: true }))
      if (done) return
      text += decoder.decode(value, { stream: true })
      for (let end = text.indexOf('\n\n'); end >= 0; end = text.indexOf('\n\n')) {
        const block = text.slice(0, end)
        text = text.slice(end + 2)
        if (/^event: chat$/m.test(block)) events.push(JSON.parse(/^data: (.*)$/m.exec(block)![1]!) as ChatEvent)
      }
    }
  })()
  return {
    events,
    /** Every item the session streamed, in order, as the stream sent them. */
    items: (sessionId: string) => events.filter((e) => e.sessionId === sessionId).flatMap((e) => e.items ?? []),
    /** What the page would show: a later item with an earlier one's id replaces it, a removed one drops it. */
    shown: (sessionId: string) => {
      const rows = new Map<string, ChatItem>()
      for (const item of events.filter((e) => e.sessionId === sessionId).flatMap((e) => e.items ?? [])) {
        if (item.kind === 'removed') rows.delete(item.id)
        else if (item.kind !== 'pauseLifted') rows.set(item.id, item)
      }
      return [...rows.values()]
    },
  }
}

const youTexts = (items: ChatItem[]) => items.flatMap((i) => (i.kind === 'you' ? [i.text] : []))

/** A session of t-overdue whose first turn runs until it is stopped. */
async function slowSession() {
  const created = await post('/api/sessions', { owner: { kind: 'task', taskId: 't-overdue' }, prompt: 'Start #scenario:slow' })
  expect(created.status, JSON.stringify(created.body)).toBe(201)
  const id = created.body.sessionId as string
  await vi.waitFor(async () => expect((await call('GET', `/api/sessions/${id}/live`)).body.live.state).toBe('working'))
  return id
}
const liveOf = async (id: string) => (await call('GET', `/api/sessions/${id}/live`)).body as { live: { state: string }; prompts: { promptId: string }[]; items: ChatItem[]; turn?: { startedAt: number; items: ChatItem[] } }
const pausedOf = async (id: string) => (await liveOf(id)).items.filter((i) => i.kind === 'you' && i.paused) as Extract<ChatItem, { kind: 'you' }>[]

/** Two (or `texts`) messages sent during a slow turn that was then stopped: they are Paused. */
async function pausedMessages(texts = ['second', 'third']) {
  const id = await slowSession()
  for (const text of texts) expect((await post(`/api/sessions/${id}/send`, { text })).status).toBe(200)
  expect((await post(`/api/sessions/${id}/interrupt`)).body).toMatchObject({ ok: true })
  await vi.waitFor(async () => expect(await pausedOf(id)).toHaveLength(texts.length))
  return id
}

describe('session routes', () => {
  it('T16.02 history says `gone` only when Claude has worked in the session and its transcript is not there (C-CHAT-18)', async () => {
    const worked = await call('GET', '/api/sessions/s-acme-1/history')
    expect(worked.body).toEqual({ items: [], endedTurns: 0, gone: true })
    const fresh = await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-playground' } })
    expect((await call('GET', `/api/sessions/${fresh.body.sessionId}/history`)).body).toEqual({ items: [], endedTurns: 0 })
  })

  it('T16.02 a session that is open in this run is never gone, even when its transcript file is not there (negative; CR16.02-04)', async () => {
    const id = await slowSession()
    const dir = path.join(claudeHome, 'projects')
    rmSync(dir, { recursive: true, force: true })
    const open = await call('GET', `/api/sessions/${id}/history`)
    expect(open.body).toEqual({ items: [], endedTurns: 0 })
    // The same record once the process is closed (and with activity recorded) is gone.
    expect((await post(`/api/sessions/${id}/interrupt`)).status).toBe(200)
    expect((await post(`/api/sessions/${id}/close`)).status).toBe(200)
    expect((await call('GET', `/api/sessions/${id}/history`)).body).toEqual({ items: [], endedTurns: 0, gone: true })
  })

  it('T16.02 GET /api/sessions/:id answers the stored record, and 404 for an unknown id (AC 8a)', async () => {
    const found = await call('GET', '/api/sessions/s-play-1')
    expect(found.status).toBe(200)
    expect(found.body.session).toMatchObject({ id: 's-play-1', owner: { kind: 'project', projectId: 'p-playground' }, permissionMode: expect.any(String) })
    expect(typeof found.body.session.title).toBe('string')
    expect(typeof found.body.session.cwd).toBe('string')
    const missing = await call('GET', '/api/sessions/nope')
    expect(missing.status).toBe(404)
    expect(missing.body.error).toMatch(/not here/)
    expect((await call('GET', '/api/sessions/s-play-1', undefined, 'http://evil.example')).status).toBe(403)
  })

  it('T15.07 create for a task, a project and nothing (AC 1, AC 2)', async () => {
    const chat = await watch()
    const task = await post('/api/sessions', { owner: { kind: 'task', taskId: 't-login-copy' }, prompt: 'Fix it #scenario:tools' })
    expect(task.status, JSON.stringify(task.body)).toBe(201)
    const id = task.body.sessionId as string
    const record = await sessionOf(id)
    expect(record).toMatchObject({ owner: { kind: 'task', taskId: 't-login-copy' }, title: 'Fix login copy', view: 'chat' })
    expect(record.cwd).toBe(realpathSync.native(path.join(sandbox, 'Fixture Playground Project')))
    expect((await taskOf('t-login-copy')).session).toMatchObject({ kind: 'app', appSessionId: id, prompt: 'Fix it #scenario:tools' })

    await vi.waitFor(() => expect(chat.items(id).map((i) => i.kind)).toContain('result'))
    const kinds = chat.shown(id).map((i) => i.kind)
    expect(kinds[0]).toBe('you')
    expect(kinds).toContain('claude')
    expect(kinds.at(-1)).toBe('result')
    expect(chat.shown(id).filter((i) => i.kind === 'activity').map((i) => 'text' in i && i.text)).toEqual(expect.arrayContaining([expect.stringMatching(/^Reading /), expect.stringMatching(/^Editing /)]))

    const project = await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-playground' }, title: 'Explore', permissionMode: 'plan', model: 'sonnet' })
    expect(project.status).toBe(201)
    expect(await sessionOf(project.body.sessionId)).toMatchObject({ owner: { kind: 'project', projectId: 'p-playground' }, title: 'Explore', permissionMode: 'plan', model: 'sonnet', cwd: realpathSync.native(path.join(sandbox, 'Fixture Playground Project')) })

    const general = await post('/api/sessions', { owner: { kind: 'general' }, prompt: 'Plan my week #scenario:reply' })
    expect(general.status).toBe(201)
    const made = await sessionOf(general.body.sessionId)
    expect(made).toMatchObject({ owner: { kind: 'general' }, readOnly: true })
    expect(made.cwd).toBe(realpathSync.native(path.join(dataDir, 'conversations')))
  })

  it('T18.02 a general task gets one read-only conversation session in the conversations folder, named for the task, that never moves it (AC 2, AC 7)', async () => {
    const before = await taskOf('t-kevin')
    const made = await post('/api/sessions', { owner: { kind: 'task', taskId: 't-kevin' }, prompt: `${before.title}

Details #scenario:tools` })
    expect(made.status).toBe(201)
    const session = await sessionOf(made.body.sessionId)
    expect(session).toMatchObject({ owner: { kind: 'task', taskId: 't-kevin' }, readOnly: true, title: before.title })
    expect(session.cwd).toBe(realpathSync.native(path.join(dataDir, 'conversations')))
    // Claude was started with the read-only tool list only (R-CL-41).
    await vi.waitFor(async () => expect((await call('GET', `/api/sessions/${session.id}/live`)).body.live.state).toBe('none'))
    const turn = (await call('GET', `/api/sessions/${session.id}/history`)).body.items as ChatItem[]
    expect(JSON.stringify(turn)).toContain('Read, Glob, Grep, WebSearch, WebFetch')
    expect(JSON.stringify(turn)).not.toContain('Editing')
    // The task is not linked to the session, so its status and session stay as they were (Q-022).
    const after = await taskOf('t-kevin')
    expect(after.status).toBe(before.status)
    expect(after.session).toBeUndefined()

    const second = await post('/api/sessions', { owner: { kind: 'task', taskId: 't-kevin' }, prompt: 'Again' })
    expect(second.status).toBe(409)
    expect((await state()).sessions.filter((s) => s.owner.kind === 'task' && s.owner.taskId === 't-kevin')).toHaveLength(1)
  })

  it('T18.07 concurrent first messages for a general task make one session (AC 1, BUG-119)', async () => {
    const seen = await watch()
    const answers = await Promise.all(Array.from({ length: 8 }, (_, i) => post('/api/sessions', { owner: { kind: 'task', taskId: 't-kevin' }, prompt: `First ${i}` })))
    const won = answers.filter((a) => a.status === 201)
    expect(won).toHaveLength(1)
    const winner = won[0]!.body.sessionId as string
    const lost = answers.filter((a) => a.status === 409)
    expect(lost).toHaveLength(7)
    for (const a of lost) expect(a.body).toEqual({ error: 'This task already has a Claude conversation.', sessionId: winner })
    expect((await state()).sessions.filter((s) => s.owner.kind === 'task' && s.owner.taskId === 't-kevin').map((s) => s.id)).toEqual([winner])
    // Only the winner's Claude process was started: no other session ever streamed a message.
    await vi.waitFor(() => expect(youTexts(seen.items(winner))).toHaveLength(1))
    expect(new Set(seen.events.map((e) => e.sessionId))).toEqual(new Set([winner]))
  })

  it('T18.07 a sequential second POST for a general task answers 409 with the conversation and creates nothing (AC 5)', async () => {
    const first = await post('/api/sessions', { owner: { kind: 'task', taskId: 't-kevin' }, prompt: 'First' })
    const before = (await state()).sessions
    const second = await post('/api/sessions', { owner: { kind: 'task', taskId: 't-kevin' }, prompt: 'Again' })
    expect(second).toMatchObject({ status: 409, body: { error: 'This task already has a Claude conversation.', sessionId: first.body.sessionId } })
    expect((await state()).sessions).toEqual(before)
  })

  it('T18.02 a project task with a conversation session cannot be started in Claude a second time, and one that moved keeps its conversation (AC 4, negative)', async () => {
    const made = await post('/api/sessions', { owner: { kind: 'task', taskId: 't-kevin' }, prompt: 'Any tips?' })
    expect(made.status).toBe(201)
    const moved = await post('/api/commands', { type: 'task.patch', payload: { id: 't-kevin', set: { projectId: 'p-playground' } }, expect: { projectId: null } })
    expect(moved.status).toBe(200)
    expect(await sessionOf(made.body.sessionId)).toMatchObject({ owner: { kind: 'task', taskId: 't-kevin' }, readOnly: true })
    expect((await post('/api/sessions', { owner: { kind: 'task', taskId: 't-kevin' }, prompt: 'Start' })).status).toBe(409)
    const sent = await post(`/api/sessions/${made.body.sessionId}/send`, { text: 'And the second ticket? #scenario:reply' })
    expect(sent.status).toBe(200)
  })

  it('T16.05 a project session or conversation is titled from the first line of its first message, unless a title is given (AC 1)', async () => {
    const long = 'Please read every file in the source folder and tell me which of them are unused'
    const project = await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-playground' }, prompt: ['', `  ${long}`, 'then stop'].join('\n') })
    expect(project.status).toBe(201)
    expect((await sessionOf(project.body.sessionId)).title).toBe('Please read every file in the source folder and tell me…')
    const general = await post('/api/sessions', { owner: { kind: 'general' }, prompt: 'Plan my week #scenario:reply' })
    expect((await sessionOf(general.body.sessionId)).title).toBe('Plan my week #scenario:reply')
    const named = await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-playground' }, title: 'Explore', prompt: 'Something else' })
    expect((await sessionOf(named.body.sessionId)).title).toBe('Explore')
    // Without a first message the placeholder stays (C-SES-7); a task session keeps the task's title.
    const empty = await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-playground' } })
    expect((await sessionOf(empty.body.sessionId)).title).toBe('New session')
  })

  it('T15.07 a create that cannot be made says why and makes nothing (AC 7, negative)', async () => {
    const before = (await state()).sessions.length
    const missing = await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-acme' }, prompt: 'Hi' })
    expect(missing.status).toBe(400)
    expect(missing.body.error).toContain("Acme Portal's folder isn't on this machine any more")
    expect((await state()).sessions).toHaveLength(before)

    for (const body of [{}, { owner: 'x' }, { owner: { kind: 'robot' } }, { owner: { kind: 'task' } }, { owner: { kind: 'general' }, prompt: 7 }, { owner: { kind: 'general' }, prompt: '  ' }, { owner: { kind: 'general' }, permissionMode: 'wild' }]) {
      expect((await post('/api/sessions', body)).status, JSON.stringify(body)).toBe(400)
    }
    expect((await post('/api/sessions', { owner: { kind: 'task', taskId: 'nope' } })).status).toBe(404)
    expect((await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-oldsite' } })).status).toBe(400)
    expect((await state()).sessions).toHaveLength(before)
  })

  it('T16.04 a task session takes a first prompt of title, blank line and a 20,000-character description; messages and project first messages stay at 20,000 (CR16.04-01)', async () => {
    const before = (await state()).sessions.length
    const long = 'x'.repeat(20_000)
    const task = (await state()).tasks.find((t) => t.id === 't-login-copy')!
    const prompt = `${task.title}

${long}`
    expect(prompt.length).toBeGreaterThan(20_000)
    const made = await post('/api/sessions', { owner: { kind: 'task', taskId: 't-login-copy' }, prompt })
    expect(made.status).toBe(201)
    // Over title + 2 + 20,000 is refused, and nothing is made (negative).
    const over = await post('/api/sessions', { owner: { kind: 'task', taskId: 't-onboarding' }, prompt: 'x'.repeat(200 + 2 + 20_001) })
    expect(over.status).toBe(400)
    expect((await state()).sessions).toHaveLength(before + 1)
    // A project's first message keeps 20,000.
    expect((await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-playground' }, prompt: 'x'.repeat(20_001) })).status).toBe(400)
    expect((await post(`/api/sessions/${made.body.sessionId}/send`, { text: 'x'.repeat(20_001) })).status).toBe(400)
  })

  it('T15.07 a task that already has a conversation is refused (negative)', async () => {
    expect((await post('/api/sessions', { owner: { kind: 'task', taskId: 't-login-copy' }, prompt: 'One #scenario:reply' })).status).toBe(201)
    const again = await post('/api/sessions', { owner: { kind: 'task', taskId: 't-login-copy' }, prompt: 'Two' })
    expect(again.status).toBe(409)
  })

  it('T15.07 answer a prompt: the turn continues and the prompt leaves /live (AC 3)', async () => {
    const chat = await watch()
    const created = await post('/api/sessions', { owner: { kind: 'task', taskId: 't-onboarding' }, prompt: 'Run the tests #scenario:permission' })
    const id = created.body.sessionId as string
    await vi.waitFor(async () => expect((await liveOf(id)).prompts).toHaveLength(1))
    const [prompt] = (await liveOf(id)).prompts
    expect((await liveOf(id)).live.state).toBe('waiting')
    await vi.waitFor(() => expect(chat.events.some((e) => e.sessionId === id && e.prompts?.length === 1)).toBe(true))

    expect((await post(`/api/sessions/${id}/prompts/nope`, { reply: { allow: 'once' } })).status).toBe(404)
    expect((await post(`/api/sessions/${id}/prompts/${prompt!.promptId}`, { reply: { nonsense: true } })).status).toBe(400)
    expect((await post(`/api/sessions/${id}/prompts/${prompt!.promptId}`, { reply: { allow: 'once' } })).status).toBe(200)
    await vi.waitFor(() => expect(chat.shown(id).at(-1)?.kind).toBe('result'))
    expect((await liveOf(id)).prompts).toEqual([])
    expect(chat.events.filter((e) => e.sessionId === id && e.prompts).at(-1)!.prompts).toEqual([])
    expect((await sessionOf(id)).state).toBe('idle')
  })

  it('T16.19 /live carries turn while a turn runs; none when idle (AC 3, AC 4)', async () => {
    const created = await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-playground' }, prompt: 'Before #scenario:reply' })
    const id = created.body.sessionId as string
    await vi.waitFor(async () => expect((await liveOf(id)).live.state).toBe('none'))
    expect(await liveOf(id)).not.toHaveProperty('turn')

    expect((await post(`/api/sessions/${id}/send`, { text: 'Run the tests #scenario:permission' })).status).toBe(200)
    await vi.waitFor(async () => expect((await liveOf(id)).prompts).toHaveLength(1))
    const now = await liveOf(id)
    expect(now.turn).toEqual({ startedAt: (now.live as unknown as { startedAt: number }).startedAt, items: expect.any(Array) })
    expect(now.turn!.items.map((i) => i.kind)).toEqual(['you', 'activity'])
    expect(youTexts(now.turn!.items)).toEqual(['Run the tests #scenario:permission'])

    const [prompt] = now.prompts
    await post(`/api/sessions/${id}/prompts/${prompt!.promptId}`, { reply: { allow: 'once' } })
    await vi.waitFor(async () => expect((await liveOf(id)).live.state).toBe('none'))
    expect(await liveOf(id)).not.toHaveProperty('turn')
  })

  it('T16.21 the latest history page carries endedTurns, read before the transcript; older pages do not (AC 3, AC 6)', async () => {
    const chat = await watch()
    const created = await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-playground' }, prompt: 'Quick #scenario:reply' })
    const id = created.body.sessionId as string
    await vi.waitFor(() => expect(chat.shown(id).at(-1)?.kind).toBe('result'))
    const mine = chat.shown(id).find((item) => item.kind === 'you')
    expect(mine).toHaveProperty('turn', expect.any(Number))
    const { turn } = mine as { turn: number }

    const latest = await call('GET', `/api/sessions/${id}/history`)
    expect(latest.body.endedTurns).toBe(turn)
    const older = await call('GET', `/api/sessions/${id}/history?before=1`)
    expect(older.body).not.toHaveProperty('endedTurns')

    // A turn that is running is not an ended one.
    expect((await post(`/api/sessions/${id}/send`, { text: 'Run the tests #scenario:permission' })).status).toBe(200)
    await vi.waitFor(async () => expect((await liveOf(id)).prompts).toHaveLength(1))
    expect((await call('GET', `/api/sessions/${id}/history`)).body.endedTurns).toBe(turn)
  })

  it('T15.07 patch the mode, the model and the title; refuse what is not valid (AC 4)', async () => {
    const created = await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-playground' }, prompt: 'Hi #scenario:reply' })
    const id = created.body.sessionId as string
    await vi.waitFor(async () => expect((await sessionOf(id)).state).toBe('idle'))

    const mode = await call('PATCH', `/api/sessions/${id}`, { permissionMode: 'plan' })
    expect(mode.status, JSON.stringify(mode.body)).toBe(200)
    expect(await sessionOf(id)).toMatchObject({ permissionMode: 'plan' })
    expect((await call('PATCH', `/api/sessions/${id}`, { model: 'opus', title: 'Renamed' })).status).toBe(200)
    expect(await sessionOf(id)).toMatchObject({ model: 'opus', title: 'Renamed', permissionMode: 'plan' })
    expect((await call('PATCH', `/api/sessions/${id}`, { model: null })).status).toBe(200)
    expect((await sessionOf(id)).model).toBeUndefined()

    for (const body of [{}, { permissionMode: 'wild' }, { title: '  ' }, { view: 'terminal' }, { model: 7 }]) {
      expect((await call('PATCH', `/api/sessions/${id}`, body)).status, JSON.stringify(body)).toBe(400)
    }
    expect((await call('PATCH', '/api/sessions/nope', { title: 'x' })).status).toBe(404)
    expect(await sessionOf(id)).toMatchObject({ permissionMode: 'plan', title: 'Renamed' })
  })

  it('T16.06 a model the CLI rejects is rolled back, 422 with the CLI reason; the models route lists the open session models (AC 7)', async () => {
    const created = await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-playground' } })
    const id = created.body.sessionId as string
    // Closed: nothing to list (the page falls back to its aliases) and any name is saved for the next open (AC 2).
    expect(await call('GET', `/api/sessions/${id}/models`)).toMatchObject({ status: 200, body: { models: [] } })
    expect((await call('PATCH', `/api/sessions/${id}`, { model: 'opus' })).status).toBe(200)

    await post(`/api/sessions/${id}/send`, { text: 'Hi #scenario:reply' })
    await vi.waitFor(async () => expect((await sessionOf(id)).state).toBe('idle'))
    const listed = (await call('GET', `/api/sessions/${id}/models`)).body.models as { value: string; label: string; desc: string }[]
    expect(listed.map((m) => m.value)).toEqual(expect.arrayContaining(['opus', 'sonnet', 'haiku']))
    expect(listed.every((m) => m.label && typeof m.desc === 'string')).toBe(true)

    const refused = await call('PATCH', `/api/sessions/${id}`, { model: 'bad-model' })
    expect(refused.status).toBe(422)
    expect(refused.body).toMatchObject({ error: "Claude didn't take that change.", reason: expect.stringContaining('bad-model') })
    expect(await sessionOf(id)).toMatchObject({ model: 'opus' })
    expect((await call('GET', '/api/sessions/nope/models')).status).toBe(404)
  })

  it('T15.07 history pages from the end: the last 50, then the 50 before, with a cursor (AC 5)', async () => {
    const claudeSessionId = (await sessionOf('s-play-1')).claudeSessionId
    const dir = path.join(claudeHome, 'projects', 'history')
    mkdirSync(dir, { recursive: true })
    const lines = Array.from({ length: 120 }, (_, i) =>
      JSON.stringify(i % 2 === 0 ? { type: 'user', timestamp: new Date(1_700_000_000_000 + i * 1000).toISOString(), message: { role: 'user', content: `question ${i}` } } : { type: 'assistant', timestamp: new Date(1_700_000_000_000 + i * 1000).toISOString(), message: { role: 'assistant', content: [{ type: 'text', text: `answer ${i}` }] } }),
    )
    writeFileSync(path.join(dir, `${claudeSessionId}.jsonl`), lines.join('\n') + '\n')

    const last = await call('GET', '/api/sessions/s-play-1/history')
    expect(last.status).toBe(200)
    expect(last.body.items).toHaveLength(50)
    expect(last.body.items[0]).toMatchObject({ kind: 'you', text: 'question 70' })
    expect(last.body.items[49]).toMatchObject({ kind: 'claude', text: 'answer 119' })
    expect(last.body.earlier).toBe(70)
    const middle = await call('GET', `/api/sessions/s-play-1/history?before=${last.body.earlier}`)
    expect(middle.body.items).toHaveLength(50)
    expect(middle.body.items[49]).toMatchObject({ text: 'answer 69' })
    expect(middle.body.earlier).toBe(20)
    const first = await call('GET', `/api/sessions/s-play-1/history?before=${middle.body.earlier}`)
    expect(first.body.items).toHaveLength(20)
    expect(first.body.items[0]).toMatchObject({ kind: 'you', text: 'question 0' })
    expect(first.body).not.toHaveProperty('earlier')
    expect(new Set([...last.body.items, ...middle.body.items, ...first.body.items].map((i: ChatItem) => i.id)).size).toBe(120)
  })

  it('T20.11 the latest history page drops a trailing interrupt when the record has stopped; keeps it without stopped; older pages untouched (AC 1, AC 3, AC 5)', async () => {
    const id = (await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-playground' }, prompt: 'Go #scenario:slow' })).body.sessionId as string
    await vi.waitFor(async () => expect((await liveOf(id)).live.state).toBe('working'))
    // The fake Claude's own transcript of the turn goes: this one stands for the conversation.
    rmSync(path.join(claudeHome, 'projects'), { recursive: true, force: true })
    const dir = path.join(claudeHome, 'projects', 'stopped')
    mkdirSync(dir, { recursive: true })
    const at = (i: number) => new Date(1_700_000_000_000 + i * 1000).toISOString()
    const you = (i: number, text: string) => JSON.stringify({ type: 'user', timestamp: at(i), message: { role: 'user', content: text } })
    const marker = '[Request interrupted by user]'
    const lines = [you(0, 'first'), you(1, marker), ...Array.from({ length: 50 }, (_, i) => you(2 + i, `later ${i}`)), you(52, 'Go'), you(53, marker)]
    writeFileSync(path.join(dir, `${(await sessionOf(id)).claudeSessionId}.jsonl`), lines.join('\n') + '\n')
    const latest = async () => (await call('GET', `/api/sessions/${id}/history`)).body

    // Stopped by Juan: the record has no reason, so the marker is "Stopped by you".
    expect((await latest()).items.at(-1)).toMatchObject({ kind: 'result', interrupted: true })

    const project = (await state()).projects.find((p) => p.id === 'p-playground')!
    expect((await post('/api/commands', { type: 'project.archive', payload: { id: 'p-playground' }, expect: { rev: project.rev } })).status).toBe(200)
    expect((await sessionOf(id)).stopped).toMatchObject({ by: 'archive' })
    const page = await latest()
    expect(page.items.at(-1)).toMatchObject({ kind: 'you', text: 'Go' })
    expect(page.items.some((i: ChatItem) => i.kind === 'result')).toBe(false)

    const older = (await call('GET', `/api/sessions/${id}/history?before=${page.earlier}`)).body
    expect(older.items.some((i: ChatItem) => i.kind === 'result' && i.interrupted)).toBe(true)
  })

  it('T15.07 history of a session with no transcript is empty; a bad cursor or an unknown session is refused (negative)', async () => {
    expect((await call('GET', '/api/sessions/s-general-1/history')).body).toEqual({ items: [], endedTurns: 0, gone: true })
    expect((await call('GET', '/api/sessions/s-play-1/history?before=abc')).status).toBe(400)
    expect((await call('GET', '/api/sessions/nope/history')).status).toBe(404)
    expect((await call('GET', '/api/sessions/nope/live')).status).toBe(404)
  })

  it('T15.07 guard: a request from another origin, or a change with no Origin, is refused (AC 6, AC 10)', async () => {
    const before = (await state()).sessions.length
    for (const origin of ['http://evil.example', null]) {
      expect((await post('/api/sessions', { owner: { kind: 'general' }, prompt: 'x' }, origin)).status).toBe(403)
      expect((await post('/api/sessions/s-play-1/send', { text: 'x' }, origin)).status).toBe(403)
      expect((await post('/api/sessions/s-play-1/interrupt', {}, origin)).status).toBe(403)
      expect((await post('/api/sessions/s-play-1/close', {}, origin)).status).toBe(403)
      expect((await post('/api/sessions/s-play-1/resume', {}, origin)).status).toBe(403)
      expect((await post('/api/sessions/s-play-1/messages/x/send', {}, origin)).status).toBe(403)
      expect((await call('PATCH', '/api/sessions/s-play-1', { title: 'x' }, origin)).status).toBe(403)
      expect((await call('PATCH', '/api/sessions/s-play-1/messages/x', { text: 'x' }, origin)).status).toBe(403)
      expect((await call('DELETE', '/api/sessions/s-play-1/messages/x', undefined, origin)).status).toBe(403)
      expect((await call('DELETE', '/api/sessions/s-play-1/paused', undefined, origin)).status).toBe(403)
      expect((await post('/api/sessions/s-play-1/messages/x/hold', {}, origin)).status).toBe(403)
      expect((await call('DELETE', '/api/sessions/s-play-1/messages/x/hold', undefined, origin)).status).toBe(403)
    }
    expect((await call('GET', '/api/sessions/s-play-1/live', undefined, 'http://evil.example')).status).toBe(403)
    expect((await state()).sessions).toHaveLength(before)
  })

  it('T17.04 POST /view refuses a bad body, an unknown session and another origin; an archived project answers 409', async () => {
    const id = (await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-playground' } })).body.sessionId as string
    for (const body of [{}, { to: 'elsewhere' }, { to: 'chat', force: 'yes' }]) expect((await post(`/api/sessions/${id}/view`, body)).status).toBe(400)
    expect((await post('/api/sessions/nope/view', { to: 'terminal' })).status).toBe(404)
    for (const origin of ['http://evil.example', null]) expect((await post(`/api/sessions/${id}/view`, { to: 'terminal' }, origin)).status).toBe(403)
    expect((await sessionOf(id)).view).toBe('chat')

    const rev = (await state()).projects.find((p) => p.id === 'p-playground')!.rev
    expect((await post('/api/commands', { type: 'project.archive', payload: { id: 'p-playground' }, expect: { rev } })).status).toBe(200)
    expect(await post(`/api/sessions/${id}/view`, { to: 'terminal' })).toMatchObject({ status: 409, body: { error: expect.stringContaining('archived') } })
  })

  it('T17.04 a working session asks first; Stop and switch pauses the queue and keeps the conversation, and back in the chat it is still paused (AC 3, AC 14)', async () => {
    const id = await slowSession()
    expect((await post(`/api/sessions/${id}/send`, { text: 'queued one' })).status).toBe(200)
    await vi.waitFor(async () => expect((await liveOf(id)).items).toHaveLength(1))
    const claudeId = (await sessionOf(id)).claudeSessionId

    expect(await post(`/api/sessions/${id}/view`, { to: 'terminal' })).toMatchObject({ status: 200, body: { needsConfirm: true, reason: 'working', queued: 1 } })
    expect((await sessionOf(id)).view).toBe('chat')
    expect((await liveOf(id)).live.state).toBe('working')

    const switched = await post(`/api/sessions/${id}/view`, { to: 'terminal', force: true })
    expect(switched, JSON.stringify(switched.body)).toMatchObject({ status: 200, body: { view: 'terminal', session: { id, view: 'terminal', claudeSessionId: claudeId } } })
    expect((await taskOf('t-overdue')).session).not.toHaveProperty('stopped')
    expect(await pausedOf(id)).toHaveLength(1)

    const back = await post(`/api/sessions/${id}/view`, { to: 'chat' })
    expect(back, JSON.stringify(back.body)).toMatchObject({ status: 200, body: { view: 'chat' } })
    expect((await sessionOf(id)).claudeSessionId).toBe(claudeId)
    expect((await pausedOf(id)).map((i) => i.text)).toEqual(['queued one'])
    expect((await liveOf(id)).live.state).toBe('none')
  })

  it('T17.07 history applies switch marks on every page, before withoutAppStop (AC 1, AC 2, AC 9)', async () => {
    const created = await post('/api/sessions', { owner: { kind: 'task', taskId: 't-overdue' }, prompt: 'Go #scenario:permission' })
    const id = created.body.sessionId as string
    await vi.waitFor(async () => expect((await liveOf(id)).prompts).toHaveLength(1))
    expect((await post(`/api/sessions/${id}/view`, { to: 'terminal', force: true })).status).toBe(200)
    const [mark] = (await sessionOf(id)).switches!
    expect(mark!.cancelled).toEqual([expect.objectContaining({ promptKind: 'permission', line: 'Run `npm test`?' })])
    const asked = mark!.cancelled![0]!.at

    // The fake Claude's own transcript goes: 60 lines, the request between lines 20 and 21, Claude's marker just after the switch, and Juan's own Stop at the very end.
    rmSync(path.join(claudeHome, 'projects'), { recursive: true, force: true })
    const dir = path.join(claudeHome, 'projects', 'marks')
    mkdirSync(dir, { recursive: true })
    const line = (at: number, text: string) => JSON.stringify({ type: 'user', timestamp: new Date(at).toISOString(), message: { role: 'user', content: text } })
    const marker = '[Request interrupted by user]'
    const lines = Array.from({ length: 60 }, (_, i) => line(asked - 21_000 + i * 1000, `line ${i}`))
    lines.splice(30, 0, line(mark!.until + 500, marker))
    lines.push(line(mark!.until + 60_000, marker))
    writeFileSync(path.join(dir, `${(await sessionOf(id)).claudeSessionId}.jsonl`), lines.join(String.fromCharCode(10)) + String.fromCharCode(10))

    const latest = (await call('GET', `/api/sessions/${id}/history`)).body
    const older = (await call('GET', `/api/sessions/${id}/history?before=${latest.earlier}`)).body
    const all = [...older.items, ...latest.items] as ChatItem[]
    // The receipt shows once, with the view Juan switched to, and Claude's marker inside the switch is gone; Juan's own, a minute later, stays.
    expect(all.filter((i) => i.kind === 'cancelled')).toEqual([expect.objectContaining({ id: `sw:${mark!.at}:0`, reason: 'switch', switchedTo: 'terminal', line: 'Run `npm test`?' })])
    expect(all.filter((i) => i.kind === 'result')).toHaveLength(1)
    expect(all.at(-1)).toMatchObject({ kind: 'result', interrupted: true })
  })

  it('T15.07 send, interrupt and close answer for a session that is here and refuse one that is not (negative)', async () => {
    const id = (await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-playground' } })).body.sessionId as string
    expect((await post(`/api/sessions/${id}/send`, { text: '  ' })).status).toBe(400)
    expect((await post(`/api/sessions/${id}/send`, {})).status).toBe(400)
    expect((await post('/api/sessions/nope/send', { text: 'hi' })).status).toBe(404)
    expect((await post('/api/sessions/nope/interrupt')).status).toBe(404)
    expect((await post('/api/sessions/nope/close')).status).toBe(404)
    expect((await post(`/api/sessions/${id}/interrupt`)).body).toEqual({ ok: true, interrupted: false })
    expect((await post(`/api/sessions/${id}/send`, { text: 'Hello #scenario:reply' })).status).toBe(200)
    await vi.waitFor(async () => expect((await sessionOf(id)).state).toBe('idle'))
    expect((await post(`/api/sessions/${id}/close`)).status).toBe(200)
    expect((await sessionOf(id)).state).toBe('stopped')
  })

  it('T15.07 message routes map to the manager and its refusals (AC 9, AC 10)', async () => {
    const id = await pausedMessages(['second #scenario:slow', 'third'])
    const [first, second] = await pausedOf(id)
    expect([first!.text, second!.text]).toEqual(['second #scenario:slow', 'third'])
    expect((await liveOf(id)).items.map((i) => i.id)).toEqual([first!.id, second!.id])

    const edited = await call('PATCH', `/api/sessions/${id}/messages/${second!.id}`, { text: 'new' })
    expect(edited.status, JSON.stringify(edited.body)).toBe(200)
    expect((await pausedOf(id)).map((i) => i.text)).toEqual(['second #scenario:slow', 'new'])

    // Sending the first lifts the pause: it is delivered and the other queues behind it.
    expect((await post(`/api/sessions/${id}/messages/${first!.id}/send`)).status).toBe(200)
    expect((await liveOf(id)).items.map((i) => i.kind === 'you' && [i.text, i.queued])).toEqual([['new', true]])

    // The first one was delivered and its turn runs: it cannot be removed, edited or sent again.
    const gone = await call('DELETE', `/api/sessions/${id}/messages/${first!.id}`)
    expect(gone).toMatchObject({ status: 409, body: { error: 'That message was already sent or removed.' } })
    expect((await call('PATCH', `/api/sessions/${id}/messages/${first!.id}`, { text: 'late' })).status).toBe(409)
    expect((await post(`/api/sessions/${id}/messages/${first!.id}/send`)).status).toBe(409)
    expect((await post(`/api/sessions/${id}/resume`)).body).toEqual({ ok: true })
    expect((await call('DELETE', `/api/sessions/nope/messages/${first!.id}`)).status).toBe(404)
    expect((await call('PATCH', `/api/sessions/${id}/messages/x`, {})).status).toBe(400)
  })

  it('T15.07 remove a paused message and resume the rest (AC 9)', async () => {
    const chat = await watch()
    const id = await pausedMessages()
    const [first, second] = await pausedOf(id)
    expect((await call('DELETE', `/api/sessions/${id}/messages/${first!.id}`)).status).toBe(200)
    await vi.waitFor(() => expect(chat.items(id).some((i) => i.kind === 'removed' && i.id === first!.id)).toBe(true))
    expect((await pausedOf(id)).map((i) => i.id)).toEqual([second!.id])
    expect((await post(`/api/sessions/${id}/resume`)).status).toBe(200)
    await vi.waitFor(async () => expect((await liveOf(id)).items).toEqual([]))
    await vi.waitFor(async () => expect((await sessionOf(id)).state).toBe('idle'))
    expect(youTexts(chat.shown(id)).filter((t) => t === 'third')).toHaveLength(1)
    expect(youTexts(chat.shown(id))).not.toContain('second')
  })

  it('T15.07 the message routes of an archived project answer 409 (AC 10, negative)', async () => {
    const id = await pausedMessages()
    const [first] = await pausedOf(id)
    const rev = (await state()).projects.find((p) => p.id === 'p-playground')!.rev
    const archived = await post('/api/commands', { type: 'project.archive', payload: { id: 'p-playground' }, expect: { rev } })
    expect(archived.status, JSON.stringify(archived.body)).toBe(200)
    const answers = [
      await post(`/api/sessions/${id}/messages/${first!.id}/send`),
      await call('PATCH', `/api/sessions/${id}/messages/${first!.id}`, { text: 'x' }),
      await call('DELETE', `/api/sessions/${id}/messages/${first!.id}`),
      await post(`/api/sessions/${id}/resume`),
      await call('DELETE', `/api/sessions/${id}/paused`),
    ]
    for (const answer of answers) expect(answer, JSON.stringify(answer)).toMatchObject({ status: 409, body: { error: expect.stringContaining('archived') } })
    expect(await pausedOf(id)).toHaveLength(2)
  })

  it('T15.11 hold routes map to the manager; archived 409; guard 403 (AC 7)', async () => {
    const id = await slowSession()
    expect((await post(`/api/sessions/${id}/send`, { text: 'queued one' })).status).toBe(200)
    await vi.waitFor(async () => expect((await liveOf(id)).items).toHaveLength(1))
    const [queued] = (await liveOf(id)).items as Extract<ChatItem, { kind: 'you' }>[]
    const hold = `/api/sessions/${id}/messages/${queued!.id}/hold`

    const held = await post(hold)
    expect(held.status, JSON.stringify(held.body)).toBe(200)
    expect(held.body).toEqual({ ok: true, until: expect.any(Number) })
    expect((await call('DELETE', hold)).body).toEqual({ ok: true })
    expect((await post(`/api/sessions/${id}/messages/nope/hold`)).body).toEqual({ error: 'That message was already sent or removed.' })
    expect((await post('/api/sessions/nope/messages/x/hold')).status).toBe(404)
    expect((await post(hold, {}, 'http://evil.example')).status).toBe(403)
    expect((await call('DELETE', hold, undefined, null)).status).toBe(403)

    const rev = (await state()).projects.find((p) => p.id === 'p-playground')!.rev
    await post(`/api/sessions/${id}/interrupt`)
    await vi.waitFor(async () => expect(await pausedOf(id)).toHaveLength(1))
    const [paused] = await pausedOf(id)
    expect((await post('/api/commands', { type: 'project.archive', payload: { id: 'p-playground' }, expect: { rev } })).status).toBe(200)
    for (const answer of [await post(`/api/sessions/${id}/messages/${paused!.id}/hold`), await call('DELETE', `/api/sessions/${id}/messages/${paused!.id}/hold`)]) {
      expect(answer, JSON.stringify(answer)).toMatchObject({ status: 409, body: { error: expect.stringContaining('archived') } })
    }
  })

  it('T15.11 a hold on a message Claude already took answers taken', async () => {
    const id = await pausedMessages(['second'])
    const [paused] = await pausedOf(id)
    expect((await post(`/api/sessions/${id}/messages/${paused!.id}/send`)).status).toBe(200)
    expect(await post(`/api/sessions/${id}/messages/${paused!.id}/hold`)).toMatchObject({ status: 409, body: { code: 'taken', error: 'Claude already has this message.' } })
  })

  it('T15.07 remove all paused removes once and streams the removals; a send from the box lifts the pause (AC 11)', async () => {
    const chat = await watch()
    const id = await pausedMessages(['one', 'two', 'three'])
    const ids = (await pausedOf(id)).map((i) => i.id)
    const removed = await call('DELETE', `/api/sessions/${id}/paused`)
    expect(removed).toMatchObject({ status: 200, body: { ok: true, removed: 3 } })
    await vi.waitFor(() => expect(chat.items(id).filter((i) => i.kind === 'removed').map((i) => i.id)).toEqual(ids))
    expect(await pausedOf(id)).toEqual([])
    expect((await call('DELETE', `/api/sessions/${id}/paused`)).body).toEqual({ ok: true, removed: 0 })
    expect((await call('DELETE', '/api/sessions/nope/paused')).status).toBe(404)

    // Two paused again; a message from the box starts Juan's turn and the two queue behind it.
    await post(`/api/sessions/${id}/send`, { text: 'again one #scenario:slow' })
    for (const text of ['again two', 'again three']) await post(`/api/sessions/${id}/send`, { text })
    expect((await post(`/api/sessions/${id}/interrupt`)).body.interrupted).toBe(true)
    await vi.waitFor(async () => expect(await pausedOf(id)).toHaveLength(2))
    const [two, three] = await pausedOf(id)
    expect((await post(`/api/sessions/${id}/send`, { text: 'correction #scenario:slow' })).status).toBe(200)
    await vi.waitFor(() => expect(chat.items(id).some((i) => i.kind === 'pauseLifted')).toBe(true))
    expect(chat.items(id).find((i) => i.kind === 'pauseLifted')).toMatchObject({ by: 'message', count: 2 })
    expect(chat.shown(id).filter((i) => i.kind === 'you' && [two!.id, three!.id].includes(i.id))).toEqual([expect.objectContaining({ id: two!.id, queued: true }), expect.objectContaining({ id: three!.id, queued: true })])
    expect((await liveOf(id)).items.map((i) => [i.id, i.kind === 'you' && i.queued])).toEqual([[two!.id, true], [three!.id, true]])
  })

  it('T15.07 edit a queued message while a turn runs; a blank text is refused (AC 12)', async () => {
    const chat = await watch()
    const id = await slowSession()
    expect((await post(`/api/sessions/${id}/send`, { text: 'queued one' })).status).toBe(200)
    await vi.waitFor(async () => expect((await liveOf(id)).items).toHaveLength(1))
    const [queued] = (await liveOf(id)).items as Extract<ChatItem, { kind: 'you' }>[]
    expect(queued).toMatchObject({ text: 'queued one', queued: true })

    expect((await call('PATCH', `/api/sessions/${id}/messages/${queued!.id}`, { text: '  ' })).body).toMatchObject({ error: 'Write a message first.' })
    expect((await call('PATCH', `/api/sessions/${id}/messages/${queued!.id}`, { text: '  ' })).status).toBe(400)
    expect((await call('PATCH', `/api/sessions/${id}/messages/${queued!.id}`, { text: 'new' })).status).toBe(200)
    await vi.waitFor(() => expect(chat.shown(id).find((i) => i.id === queued!.id)).toMatchObject({ text: 'new', queued: true }))
    expect((await liveOf(id)).items).toEqual([expect.objectContaining({ text: 'new', queued: true })])
  })

  it('T15.07 /live lists a paused message once after the process closed (CR15.10-04)', async () => {
    const id = await pausedMessages()
    const before = await pausedOf(id)
    expect((await post(`/api/sessions/${id}/close`)).status).toBe(200)
    const after = (await liveOf(id)).items
    expect(after.map((i) => i.id)).toEqual(before.map((i) => i.id))
    expect((await liveOf(id)).live).toEqual({ state: 'none' })
  })

  it('T16.13 rename: the title the field started from guards it (409 when it changed meanwhile); a task session renames the task (AC 1, AC 2, AC 3)', async () => {
    const id = (await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-playground' }, prompt: 'Hi #scenario:reply' })).body.sessionId as string
    await vi.waitFor(async () => expect((await sessionOf(id)).state).toBe('idle'))
    const first = (await sessionOf(id)).title
    expect((await call('PATCH', `/api/sessions/${id}`, { title: 'Explore auth', expectTitle: first })).status).toBe(200)
    expect((await sessionOf(id)).title).toBe('Explore auth')
    // Another window renamed it first: the typed title is not saved, and the answer says so.
    const stale = await call('PATCH', `/api/sessions/${id}`, { title: 'Mine', expectTitle: first })
    expect(stale.status).toBe(409)
    expect((await sessionOf(id)).title).toBe('Explore auth')
    // A state change meanwhile is not a conflict: only the title is compared (negative).
    expect((await call('PATCH', `/api/sessions/${id}`, { title: 'Explore auth 2', expectTitle: 'Explore auth' })).status).toBe(200)
    expect((await call('PATCH', `/api/sessions/${id}`, { permissionMode: 'plan', expectTitle: 'x' })).status).toBe(400)
    expect((await call('PATCH', `/api/sessions/${id}`, { title: 'y', expectTitle: 7 })).status).toBe(400)

    const created = await post('/api/sessions', { owner: { kind: 'task', taskId: 't-onboarding' }, prompt: 'Hi #scenario:reply' })
    const taskSession = created.body.sessionId as string
    const before = await taskOf('t-onboarding')
    expect((await call('PATCH', `/api/sessions/${taskSession}`, { title: 'Onboarding, renamed', expectTitle: before.title })).status).toBe(200)
    expect(await sessionOf(taskSession)).toMatchObject({ title: 'Onboarding, renamed' })
    expect(await taskOf('t-onboarding')).toMatchObject({ title: 'Onboarding, renamed', rev: before.rev + 1 })
  })

  it('T16.13 delete stops a live session, then soft-deletes it; restore brings it back stopped; the transcript stays (AC 4, AC 5, AC 7)', async () => {
    const created = await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-playground' }, prompt: 'Start #scenario:slow' })
    const id = created.body.sessionId as string
    await vi.waitFor(async () => expect((await liveOf(id)).live.state).toBe('working'))
    const { claudeSessionId } = await sessionOf(id)
    const dir = path.join(claudeHome, 'projects', 'p-t1613')
    mkdirSync(dir, { recursive: true })
    const transcript = path.join(dir, `${claudeSessionId}.jsonl`)
    writeFileSync(transcript, '{"type":"user"}\n')

    const deleted = await call('DELETE', `/api/sessions/${id}`)
    expect(deleted.status, JSON.stringify(deleted.body)).toBe(200)
    expect(deleted.body.pendingDeleteId).toEqual(expect.any(String))
    expect((await state()).sessions.some((s) => s.id === id)).toBe(false)
    expect((await state()).pendingDeletes).toEqual([expect.objectContaining({ kind: 'session', recordId: id, sessions: [expect.objectContaining({ state: 'stopped', stopped: expect.objectContaining({ by: 'delete' }) })] })])
    expect((await call('GET', `/api/sessions/${id}`)).status).toBe(404)
    expect(existsSync(transcript)).toBe(true)

    const restored = await post(`/api/sessions/${id}/restore`)
    expect(restored.status, JSON.stringify(restored.body)).toBe(200)
    expect(await sessionOf(id)).toMatchObject({ state: 'stopped', stopped: { by: 'delete' }, title: expect.any(String) })
    expect((await state()).pendingDeletes).toEqual([])
    expect(existsSync(transcript)).toBe(true)
    // The conversation goes on at the next message (AC 5).
    expect((await post(`/api/sessions/${id}/send`, { text: 'go on #scenario:reply' })).status).toBe(200)
    await vi.waitFor(async () => expect((await sessionOf(id)).state).toBe('idle'))
  })

  it('T16.13 delete answers for the records it cannot take: a task session, an unknown id, a restore that is final, a foreign origin (negative)', async () => {
    const created = await post('/api/sessions', { owner: { kind: 'task', taskId: 't-onboarding' }, prompt: 'Hi #scenario:reply' })
    const taskSession = created.body.sessionId as string
    const refused = await call('DELETE', `/api/sessions/${taskSession}`)
    expect(refused.status).toBe(400)
    expect(refused.body.error).toMatch(/Delete the task/)
    expect((await sessionOf(taskSession)).id).toBe(taskSession)
    expect((await call('DELETE', '/api/sessions/nope')).status).toBe(404)
    expect((await post('/api/sessions/nope/restore')).status).toBe(409)
    expect((await call('DELETE', '/api/sessions/s-play-1', undefined, 'http://evil.example')).status).toBe(403)
    expect((await post('/api/sessions/s-play-1/restore', {}, null)).status).toBe(403)
    expect((await sessionOf('s-play-1')).id).toBe('s-play-1')

    const gone = await call('DELETE', '/api/sessions/s-play-1')
    expect(gone.status).toBe(200)
    // The Undo window is over: the delete is final and a restore says so.
    expect((await post('/api/commands', { type: 'pendingDelete.finalize', payload: { id: gone.body.pendingDeleteId } })).status).toBe(200)
    expect((await post('/api/sessions/s-play-1/restore')).status).toBe(409)
    expect((await state()).sessions.some((s) => s.id === 's-play-1')).toBe(false)
  })

  it('T15.13 BUG-093 every route of an archived project session answers 409 C-SES-11; the record does not change (AC 1-3)', async () => {
    const id = (await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-dashboards' }, prompt: 'Go slowly #scenario:slow' })).body.sessionId as string
    await vi.waitFor(async () => expect((await liveOf(id)).live.state).toBe('working'))
    const project = (await state()).projects.find((p) => p.id === 'p-dashboards')!
    expect((await post('/api/commands', { type: 'project.archive', payload: { id: 'p-dashboards' }, expect: { rev: project.rev } })).status).toBe(200)
    const before = await sessionOf(id)
    const historyBefore = (await call('GET', `/api/sessions/${id}/history`)).body
    const refused = { status: 409, body: { error: 'This project is archived. Unarchive it to continue.' } }

    expect(await post(`/api/sessions/${id}/send`, { text: 'y' })).toMatchObject(refused)
    expect(await post(`/api/sessions/${id}/interrupt`)).toMatchObject(refused)
    expect(await call('PATCH', `/api/sessions/${id}`, { permissionMode: 'plan' })).toMatchObject(refused)
    expect(await call('PATCH', `/api/sessions/${id}`, { model: 'opus' })).toMatchObject(refused)
    expect(await call('PATCH', `/api/sessions/${id}`, { title: 'x', expectTitle: before.title })).toMatchObject(refused)
    expect(await post(`/api/sessions/${id}/prompts/p1`, { reply: { allow: 'once' } })).toMatchObject(refused)
    expect(await sessionOf(id)).toEqual(before)
    expect(youTexts((await liveOf(id)).items)).toEqual([])
    expect((await call('GET', `/api/sessions/${id}/history`)).body).toEqual(historyBefore)

    // The closed process does not come back for a send (AC 2).
    expect((await post(`/api/sessions/${id}/close`)).status).toBe(200)
    expect(await post(`/api/sessions/${id}/send`, { text: 'z' })).toMatchObject(refused)
    expect((await liveOf(id)).live.state).toBe('none')

    // Unarchived, the same send goes through (AC 5).
    const archived = (await state()).projects.find((p) => p.id === 'p-dashboards')!
    expect((await post('/api/commands', { type: 'project.unarchive', payload: { id: 'p-dashboards' }, expect: { rev: archived.rev } })).status).toBe(200)
    expect(await post(`/api/sessions/${id}/send`, { text: 'ok #scenario:reply' })).toMatchObject({ status: 200 })
  })

  it("T15.13 BUG-093 a new session or first prompt in an archived project or task is refused; no session is left and the task has none (CR15.13-01)", async () => {
    const archive = async (projectId: string) => {
      const project = (await state()).projects.find((p) => p.id === projectId)!
      expect((await post('/api/commands', { type: 'project.archive', payload: { id: projectId }, expect: { rev: project.rev } })).status).toBe(200)
    }
    await archive('p-dashboards')
    await archive('p-playground')
    const before = (await state()).sessions.map((s) => s.id)
    const task = await taskOf('t-onboarding')
    expect(task).not.toHaveProperty('session')

    // Both owners are refused before the manager is reached: `createSession` for a project (400), `startable` for a task (409); no record is made.
    const project = await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-dashboards' }, prompt: 'Hello' })
    expect(project).toMatchObject({ status: 400, body: { error: 'Dashboards is archived. Unarchive it to start a session.' } })
    expect((await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-dashboards' } })).status).toBe(400)
    const owned = await post('/api/sessions', { owner: { kind: 'task', taskId: 't-onboarding' }, prompt: 'Hello' })
    expect(owned.status).toBe(409)
    expect(owned.body.error).toMatch(/archived/)

    expect((await state()).sessions.map((s) => s.id)).toEqual(before)
    expect(await taskOf('t-onboarding')).toEqual(task)
  })

  it('T15.13 BUG-093 a session of an active project and a general conversation are not refused (AC 6, negative)', async () => {
    const created = await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-playground' }, prompt: 'Hi #scenario:reply' })
    const id = created.body.sessionId as string
    await vi.waitFor(async () => expect((await sessionOf(id)).state).toBe('idle'))
    expect((await post(`/api/sessions/${id}/send`, { text: 'more #scenario:reply' })).status).toBe(200)
    expect((await call('PATCH', `/api/sessions/${id}`, { permissionMode: 'plan' })).status).toBe(200)
    expect((await post(`/api/sessions/${id}/interrupt`)).status).toBe(200)
    const general = await post('/api/sessions', { owner: { kind: 'general' }, prompt: 'Hello #scenario:reply' })
    expect(general.status).toBe(201)
    expect((await post(`/api/sessions/${general.body.sessionId}/send`, { text: 'again #scenario:reply' })).status).toBe(200)
  })

  it('T16.13 BUG-113 delete refuses a session of an archived project and stops nothing (negative)', async () => {
    const id = (await post('/api/sessions', { owner: { kind: 'project', projectId: 'p-dashboards' }, prompt: 'Go slowly #scenario:slow' })).body.sessionId as string
    await vi.waitFor(async () => expect((await liveOf(id)).live.state).toBe('working'))
    const project = (await state()).projects.find((p) => p.id === 'p-dashboards')!
    expect((await post('/api/commands', { type: 'project.archive', payload: { id: 'p-dashboards' }, expect: { rev: project.rev } })).status).toBe(200)
    const refused = await call('DELETE', `/api/sessions/${id}`)
    expect(refused.status).toBe(409)
    expect(refused.body.error).toMatch(/archived/)
  })
})
