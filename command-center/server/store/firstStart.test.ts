import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import type { Store as StoreData } from '../../shared/model.ts'
import { STORE_FILE, fileBackend } from './backend.ts'
import { openStore } from './store.ts'

const root = mkdtempSync(path.join(os.tmpdir(), 'cc-first-start-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))
const fixture = path.join(import.meta.dirname, '../../tests/fixtures/poc-store.json')

function dataDirWith(name: string, poc?: string) {
  const dir = path.join(root, name)
  mkdirSync(dir)
  if (poc) copyFileSync(poc, path.join(dir, 'store.json'))
  return dir
}

describe('first start with a POC store.json (T02.03 AC 3, 5)', () => {
  it('imports it into cc-store.json and leaves store.json byte for byte', async () => {
    const dir = dataDirWith('import', fixture)
    const before = readFileSync(path.join(dir, 'store.json'))
    const logs: string[] = []
    const store = await openStore(fileBackend(dir, { now: () => new Date(1_790_000_000_000), log: (m) => logs.push(m) }))
    await store.close()
    const saved = JSON.parse(readFileSync(path.join(dir, STORE_FILE), 'utf8')) as StoreData
    expect(saved.schemaVersion).toBe(4)
    expect(saved.meta.importedPocAt).toBe(1_790_000_000_000)
    expect(saved.projects).toHaveLength(2)
    expect(saved.tasks).toHaveLength(5)
    expect(store.get().tasks).toHaveLength(5)
    expect(readFileSync(path.join(dir, 'store.json')).equals(before)).toBe(true)
    expect(logs).toEqual([])
  })

  it('imports once: a second start loads cc-store.json', async () => {
    const dir = dataDirWith('twice', fixture)
    const first = await openStore(fileBackend(dir, { log: () => undefined }))
    first.apply((d) => void (d.tasks[0].title = 'Edited'))
    await first.close()
    const second = await openStore(fileBackend(dir, { log: () => undefined }))
    await second.close()
    expect(second.get().tasks[0].title).toBe('Edited')
  })

  it('starts empty, with no sample data, when there is no store.json (R-DATA-8)', async () => {
    const dir = dataDirWith('none')
    const store = await openStore(fileBackend(dir, { log: () => undefined }))
    await store.close()
    expect(store.get().projects).toEqual([])
    expect(store.get().tasks).toEqual([])
    expect(store.get().meta.importedPocAt).toBeUndefined()
    expect(existsSync(path.join(dir, 'store.json'))).toBe(false)
  })

  it('logs and starts empty when store.json is not readable, without quoting it (negative)', async () => {
    const dir = dataDirWith('junk')
    writeFileSync(path.join(dir, 'store.json'), '{"secret note": [1,')
    const logs: string[] = []
    const store = await openStore(fileBackend(dir, { log: (m) => logs.push(m) }))
    await store.close()
    expect(store.get().tasks).toEqual([])
    expect(logs).toHaveLength(1)
    expect(logs[0]).not.toContain('secret')
  })
})
