import { existsSync, mkdirSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Task } from '../../shared/model.ts'
import { STUB_CLAUDE, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { installFixtureStore } from '../../tests/fixtures/stores.ts'
import { createApp } from '../app.ts'
import { start } from '../main.ts'

let root = ''
let openerLog = ''
let base = ''
let close: () => Promise<unknown>
beforeAll(async () => {
  root = tempFolder('cc-claude-route-')
  const dataDir = path.join(root, 'data')
  mkdirSync(dataDir)
  installFixtureStore('default', dataDir, path.join(root, 'sandbox'))
  openerLog = path.join(root, 'opener.log')
  const env = { ...process.env, CC_CLAUDE_BIN: STUB_CLAUDE, CC_CLAUDE_HOME: tempFolder('cc-claude-route-home-'), CC_OPENER_LOG: openerLog }
  const server = await start({ appRoot: root, dataDir, port: 0 }, (config) => createApp({ ...config, env }))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  close = () => new Promise((resolve) => server.close(resolve))
})
afterAll(async () => {
  await close()
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

const post = (route: string, body: unknown, origin = base) => fetch(`${base}/api/claude/${route}`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) })
const taskOf = async (id: string) => ((await (await fetch(`${base}/api/state`)).json()) as { store: { tasks: Task[] } }).store.tasks.find((t) => t.id === id)!

describe('the Claude desktop hand-off is gone (T18.03)', () => {
  it('start and retry answer 404, whatever the mode, and nothing is opened or changed (negative)', async () => {
    expect((await post('start', { taskId: 't-login-copy', mode: 'desktop' })).status).toBe(404)
    expect((await post('retry', { taskId: 't-login-copy' })).status).toBe(404)
    expect((await taskOf('t-login-copy')).status).toBe('pending')
    expect((await taskOf('t-login-copy')).session).toBeUndefined()
    expect(existsSync(openerLog)).toBe(false)
  })

  it('a page from another origin is refused before any route (R-RUN-2)', async () => {
    expect((await post('stop', { taskId: 't-login-copy' }, 'http://evil.example')).status).toBe(403)
  })
})

describe('v1 background runs (T07.05, T18.01)', () => {
  it('AC 5: a background start is an app session now: mode background and the reply route are gone (negative)', async () => {
    expect((await post('start', { taskId: 't-long-title', mode: 'background', prompt: 'Look around' })).status).toBe(404)
    expect((await post('reply', { taskId: 't-needs-input', text: 'three times' })).status).toBe(404)
    expect((await taskOf('t-long-title')).session).toBeUndefined()
  })

  it('refuses a stop without a task, for an unknown task, for a task with no run, and from another origin (negative)', async () => {
    expect((await post('stop', {})).status).toBe(400)
    expect((await post('stop', { taskId: 't-nope' })).status).toBe(404)
    expect((await post('stop', { taskId: 't-needs-input' })).status).toBe(409)
    expect((await post('stop', { taskId: 't-login-copy' }, 'http://evil.example')).status).toBe(403)
  })

  it('AC 3: resume gives an ended v1 conversation its app session, and answers the same one again', async () => {
    const resumed = await post('resume', { taskId: 't-needs-input' })
    expect(resumed.status).toBe(200)
    expect(await resumed.json()).toEqual({ sessionId: 's-t-needs-input' })
    expect(await taskOf('t-needs-input')).toMatchObject({ status: 'waiting', session: { kind: 'app', appSessionId: 's-t-needs-input', cliSessionId: 'fx-needs-input', question: expect.stringContaining('retry') } })
    expect(await (await post('resume', { taskId: 't-needs-input' })).json()).toEqual({ sessionId: 's-t-needs-input' })
    const { store } = (await (await fetch(`${base}/api/state`)).json()) as { store: { sessions: { id: string; claudeSessionId: string }[] } }
    expect(store.sessions.filter((x) => x.id === 's-t-needs-input')).toEqual([expect.objectContaining({ claudeSessionId: 'fx-needs-input' })])
  })

  it('refuses a resume without a task, for an unknown task, for a task with no v1 conversation, and from another origin (negative)', async () => {
    expect((await post('resume', {})).status).toBe(400)
    expect((await post('resume', { taskId: 't-nope' })).status).toBe(404)
    expect((await post('resume', { taskId: 't-login-copy' })).status).toBe(409)
    expect((await post('resume', { taskId: 't-old-stopped' }, 'http://evil.example')).status).toBe(403)
    expect((await taskOf('t-old-stopped')).session).toMatchObject({ kind: 'background' })
  })
})
