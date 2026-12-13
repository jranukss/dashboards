import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import type { Store as StoreData } from '../../shared/model.ts'
import { BACKUPS_DIR, STORE_FILE, fileBackend } from './backend.ts'
import { backupName } from './backups.ts'
import { emptyStore, openStore } from './store.ts'

const root = mkdtempSync(path.join(os.tmpdir(), 'cc-corrupt-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

const task = (id: string) => ({ id, title: id, details: '', status: 'pending' as const, priority: 'none' as const, order: 1024, createdAt: 1, updatedAt: 1, history: [], rev: 1 })
const withTask = (id: string) => JSON.stringify({ ...emptyStore(), tasks: [task(id)] })

let n = 0
/** A data folder with the given backups (oldest first) and a cc-store.json holding `current`. */
function setup(backups: string[], current: string) {
  const dir = path.join(root, `d${++n}`)
  const folder = path.join(dir, BACKUPS_DIR)
  mkdirSync(folder, { recursive: true })
  backups.forEach((text, i) => writeFileSync(path.join(folder, backupName(new Date(2026, 9, 20, 10, i))), text))
  writeFileSync(path.join(dir, STORE_FILE), current)
  return dir
}

describe('a corrupt cc-store.json (T02.03 AC 4)', () => {
  it('is kept renamed and the newest valid backup is loaded and saved as the file', async () => {
    const dir = setup([withTask('older'), withTask('newest')], '{broken')
    const logs: string[] = []
    const store = await openStore(fileBackend(dir, { now: () => new Date('2026-10-21T09:30:00.000Z'), log: (m) => logs.push(m) }))
    await store.close()
    expect(store.get().tasks.map((t) => t.id)).toEqual(['newest'])
    expect((JSON.parse(readFileSync(path.join(dir, STORE_FILE), 'utf8')) as StoreData).tasks[0].id).toBe('newest')
    const kept = readdirSync(dir).filter((f) => f.startsWith('cc-store.corrupt-'))
    expect(kept).toEqual(['cc-store.corrupt-2026-10-21T09-30-00-000Z.json'])
    expect(readFileSync(path.join(dir, kept[0]), 'utf8')).toBe('{broken')
    expect(logs.join('\n')).toMatch(/not valid JSON/)
  })

  it('skips a corrupt newest backup and uses the next valid one', async () => {
    const dir = setup([withTask('good'), '{also broken'], 'nope')
    const store = await openStore(fileBackend(dir, { log: () => undefined }))
    await store.close()
    expect(store.get().tasks.map((t) => t.id)).toEqual(['good'])
  })

  it('throws and leaves the file where it is when no backup is valid (negative)', async () => {
    const dir = setup(['{broken'], '{broken too')
    await expect(openStore(fileBackend(dir, { log: () => undefined }))).rejects.toThrow(/not valid JSON/)
    expect(readdirSync(dir).filter((f) => f.startsWith('cc-store.corrupt-'))).toEqual([])
    expect(readFileSync(path.join(dir, STORE_FILE), 'utf8')).toBe('{broken too')
  })

  it('does not treat a file from a newer version as corrupt (negative)', async () => {
    const newer = JSON.stringify({ schemaVersion: 7 })
    const dir = setup([withTask('old')], newer)
    await expect(openStore(fileBackend(dir, { log: () => undefined }))).rejects.toThrow(/newer Command Center/)
    expect(readFileSync(path.join(dir, STORE_FILE), 'utf8')).toBe(newer)
  })
})

describe('a store saved with a UTF-8 byte order mark (T02.10)', () => {
  it('loads and is saved without it', async () => {
    const dir = setup([], '\ufeff' + withTask('bom'))
    const store = await openStore(fileBackend(dir, { log: () => undefined }))
    expect(store.get().tasks.map((t) => t.id)).toEqual(['bom'])
    store.apply((d) => void (d.meta.lastProjectId = 'changed'))
    await store.close()
    const bytes = readFileSync(path.join(dir, STORE_FILE))
    expect([...bytes.subarray(0, 3)]).not.toEqual([0xef, 0xbb, 0xbf])
    expect(bytes[0]).toBe('{'.charCodeAt(0))
    expect(readdirSync(dir).filter((f) => f.startsWith('cc-store.corrupt-'))).toEqual([])
  })

  it('restores from a backup that has one', async () => {
    const dir = setup(['\ufeff' + withTask('bom-backup')], '{broken')
    const store = await openStore(fileBackend(dir, { log: () => undefined }))
    await store.close()
    expect(store.get().tasks.map((t) => t.id)).toEqual(['bom-backup'])
  })

  it('refuses invalid JSON after the mark with the parser position, and replaces nothing (negative)', async () => {
    const text = '\ufeff{"a": 1,\n "b" 2}'
    const dir = setup([], text)
    const error = await openStore(fileBackend(dir, { log: () => undefined })).catch((e: Error) => e)
    expect((error as Error).message).toBe('cc-store.json is not valid JSON (line 2 column 6)')
    expect(readFileSync(path.join(dir, STORE_FILE), 'utf8')).toBe(text)
  })
})
