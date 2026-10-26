import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Project } from '../../shared/model.ts'
import { tempFolder } from '../../tests/fixtures/sandbox.ts'
import { createApp } from '../app.ts'
import type { App } from '../app.ts'
import { isWithin, sameFolder } from '../host/folders.ts'
import type { Classify } from '../projects/import.ts'
import { fileBackend } from '../store/backend.ts'
import { openStore } from '../store/store.ts'
import type { Store } from '../store/store.ts'

let root = ''
let claudeHome = ''
let dataDir = ''
let home = ''
let fakeTemp = ''
let server: Server | undefined
let app: App | undefined

beforeEach(() => {
  root = tempFolder('cc-folders-route-')
  claudeHome = path.join(root, 'claude')
  dataDir = path.join(root, 'data')
  home = path.join(root, 'home')
  fakeTemp = path.join(root, 'faketemp')
  for (const dir of [home, fakeTemp]) mkdirSync(dir, { recursive: true })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(async () => {
  await new Promise((resolve) => (server?.closeAllConnections(), server ? server.close(resolve) : resolve(undefined)))
  await app?.close()
  server = app = undefined
  vi.restoreAllMocks()
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

/** Stand-in for notProjectKind: every fixture folder lives under %TEMP%, so only these two folders are rejected. */
const classify: Classify = (folder) => (sameFolder(folder, home) ? 'home' : isWithin(folder, fakeTemp) ? 'temp' : undefined)

const folder = (name: string) => {
  const dir = path.join(root, 'work', name)
  mkdirSync(dir, { recursive: true })
  return dir
}

const project = (dir: string, name: string, extra: Partial<Project> = {}): Project => ({ id: `id-${name}`, name, color: 'cobalt', folder: dir, createdAt: 1, rev: 1, ...extra })

/** A server over a data folder that `seed` filled first. */
async function start(seed: (store: Store) => void = () => {}) {
  const store = await openStore(fileBackend(dataDir))
  seed(store)
  await store.close()
  const holder = { port: 0 }
  app = createApp({ dataDir, port: () => holder.port, env: { ...process.env, CC_CLAUDE_HOME: claudeHome, CC_CLAUDE_DESKTOP: path.join(root, 'no-desktop') }, classify })
  server = createServer(app)
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve))
  holder.port = (server.address() as AddressInfo).port
  const origin = `http://127.0.0.1:${holder.port}`
  return {
    check: async (input: unknown) => (await fetch(`${origin}/api/folders/check`, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify({ folder: input }) })).json(),
    suggestions: async () => (await fetch(`${origin}/api/folders/suggestions`, { headers: { origin } })).json(),
  }
}

describe('POST /api/folders/check', () => {
  it('T05.01 names the project that uses the folder, even under %TEMP% (AC 6)', async () => {
    const playground = folder('Playground')
    const api = await start((store) => store.apply((d) => void d.projects.push(project(playground, 'Playground'), project(folder('Old Site'), 'Old Site'))))
    expect(await api.check(playground)).toEqual({ ok: true, path: playground, usedBy: { id: 'id-Playground', name: 'Playground', archived: false } })
  })

  it('T05.01 says when the project that uses the folder is archived', async () => {
    const dir = folder('Archived One')
    const api = await start((store) => store.apply((d) => void d.projects.push(project(dir, 'Archived One', { closedAt: 5 }))))
    expect(await api.check(dir)).toMatchObject({ usedBy: { name: 'Archived One', archived: true } })
  })

  it('T05.01 answers home, temp, a usable folder and the reasons a folder fails', async () => {
    const api = await start()
    const inside = path.join(fakeTemp, 'run-1')
    mkdirSync(inside)
    expect(await api.check(home)).toEqual({ ok: true, path: home, notProject: 'home' })
    expect(await api.check(inside)).toEqual({ ok: true, path: inside, notProject: 'temp' })
    expect(await api.check(folder('Fresh'))).toEqual({ ok: true, path: folder('Fresh') })
    expect(await api.check(path.join(root, 'nowhere'))).toEqual({ ok: false, reason: 'missing' })
    expect(await api.check('relative/dir')).toEqual({ ok: false, reason: 'not-absolute' })
    expect(await api.check(42)).toEqual({ ok: false, reason: 'not-absolute' })
  })
})

describe('GET /api/folders/suggestions', () => {
  it('T05.01 lists folders Claude worked in, newest first, without used or rejected ones', async () => {
    const dirs = { Older: folder('Older'), Newer: folder('Newer'), Used: folder('Used'), Rejected: path.join(fakeTemp, 'Rejected') }
    mkdirSync(dirs.Rejected)
    const seconds = { Older: 1000, Newer: 3000, Used: 4000, Rejected: 5000 }
    for (const [name, cwd] of Object.entries(dirs)) {
      const enc = path.join(claudeHome, 'projects', name)
      mkdirSync(enc, { recursive: true })
      const file = path.join(enc, 's.jsonl')
      writeFileSync(file, JSON.stringify({ type: 'user', cwd }) + '\n')
      utimesSync(file, seconds[name as keyof typeof seconds], seconds[name as keyof typeof seconds])
    }
    // A deleted folder is never imported, so the startup import leaves Older and Newer to be suggested.
    const api = await start((store) =>
      store.apply((d) => {
        d.projects.push(project(dirs.Used, 'Used'))
        d.deletedFolders.push(dirs.Older, dirs.Newer)
      }),
    )
    expect(await api.suggestions()).toEqual([
      { folder: dirs.Newer, name: 'Newer', lastActivityAt: 3_000_000 },
      { folder: dirs.Older, name: 'Older', lastActivityAt: 1_000_000 },
    ])
  })
})

/** The real classifier refuses everything under %TEMP%, so these folders live under the working folder. */
describe('the data folder is never a project (BUG-022)', () => {
  let outside = ''
  beforeEach(() => {
    outside = mkdtempSync(path.join(process.cwd(), '.T05.09-'))
  })
  // The server must stop writing before its data folder goes, so it is closed here, ahead of the outer hook.
  afterEach(async () => {
    await new Promise((resolve) => (server?.closeAllConnections(), server ? server.close(resolve) : resolve(undefined)))
    await app?.close()
    server = app = undefined
    rmSync(outside, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  })

  async function startReal(ccData: string) {
    const holder = { port: 0 }
    app = createApp({ dataDir: ccData, port: () => holder.port, env: { ...process.env, CC_CLAUDE_HOME: claudeHome, CC_CLAUDE_DESKTOP: path.join(root, 'no-desktop') } })
    server = createServer(app)
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve))
    holder.port = (server.address() as AddressInfo).port
    const origin = `http://127.0.0.1:${holder.port}`
    const post = async (url: string, body: unknown) => {
      const res = await fetch(`${origin}${url}`, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body) })
      return { status: res.status, body: await res.json() }
    }
    return {
      check: (folderPath: string) => post('/api/folders/check', { folder: folderPath }),
      create: (folderPath: string, name = 'X') => post('/api/commands', { type: 'project.create', payload: { name, color: 'cobalt', folder: folderPath } }),
    }
  }

  it('T05.09 folders/check names the data folder notProject temp in both spellings (AC 4)', async () => {
    const real = path.join(outside, 'data')
    const link = path.join(outside, 'link')
    mkdirSync(real)
    symlinkSync(real, link, 'junction')
    const api = await startReal(link)
    expect((await api.check(real)).body).toMatchObject({ ok: true, notProject: 'temp' })
    expect((await api.check(link)).body).toMatchObject({ ok: true, notProject: 'temp' })
  })

  it('T05.09 a missing CC_DATA folder: the first command does not throw, and the refusal holds once the store created it (AC 7)', async () => {
    const data = path.join(outside, 'data')
    const other = path.join(outside, 'data-other')
    mkdirSync(other)
    const api = await startReal(data)
    expect(existsSync(data)).toBe(false)
    expect((await api.create(other)).status).toBe(200)
    expect(existsSync(data)).toBe(true)
    expect(await api.create(data)).toMatchObject({ status: 400, body: { error: 'Pick a project folder, not a temporary folder.' } })
  })
})
