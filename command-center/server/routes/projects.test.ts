import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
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

const CRLF = String.fromCharCode(13, 10)

const project = (id: string, folder: string): Project => ({ id, name: id, color: 'cobalt', folder, createdAt: 1, rev: 1 })

async function start(projects: Project[], extraEnv: NodeJS.ProcessEnv = {}) {
  const dataDir = path.join(root, 'data')
  const store = await openStore(fileBackend(dataDir))
  store.apply((d) => void d.projects.push(...projects))
  await store.close()
  const holder = { port: 0 }
  app = createApp({ dataDir, port: () => holder.port, env: { ...process.env, CC_CLAUDE_HOME: path.join(root, 'claude'), CC_CLAUDE_DESKTOP: path.join(root, 'no-desktop'), ...extraEnv } })
  server = createServer(app)
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve))
  holder.port = (server.address() as AddressInfo).port
  const origin = `http://127.0.0.1:${holder.port}`
  const get = async (id: string) => {
    const res = await fetch(`${origin}/api/projects/${id}/claude-md`, { headers: { origin } })
    return { status: res.status, body: await res.json() }
  }
  return Object.assign(get, {
    open: async (body: unknown) => {
      const res = await fetch(`${origin}/api/open`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) })
      return { status: res.status, body: await res.json() }
    },
    put: async (id: string, body: unknown) => {
      const res = await fetch(`${origin}/api/projects/${id}/claude-md`, { method: 'PUT', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) })
      return { status: res.status, body: await res.json() }
    },
  })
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
    expect(await get('with')).toEqual({ status: 200, body: { exists: true, folderMissing: false, text: '# Notes\n', eol: 'lf', mtime: statSync(path.join(withFile, 'CLAUDE.md')).mtimeMs } })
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

