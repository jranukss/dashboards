import { mkdirSync, readFileSync, rmSync } from 'node:fs'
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
const logged = () => readFileSync(openerLog, 'utf8').split('\n').filter(Boolean).map((l) => (JSON.parse(l) as { target: string }).target)
const taskOf = async (id: string) => ((await (await fetch(`${base}/api/state`)).json()) as { store: { tasks: Task[] } }).store.tasks.find((t) => t.id === id)!

describe('Start in Claude routes (T07.04)', () => {
  it('AC 1: start opens code/new for the task and answers {cut}; retry opens the same link again', async () => {
    const started = await post('start', { taskId: 't-onboarding', mode: 'desktop' })
    expect(started.status).toBe(200)
    expect(await started.json()).toEqual({ cut: false })
    expect(logged()).toHaveLength(1)
    expect(logged()[0]).toMatch(/^claude:\/\/code\/new\?q=Write%20onboarding%20checklist%0A%0A.+&folder=.+Fixture%20Playground%20Project$/)
    expect(await taskOf('t-onboarding')).toMatchObject({ status: 'progress', session: { kind: 'desktop', launch: { at: expect.any(Number) } } })

    const again = await post('retry', { taskId: 't-onboarding' })
    expect(again.status).toBe(200)
    expect(logged()).toHaveLength(2)
    expect(logged()[1]).toBe(logged()[0])
  })

  it('AC 5: a missing folder opens no link and answers the reason (negative)', async () => {
    const before = logged().length
    const created = await fetch(`${base}/api/commands`, {
      method: 'POST',
      headers: { origin: base, 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'task.create', payload: { id: '3f9a1c7e-2b4d-4e8f-a6c1-9d0e7b5a2f13', title: 'Add a report', projectId: 'p-acme' } }),
    })
    expect(created.status).toBe(200)
    const res = await post('start', { taskId: '3f9a1c7e-2b4d-4e8f-a6c1-9d0e7b5a2f13', mode: 'desktop' })
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ error: "Couldn't start Claude: Acme Portal's folder isn't on this machine any more", reason: "Acme Portal's folder isn't on this machine any more" })
    expect(logged()).toHaveLength(before)
    expect((await taskOf('3f9a1c7e-2b4d-4e8f-a6c1-9d0e7b5a2f13')).status).toBe('pending')
  })

  it('refuses a bad body, an unknown task and a task that cannot start, opening nothing (negative)', async () => {
    const before = logged().length
    expect((await post('start', {})).status).toBe(400)
    expect((await post('start', { taskId: 't-login-copy' })).status).toBe(400)
    expect((await post('start', { taskId: 't-login-copy', mode: 'terminal' })).status).toBe(400)
    expect((await post('start', { taskId: 't-login-copy', mode: 'desktop', prompt: 5 })).status).toBe(400)
    expect((await post('start', { taskId: 't-nope', mode: 'desktop' })).status).toBe(404)
    expect((await post('start', { taskId: 't-done-today', mode: 'desktop' })).status).toBe(409)
    expect((await post('start', { taskId: 't-kevin', mode: 'desktop' })).status).toBe(409)
    expect((await post('retry', {})).status).toBe(400)
    expect((await post('retry', { taskId: 't-login-copy' })).status).toBe(409)
    expect(logged()).toHaveLength(before)
  })

  it('answers 403 to a page from another origin (R-RUN-2)', async () => {
    const before = logged().length
    expect((await post('start', { taskId: 't-login-copy', mode: 'desktop' }, 'http://evil.example')).status).toBe(403)
    expect(logged()).toHaveLength(before)
    expect((await taskOf('t-login-copy')).status).toBe('pending')
  })
})

describe('background runs and Stop (T07.05)', () => {
  it('starts a background run, answers {cut: false}, then Stop moves the task to Waiting; a second Stop is a 409', async () => {
    const started = await post('start', { taskId: 't-long-title', mode: 'background', prompt: 'Look around #scenario:slow' })
    expect(started.status).toBe(200)
    expect(await started.json()).toEqual({ cut: false })
    expect(await taskOf('t-long-title')).toMatchObject({ status: 'progress', session: { kind: 'background', permissionMode: 'acceptEdits', pid: expect.any(Number) } })

    const stopped = await post('stop', { taskId: 't-long-title' })
    expect(stopped.status).toBe(200)
    expect(await taskOf('t-long-title')).toMatchObject({ status: 'waiting', session: { stopped: { by: 'you' } } })
    expect((await post('stop', { taskId: 't-long-title' })).status).toBe(409)
  })

  it('refuses a stop without a task, for an unknown task, and from another origin (negative)', async () => {
    expect((await post('stop', {})).status).toBe(400)
    expect((await post('stop', { taskId: 't-nope' })).status).toBe(404)
    expect((await post('stop', { taskId: 't-login-copy' }, 'http://evil.example')).status).toBe(403)
    expect((await post('start', { taskId: 't-login-copy', mode: 'background' }, 'http://evil.example')).status).toBe(403)
    expect((await taskOf('t-login-copy')).session).toBeUndefined()
  })
})
