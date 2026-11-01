import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tempFolder } from '../../tests/fixtures/sandbox.ts'
import { createApp } from '../app.ts'
import type { App } from '../app.ts'
import { fileBackend } from '../store/backend.ts'
import { openStore } from '../store/store.ts'

// The real module with every way of starting a process wrapped in a spy.
const spies = vi.hoisted(() => ({ calls: [] as string[] }))
vi.mock('node:child_process', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:child_process')>()
  const watch = <T extends (...args: never[]) => unknown>(name: string, fn: T) => ((...args: never[]) => (spies.calls.push(name), fn(...args))) as T
  return {
    ...real,
    default: real,
    spawn: watch('spawn', real.spawn),
    exec: watch('exec', real.exec),
    execFile: watch('execFile', real.execFile),
    fork: watch('fork', real.fork),
    spawnSync: watch('spawnSync', real.spawnSync),
    execSync: watch('execSync', real.execSync),
    execFileSync: watch('execFileSync', real.execFileSync),
  }
})

let root = ''
let server: Server | undefined
let app: App | undefined

beforeEach(() => {
  root = tempFolder('cc-projects-spawn-')
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(async () => {
  await new Promise((resolve) => (server?.closeAllConnections(), server ? server.close(resolve) : resolve(undefined)))
  await app?.close()
  server = app = undefined
  vi.restoreAllMocks()
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

describe('PUT /api/projects/:id/claude-md', () => {
  it('T05.03 PUT spawns nothing (no git, no other process) and leaves no .git folder', async () => {
    const dir = path.join(root, 'work', 'Fresh')
    mkdirSync(dir, { recursive: true })
    const dataDir = path.join(root, 'data')
    const store = await openStore(fileBackend(dataDir))
    store.apply((d) => void d.projects.push({ id: 'p', name: 'P', color: 'cobalt', folder: dir, createdAt: 1, rev: 1 }))
    await store.close()
    const holder = { port: 0 }
    app = createApp({ dataDir, port: () => holder.port, env: { ...process.env, CC_CLAUDE_HOME: path.join(root, 'claude'), CC_CLAUDE_DESKTOP: path.join(root, 'no-desktop') } })
    server = createServer(app)
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve))
    holder.port = (server.address() as AddressInfo).port
    const origin = `http://127.0.0.1:${holder.port}`
    // Let the start-up work finish first, so only the PUT is measured.
    await fetch(`${origin}/api/state`, { headers: { origin } })
    await new Promise((resolve) => setTimeout(resolve, 300))
    spies.calls.length = 0
    const res = await fetch(`${origin}/api/projects/p/claude-md`, { method: 'PUT', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ text: 'Be brief.' }) })
    expect(res.status).toBe(200)
    expect(spies.calls).toEqual([])
    expect(existsSync(path.join(dir, '.git'))).toBe(false)
  })
})
