import { rmSync } from 'node:fs'
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ClaudeSession } from '../../shared/model.ts'
import { tempFolder } from '../../tests/fixtures/sandbox.ts'
import { task } from '../../tests/store-builders.ts'
import { createApp } from '../app.ts'
import type { App } from '../app.ts'
import { fileBackend } from '../store/backend.ts'
import { openStore } from '../store/store.ts'

let root = ''
let server: Server | undefined
let app: App | undefined

beforeEach(() => {
  root = tempFolder('cc-project-sessions-route-')
})
afterEach(async () => {
  await new Promise((resolve) => (server?.closeAllConnections(), server ? server.close(resolve) : resolve(undefined)))
  await app?.close()
  server = app = undefined
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

const session = (id: string, owner: ClaudeSession['owner'], state: ClaudeSession['state']): ClaudeSession => ({
  id,
  claudeSessionId: `claude-${id}`,
  owner,
  cwd: root,
  title: id,
  view: 'chat',
  permissionMode: 'default',
  state,
  createdAt: 1,
  updatedAt: 1,
  rev: 0,
})

async function start() {
  const dataDir = path.join(root, 'data')
  const store = await openStore(fileBackend(dataDir))
  store.apply((d) => {
    d.projects.push({ id: 'p1', name: 'One', color: 'cobalt', folder: path.join(root, 'one'), createdAt: 1, rev: 1 }, { id: 'p2', name: 'Two', color: 'cobalt', folder: path.join(root, 'two'), createdAt: 1, rev: 1 })
    d.tasks.push(task({ id: 'ta', projectId: 'p1' }), task({ id: 'tb', projectId: 'p2' }))
    d.sessions.push(
      session('working-task', { kind: 'task', taskId: 'ta' }, 'working'),
      session('waiting-project', { kind: 'project', projectId: 'p1' }, 'waiting'),
      session('idle', { kind: 'project', projectId: 'p1' }, 'idle'),
      session('stopped', { kind: 'task', taskId: 'ta' }, 'stopped'),
      session('elsewhere', { kind: 'task', taskId: 'tb' }, 'working'),
      session('general', { kind: 'general' }, 'working'),
    )
  })
  await store.close()
  const holder = { port: 0 }
  app = createApp({ dataDir, port: () => holder.port, env: { ...process.env, CC_CLAUDE_HOME: path.join(root, 'claude'), CC_CLAUDE_DESKTOP: path.join(root, 'no-desktop') } })
  server = createServer(app)
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve))
  holder.port = (server.address() as AddressInfo).port
  const origin = `http://127.0.0.1:${holder.port}`
  return async (id: string) => {
    const res = await fetch(`${origin}/api/projects/${id}/running-sessions`, { headers: { origin } })
    return { status: res.status, body: await res.json() }
  }
}

describe('T15.08 GET /api/projects/:id/running-sessions', () => {
  it('counts the project\'s sessions that are working or waiting, its tasks\' included, and no others (AC 1, AC 4)', async () => {
    const get = await start()
    expect(await get('p1')).toEqual({ status: 200, body: { count: 2 } })
    expect(await get('p2')).toEqual({ status: 200, body: { count: 1 } })
  })

  it('answers 404 for a project that is not here', async () => {
    const get = await start()
    expect((await get('nope')).status).toBe(404)
  })
})