describe('PUT /api/projects/:id/claude-md', () => {
  const work = (name: string) => {
    const dir = path.join(root, 'work', name)
    mkdirSync(dir, { recursive: true })
    return dir
  }

  it('T05.03 PUT writes the text as given and answers ok', async () => {
    const dir = work('Fresh')
    const api = await start([project('fresh', dir)])
    const text = ['Be brief.', 'Two.'].join(CRLF)
    expect(await api.put('fresh', { text })).toEqual({ status: 200, body: { ok: true, mtime: statSync(path.join(dir, 'CLAUDE.md')).mtimeMs } })
    expect(readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8')).toBe(text)
    expect(await api('fresh')).toMatchObject({ status: 200, body: { exists: true, folderMissing: false, text: 'Be brief.\nTwo.', eol: 'crlf' } })
  })

  it('T05.03 PUT answers 409 for an existing CLAUDE.md and leaves it unchanged (negative)', async () => {
    const dir = work('Has')
    writeFileSync(path.join(dir, 'CLAUDE.md'), 'mine' + CRLF)
    const api = await start([project('has', dir)])
    expect(await api.put('has', { text: 'other' })).toEqual({
      status: 409,
      body: { error: 'The folder already has a CLAUDE.md.', diskText: 'mine\n', mtime: statSync(path.join(dir, 'CLAUDE.md')).mtimeMs },
    })
    expect(readFileSync(path.join(dir, 'CLAUDE.md'))).toEqual(Buffer.from('mine' + CRLF))
  })

  it('T05.03 PUT refuses a text that is not a string, or is over 1 MB, and accepts exactly 1,000,000 bytes (negative)', async () => {
    const dir = work('Limits')
    const api = await start([project('limits', dir)])
    const error = { error: 'The instructions must be text of up to 1 MB.' }
    expect(await api.put('limits', { text: 5 })).toEqual({ status: 400, body: error })
    expect(await api.put('limits', {})).toEqual({ status: 400, body: error })
    // 333,334 three-byte characters are 1,000,002 bytes: the byte count is what counts, not the length.
    expect(await api.put('limits', { text: '日'.repeat(333_334) })).toEqual({ status: 400, body: error })
    expect(await api.put('limits', { text: 'a'.repeat(1_000_001) })).toEqual({ status: 400, body: error })
    expect(existsSync(path.join(dir, 'CLAUDE.md'))).toBe(false)
    expect((await api.put('limits', { text: 'a'.repeat(1_000_000) })).status).toBe(200)
  })

  it('T05.03 PUT answers 404 for an unknown project and 422 with the reason when the folder is gone; nothing is written (negative)', async () => {
    const gone = path.join(root, 'work', 'Gone')
    const api = await start([project('gone', gone)])
    expect(await api.put('nobody', { text: 'x' })).toEqual({ status: 404, body: { error: 'That project is not here any more.' } })
    expect(await api.put('gone', { text: 'x' })).toEqual({ status: 422, body: { error: "The project's folder can't be used.", reason: 'missing' } })
    expect(existsSync(gone)).toBe(false)
    expect(readdirSync(root).sort()).toEqual(['data'])
  })

  it('T05.05 PUT with expectMtime overwrites a file that has not changed, keeping its CRLF, and answers the new mtime (AC 2)', async () => {
    const dir = work('Edit')
    writeFileSync(path.join(dir, 'CLAUDE.md'), 'one' + CRLF + 'two' + CRLF)
    const api = await start([project('edit', dir)])
    const { body: opened } = await api('edit')
    const reply = await api.put('edit', { text: 'one\ntwo\nthree\n', expectMtime: opened.mtime })
    expect(reply).toEqual({ status: 200, body: { ok: true, mtime: statSync(path.join(dir, 'CLAUDE.md')).mtimeMs } })
    expect(readFileSync(path.join(dir, 'CLAUDE.md'))).toEqual(Buffer.from('one' + CRLF + 'two' + CRLF + 'three' + CRLF))
  })

  it('T05.05 PUT with a stale expectMtime answers 409 with the disk text and writes nothing (AC 3, negative)', async () => {
    const dir = work('Stale')
    const target = path.join(dir, 'CLAUDE.md')
    writeFileSync(target, 'one' + CRLF)
    const api = await start([project('stale', dir)])
    const { body: opened } = await api('stale')
    writeFileSync(target, 'changed' + CRLF)
    utimesSync(target, new Date(), new Date(Date.now() + 5000))
    const reply = await api.put('stale', { text: 'mine', expectMtime: opened.mtime })
    expect(reply).toEqual({ status: 409, body: { error: 'CLAUDE.md changed on disk.', diskText: 'changed\n', mtime: statSync(target).mtimeMs } })
    expect(readFileSync(target, 'utf8')).toBe('changed' + CRLF)
    // Overwrite is the same request with the mtime the 409 carried.
    expect((await api.put('stale', { text: 'mine', expectMtime: reply.body.mtime })).status).toBe(200)
    expect(readFileSync(target, 'utf8')).toBe('mine')
  })

  it('T05.05 PUT refuses an expectMtime that is not a number (negative)', async () => {
    const dir = work('Bad')
    writeFileSync(path.join(dir, 'CLAUDE.md'), 'keep')
    const api = await start([project('bad', dir)])
    for (const expectMtime of ['soon', null, [1], Number.NaN]) expect((await api.put('bad', { text: 'x', expectMtime })).status).toBe(400)
    expect(readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8')).toBe('keep')
  })

  it('T05.05 PUT with expectMtime on a folder that fails resolveFolder writes nothing and gives the reason (AC 6, negative)', async () => {
    const gone = path.join(root, 'work', 'Gone')
    const api = await start([project('gone', gone)])
    expect(await api.put('gone', { text: 'x', expectMtime: 1 })).toEqual({ status: 422, body: { error: "The project's folder can't be used.", reason: 'missing' } })
    expect(existsSync(gone)).toBe(false)
    expect(readdirSync(root).sort()).toEqual(['data'])
  })

  it('T05.05 PUT with expectMtime answers 500 and keeps the text when the file is read-only (negative)', async () => {
    const dir = work('Locked')
    const target = path.join(dir, 'CLAUDE.md')
    writeFileSync(target, 'locked')
    const api = await start([project('locked', dir)])
    const { body: opened } = await api('locked')
    chmodSync(target, 0o444)
    try {
      const reply = await api.put('locked', { text: 'x', expectMtime: opened.mtime })
      expect(reply.status).toBe(500)
      expect(reply.body.error).toMatch(/^Couldn't write the file \((EPERM|EACCES)\)\.$/)
      expect(readFileSync(target, 'utf8')).toBe('locked')
    } finally {
      chmodSync(target, 0o644)
    }
  })
})

describe('GET /api/projects/:id/claude-md reading problems', () => {
  it('T05.05 says why a CLAUDE.md that is too large to edit cannot be read, without its text (negative)', async () => {
    const dir = path.join(root, 'work', 'Big')
    mkdirSync(dir, { recursive: true })
    writeFileSync(path.join(dir, 'CLAUDE.md'), 'a'.repeat(1_000_001))
    const api = await start([project('big', dir)])
    expect(await api('big')).toEqual({ status: 200, body: { exists: true, folderMissing: false, readError: "This CLAUDE.md is over 1 MB, too large to edit here." } })
  })
})

describe("POST /api/open {target: 'folder'}", () => {
  it('T05.06 hands the canonical project folder to the opener, whatever else the request says', async () => {
    const dir = path.join(root, 'work', 'Opened')
    mkdirSync(dir, { recursive: true })
    const log = path.join(root, 'opener.log')
    writeFileSync(log, '')
    const api = await start([project('opened', dir)], { CC_OPENER_LOG: log })
    expect(await api.open({ target: 'folder', projectId: 'opened', folder: path.join(root, 'elsewhere') })).toEqual({ status: 200, body: { ok: true } })
    const lines = readFileSync(log, 'utf8').trim().split(String.fromCharCode(10)).map((l) => JSON.parse(l))
    expect(lines.map((l) => l.target)).toEqual([dir])
  })

  it('T05.06 answers 404 for an unknown or missing project id and 422 for a folder that is gone, and opens nothing (negative)', async () => {
    const log = path.join(root, 'opener.log')
    writeFileSync(log, '')
    const api = await start([project('gone', path.join(root, 'work', 'Gone'))], { CC_OPENER_LOG: log })
    expect((await api.open({ target: 'folder', projectId: 'nobody' })).status).toBe(404)
    expect((await api.open({ target: 'folder' })).status).toBe(404)
    expect(await api.open({ target: 'folder', projectId: 'gone' })).toMatchObject({ status: 422, body: { reason: 'missing' } })
    expect(readFileSync(log, 'utf8')).toBe('')
  })
})
