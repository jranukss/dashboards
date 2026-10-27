import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Project } from '../../shared/model.ts'
import { tempFolder } from '../../tests/fixtures/sandbox.ts'
import { createApp } from '../app.ts'
import type { App } from '../app.ts'
import { fileBackend } from '../store/backend.ts'
import { openStore } from '../store/store.ts'

let root = ''
let server: Server | undefined
let app: App | undefined

beforeEach(() => {
  root = tempFolder('cc-projects-route-')
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(async () => {
  await new Promise((resolve) => (server?.closeAllConnections(), server ? server.close(resolve) : resolve(undefined)))
  await app?.close()
  server = app = undefined
  vi.restoreAllMocks()
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

const project = (id: string, folder: string): Project => ({ id, name: id, color: 'cobalt', folder, createdAt: 1, rev: 1 })

async function start(projects: Project[]) {
  const dataDir = path.join(root, 'data')
  const store = await openStore(fileBackend(dataDir))
  store.apply((d) => void d.projects.push(...projects))
  await store.close()
  const holder = { port: 0 }
  app = createApp({ dataDir, port: () => holder.port, env: { ...process.env, CC_CLAUDE_HOME: path.join(root, 'claude'), CC_CLAUDE_DESKTOP: path.join(root, 'no-desktop') } })
  server = createServer(app)
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve))
  holder.port = (server.address() as AddressInfo).port
  const origin = `http://127.0.0.1:${holder.port}`
  return async (id: string) => {
    const res = await fetch(`${origin}/api/projects/${id}/claude-md`, { headers: { origin } })
    return { status: res.status, body: await res.json() }
  }
}

describe('GET /api/projects/:id/claude-md', () => {
  it('T05.02 says whether the folder holds a CLAUDE.md, and that the folder is here', async () => {
    const withFile = path.join(root, 'work', 'With')
    const without = path.join(root, 'work', 'Without')
    const asFolder = path.join(root, 'work', 'AsFolder')
    mkdirSync(path.join(asFolder, 'CLAUDE.md'), { recursive: true })
    mkdirSync(withFile, { recursive: true })
    mkdirSync(without, { recursive: true })
    writeFileSync(path.join(withFile, 'CLAUDE.md'), '# Notes\n')
    const get = await start([project('with', withFile), project('without', without), project('folder', asFolder)])
    expect(await get('with')).toEqual({ status: 200, body: { exists: true, folderMissing: false } })
    expect(await get('without')).toEqual({ status: 200, body: { exists: false, folderMissing: false } })
    // A folder named CLAUDE.md is not the file.
    expect(await get('folder')).toEqual({ status: 200, body: { exists: false, folderMissing: false } })
  })

  it('T05.02 says the folder is missing when it is gone, and 404 for an unknown project', async () => {
    const get = await start([project('gone', path.join(root, 'work', 'Gone'))])
    expect(await get('gone')).toEqual({ status: 200, body: { exists: false, folderMissing: true } })
    expect((await get('nobody')).status).toBe(404)
  })

  it('T05.02 refuses a request from another origin (localhost guard)', async () => {
    await start([])
    const res = await fetch(`http://127.0.0.1:${(server!.address() as AddressInfo).port}/api/projects/x/claude-md`, { headers: { origin: 'http://evil.example' } })
    expect(res.status).toBe(403)
  })
})
