import { spawn } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Store, Task } from '../../shared/model.ts'
import { STUB_CLAUDE, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { loadFixtureStore } from '../../tests/fixtures/stores.ts'
import { createApp } from '../app.ts'
import { isAlive } from '../host/processes.ts'
import { start } from '../main.ts'

// T07.09 AC 11 through the real server: a store whose background sessions have dead pids (their processes died with an earlier
// server) and one live run. Starting the server clears the dead pids; archiving stops the live run once.
let root = ''
let base = ''
let close: () => Promise<unknown>
let livePid = 0
const DEAD = [2 ** 22 - 3, 2 ** 22 - 4, 2 ** 22 - 5]

const background = (id: string, pid: number, startedAt: number): Task =>
  ({
    id,
    projectId: 'p-playground',
    title: id,
    details: '',
    status: 'progress',
    priority: 'none',
    order: 1,
    createdAt: 1,
    updatedAt: 1,
    history: [{ at: 1, status: 'progress', text: 'Created' }],
    rev: 1,
    session: { kind: 'background', folder: 'f', prompt: id, startedAt, cliSessionId: `sid-${id}`, permissionMode: 'acceptEdits', pid },
  }) as Task

beforeAll(async () => {
  root = tempFolder('cc-archive-runs-route-')
  const dataDir = path.join(root, 'data')
  mkdirSync(dataDir)
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 60000)'], { stdio: 'ignore', windowsHide: true })
  child.unref()
  livePid = child.pid!
  const store: Store = loadFixtureStore('default', path.join(root, 'sandbox'), new Date())
  store.tasks = [...DEAD.map((pid, i) => background(`t-dead-${i}`, pid, Date.now() - 3_600_000)), background('t-live', livePid, Date.now())]
  writeFileSync(path.join(dataDir, 'cc-store.json'), JSON.stringify(store, null, 1) + '\n')
  const env = { ...process.env, CC_CLAUDE_BIN: STUB_CLAUDE, CC_CLAUDE_HOME: tempFolder('cc-archive-runs-route-home-') }
  const server = await start({ appRoot: root, dataDir, port: 0 }, (config) => createApp({ ...config, env }))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  close = () => new Promise((resolve) => server.close(resolve))
})
afterAll(async () => {
  try {
    process.kill(livePid)
  } catch {
    // Already stopped by the test.
  }
  await close()
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

const state = async () => ((await (await fetch(`${base}/api/state`)).json()) as { store: Store }).store

describe('T07.09 dead stored pids', () => {
  it('are cleared when the server starts, and archiving stops only the live run (AC 11)', async () => {
    await expect
      .poll(async () => (await state()).tasks.filter((t) => t.session?.pid !== undefined).map((t) => t.id), { timeout: 10_000 })
      .toEqual(['t-live'])
    const project = (await state()).projects.find((p) => p.id === 'p-playground')!
    const res = await fetch(`${base}/api/commands`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ type: 'project.archive', payload: { id: project.id }, expect: { rev: project.rev } }) })
    expect(res.status).toBe(200)
    expect((await res.json()).stopFailures).toBeUndefined()
    expect(isAlive(livePid)).toBe(false)
    const tasks = (await state()).tasks
    expect(tasks.find((t) => t.id === 't-live')!.session).toMatchObject({ stopped: { by: 'archive' } })
    for (const i of [0, 1, 2]) expect(tasks.find((t) => t.id === `t-dead-${i}`)!.session!.stopped).toBeUndefined()
  })
})
