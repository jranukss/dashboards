import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { Project, Store as StoreData, Task } from '../../shared/model.ts'
import { createApp } from '../app.ts'
import type { App } from '../app.ts'
import { fileBackend } from './backend.ts'
import { runCommand } from './commands/index.ts'
import { finalizeAllPending } from './pending.ts'
import { emptyStore, openStore } from './store.ts'

const project: Project = { id: 'p-1', name: 'Site', color: 'cobalt', folder: 'C:\\work\\site', createdAt: 1, rev: 1 }
const task = (id: string, projectId?: string): Task => ({ id, ...(projectId && { projectId }), title: id, details: '', status: 'pending', priority: 'none', order: 1, createdAt: 1, updatedAt: 1, history: [], rev: 1 })

const dirs: string[] = []
const servers: Server[] = []
const apps: App[] = []
afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => new Promise((resolve) => (s.closeAllConnections(), s.close(resolve)))))
  await Promise.all(apps.splice(0).map((a) => a.close()))
  dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true }))
})

/** A data folder whose store file has a pending delete of a task and of a project, as a process that died mid-Undo leaves it. */
async function leftBehind() {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'cc-pending-'))
  dirs.push(dir)
  const store = await openStore(fileBackend(dir))
  store.apply((draft: StoreData) => Object.assign(draft, { projects: [project], tasks: [task('t-general'), task('t-in-project', 'p-1'), task('t-kept')] }))
  runCommand(store, { type: 'task.delete', payload: { id: 't-general' }, expect: { rev: 1 } }, Date.now(), undefined, 'dead-connection')
  runCommand(store, { type: 'project.delete', payload: { id: 'p-1' }, expect: { rev: 1 } })
  expect(store.get().pendingDeletes).toHaveLength(2)
  await store.close()
  return dir
}

describe('finalizeAllPending', () => {
  it('finalizes every row, or only the rows of one connection', async () => {
    const store = await openStore({ load: async () => structuredClone(emptyStore()), save: async () => undefined, watch: () => () => undefined })
    store.apply((draft) => Object.assign(draft, { tasks: [task('a'), task('b')] }))
    runCommand(store, { type: 'task.delete', payload: { id: 'a' }, expect: { rev: 1 } }, Date.now(), undefined, 'c-1')
    runCommand(store, { type: 'task.delete', payload: { id: 'b' }, expect: { rev: 1 } }, Date.now(), undefined, 'c-2')
    finalizeAllPending(store, 'c-1')
    expect(store.get().pendingDeletes.map((d) => d.recordId)).toEqual(['b'])
    finalizeAllPending(store)
    expect(store.get().pendingDeletes).toEqual([])
    await store.close()
  })

  it('finalizeAllPending on start: a task row and a project row left by a previous process are finalized (AC 6)', async () => {
    const dir = await leftBehind()
    const holder = { port: 0 }
    const app = createApp({ dataDir: dir, port: () => holder.port })
    apps.push(app)
    const server = createServer(app)
    servers.push(server)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    holder.port = (server.address() as AddressInfo).port
    const { store } = (await (await fetch(`http://127.0.0.1:${holder.port}/api/state`)).json()) as { store: StoreData }
    expect(store.pendingDeletes).toEqual([])
    expect(store.deletedFolders).toEqual(['C:\\work\\site'])
    expect(store.projects).toEqual([])
    expect(store.tasks.map((t) => t.id)).toEqual(['t-kept'])
  })
})
