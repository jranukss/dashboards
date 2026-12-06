import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Store as StoreData } from '../../shared/model.ts'
import { STUB_CLAUDE, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { installFixtureStore } from '../../tests/fixtures/stores.ts'
import { createApp } from '../app.ts'
import { start } from '../main.ts'

let root = ''
let home = ''
let openerLog = ''
let base = ''
let close: () => Promise<unknown>
beforeAll(async () => {
  root = tempFolder('cc-conversation-route-')
  const dataDir = path.join(root, 'data')
  mkdirSync(dataDir)
  installFixtureStore('default', dataDir, path.join(root, 'sandbox'))
  openerLog = path.join(root, 'opener.log')
  home = tempFolder('cc-conversation-route-home-')
  const env = { ...process.env, CC_CLAUDE_BIN: STUB_CLAUDE, CC_CLAUDE_HOME: home, CC_OPENER_LOG: openerLog }
  const server = await start({ appRoot: root, dataDir, port: 0 }, (config) => createApp({ ...config, env }))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  close = () => new Promise((resolve) => server.close(resolve))
})
afterAll(async () => {
  await close()
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

const adopt = (id: string, origin = base) => fetch(`${base}/api/conversations/${id}/session`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: '{}' })
const open = (id: string, body: unknown, origin = base) => fetch(`${base}/api/conversations/${id}/open`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) })
const logged = () => readFileSync(openerLog, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
const state = async () => ((await (await fetch(`${base}/api/state`)).json()) as { store: StoreData }).store

/** Claude's transcript of the fixture conversation `fx-chat` (t-steven), which the default store does not ship. */
function writeTranscript() {
  const dir = path.join(home, 'projects', 'conversations')
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, 'fx-chat.jsonl'), '{"type":"user","sessionId":"fx-chat","message":{"role":"user","content":"hello"}}\n')
}

describe('conversation routes', () => {
  it('T18.02 a saved conversation whose transcript is gone has no session; one with no conversation has none either', async () => {
    const gone = await adopt('t-steven')
    expect(gone.status).toBe(200)
    expect(await gone.json()).toEqual({ session: null, error: "Can't continue this conversation: its transcript is gone.", reason: 'transcript-gone' })
    expect((await adopt('t-kevin')).status).toBe(409)
    const opened = await open('t-steven', { as: 'terminal' })
    expect(opened.status).toBe(409)
    expect((await opened.json()).error).toMatch(/transcript is gone/)
    expect((await state()).sessions.some((s) => s.owner.kind === 'task')).toBe(false)
  })

  it('T18.02 refuses an unknown task and foreign origins', async () => {
    expect((await adopt('t-ghost')).status).toBe(404)
    expect((await adopt('t-steven', 'https://example.com')).status).toBe(403)
  })

  it('T18.02 the old send and read routes are gone', async () => {
    const send = await fetch(`${base}/api/conversations/t-kevin/send`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ text: 'hi' }) })
    expect(send.status).toBe(404)
    expect((await fetch(`${base}/api/conversations/t-steven`)).status).toBe(404)
  })

  it('T18.02 general chat becomes a read-only session with the same Claude id, once, and the task is untouched', async () => {
    writeTranscript()
    const before = (await state()).tasks.find((t) => t.id === 't-steven')!
    const made = await adopt('t-steven')
    expect(made.status).toBe(201)
    const { session } = await made.json()
    expect(session).toMatchObject({ owner: { kind: 'task', taskId: 't-steven' }, claudeSessionId: 'fx-chat', readOnly: true, view: 'chat', state: 'idle', title: before.title })
    expect(path.basename(session.cwd)).toBe('conversations')

    const again = await adopt('t-steven')
    expect(again.status).toBe(200)
    expect((await again.json()).session.id).toBe(session.id)
    const after = await state()
    expect(after.sessions.filter((s) => s.owner.kind === 'task' && s.owner.taskId === 't-steven')).toHaveLength(1)
    // Not linked from the task, so nothing the session does moves it (Q-022).
    const task = after.tasks.find((t) => t.id === 't-steven')!
    expect(task).toMatchObject({ status: before.status, chat: before.chat })
    expect(task.session).toBeUndefined()
  })

  it('T08.02 Continue in terminal runs claude --resume in the conversations folder; Open a copy opens the resume link', async () => {
    expect((await open('t-steven', { as: 'terminal' })).status).toBe(200)
    expect((await open('t-steven', { as: 'app' })).status).toBe(200)
    const [terminal, app] = logged()
    expect(terminal).toMatchObject({ target: 'terminal', argv: [process.execPath, STUB_CLAUDE, '--resume', 'fx-chat'] })
    expect(path.basename(terminal.folder)).toBe('conversations')
    expect(app).toMatchObject({ target: 'claude://resume?session=fx-chat' })
  })

  it('T08.02 opening refuses no conversation, an unknown task, bad input and foreign origins', async () => {
    expect((await open('t-onboarding', { as: 'terminal' })).status).toBe(409)
    expect((await open('t-ghost', { as: 'terminal' })).status).toBe(404)
    expect((await open('t-steven', { as: 'sh' })).status).toBe(400)
    expect((await open('t-steven', {})).status).toBe(400)
    expect((await open('t-steven', { as: 'terminal' }, 'https://example.com')).status).toBe(403)
    expect(logged()).toHaveLength(2)
  })
})
