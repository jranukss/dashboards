import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { Store as StoreData } from '../../shared/model.ts'
import { removeSandbox, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { BACKUPS_DIR, STORE_FILE, fileBackend, parseStore } from './backend.ts'
import { importV1, preImportBackupName } from './importV1.ts'
import { openStore } from './store.ts'

const roots: string[] = []
afterEach(() => {
  for (const root of roots.splice(0)) removeSandbox(root)
})

const sha = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex')

/** Every file under `dir` with its hash, relative to `dir`: what "byte-identical" compares. */
function snapshot(dir: string, base = dir): Record<string, string> {
  const out: Record<string, string> = {}
  for (const name of readdirSync(dir)) {
    const file = path.join(dir, name)
    if (statSync(file).isDirectory()) Object.assign(out, snapshot(file, base))
    else out[path.relative(base, file)] = sha(file)
  }
  return out
}

const V4_STORE = path.join(import.meta.dirname, '../../tests/fixtures/migrations/store-v4.json')

/** A v1 folder (the schema-4 fixture store, with conversations, notebooks, hooks and logs) and an empty data folder, in a path with a space and non-ASCII letters. */
function folders() {
  const root = tempFolder('cc import ')
  roots.push(root)
  const v1 = path.join(root, 'v1 données Ñ')
  const data = path.join(root, 'app data')
  for (const dir of [v1, data, path.join(v1, 'conversations'), path.join(v1, 'notebooks', 'weekly-sync'), path.join(v1, 'hooks'), path.join(v1, 'logs')]) mkdirSync(dir, { recursive: true })
  copyFileSync(V4_STORE, path.join(v1, STORE_FILE))
  writeFileSync(path.join(v1, 'conversations', 'fx-chat.jsonl'), '{"note":"kept"}\n')
  writeFileSync(path.join(v1, 'notebooks', 'weekly-sync', 'CLAUDE.md'), '# Weekly sync\n')
  writeFileSync(path.join(v1, 'hooks', 'hook-token'), 'secret')
  writeFileSync(path.join(v1, 'logs', 'server.log'), 'log line\n')
  return { root, v1, data }
}

const open = (data: string, v1Dir: string | undefined, extra: Parameters<typeof fileBackend>[1] = {}) => openStore(fileBackend(data, { log: () => undefined, v1Dir, ...extra }))

describe('T14.04 importV1', () => {
  it('copies store, conversations and notebooks into an empty folder', async () => {
    const { v1, data } = folders()
    const store = await open(data, v1)
    await store.close()
    expect(store.get().projects.map((p) => p.name)).toEqual(['P1'])
    expect(readFileSync(path.join(data, 'conversations', 'fx-chat.jsonl'), 'utf8')).toBe('{"note":"kept"}\n')
    expect(readFileSync(path.join(data, 'notebooks', 'weekly-sync', 'CLAUDE.md'), 'utf8')).toBe('# Weekly sync\n')
    expect(existsSync(path.join(data, 'hooks'))).toBe(false)
    expect(existsSync(path.join(data, 'logs'))).toBe(false)
    const saved = JSON.parse(readFileSync(path.join(data, STORE_FILE), 'utf8')) as StoreData
    expect(saved.schemaVersion).toBe(6)
    expect(saved.meta.importedV1).toMatchObject({ from: v1, at: expect.any(Number), sha256: sha(path.join(data, BACKUPS_DIR, 'cc-store-v4-before-v2-import.json')) })
  })

  it('does nothing when the data folder already has a store, even if the v1 store changed', async () => {
    const { v1, data } = folders()
    const first = await open(data, v1)
    first.apply((d) => void (d.tasks[0].title = 'Edited in v2'))
    await first.close()
    writeFileSync(path.join(v1, 'conversations', 'later.jsonl'), 'new\n')
    const v1Store = JSON.parse(readFileSync(path.join(v1, STORE_FILE), 'utf8')) as StoreData
    v1Store.tasks = []
    writeFileSync(path.join(v1, STORE_FILE), JSON.stringify(v1Store))

    const second = await open(data, v1)
    await second.close()
    expect(second.get().tasks[0].title).toBe('Edited in v2')
    expect(second.get().tasks.length).toBeGreaterThan(0)
    expect(existsSync(path.join(data, 'conversations', 'later.jsonl'))).toBe(false)
  })

  it('leaves the v1 folder byte-identical', async () => {
    const { v1, data } = folders()
    const before = snapshot(v1)
    const store = await open(data, v1)
    store.apply((d) => void (d.tasks[0].title = 'Edited'))
    await store.close()
    expect(snapshot(v1)).toEqual(before)
  })

  it('no v1 store: empty start', async () => {
    const { root, data } = folders()
    const failures: unknown[] = []
    const store = await open(data, path.join(root, 'nothing here'), { onImportFailed: (f) => failures.push(f) })
    await store.close()
    expect(store.get().projects).toEqual([])
    expect(store.get().meta.importedV1).toBeUndefined()
    expect(failures).toEqual([])
    expect(existsSync(path.join(data, BACKUPS_DIR, 'cc-store-v4-before-v2-import.json'))).toBe(false)
  })

  it('a v1 folder that is the data folder is not copied onto itself', async () => {
    const { v1 } = folders()
    const store = await open(v1, v1)
    await store.close()
    expect(store.get().meta.importedV1).toBeUndefined()
    expect(Object.keys(snapshot(v1)).filter((name) => name.includes('before-v2-import'))).toEqual([])
    expect(store.get().projects.length).toBeGreaterThan(0)
  })

  it('corrupt v1 store: empty start with a reason, and the bad file untouched', async () => {
    const { v1, data } = folders()
    writeFileSync(path.join(v1, STORE_FILE), '{"secret note": [1,')
    const before = snapshot(v1)
    const failures: Array<{ from: string; reason: string }> = []
    const logs: string[] = []
    const store = await open(data, v1, { onImportFailed: (f) => failures.push(f), log: (m) => logs.push(m) })
    await store.close()
    expect(store.get().projects).toEqual([])
    expect(failures).toHaveLength(1)
    expect(failures[0].from).toBe(v1)
    expect(failures[0].reason).toMatch(/not valid JSON/)
    expect(`${failures[0].reason}${logs.join('')}`).not.toContain('secret')
    expect(snapshot(v1)).toEqual(before)
    expect(existsSync(path.join(data, BACKUPS_DIR, 'cc-store-v4-before-v2-import.json'))).toBe(false)
    expect(existsSync(path.join(data, 'conversations'))).toBe(false)
  })

  it('a v1 store saved by a newer version is reported, not copied', async () => {
    const { v1, data } = folders()
    writeFileSync(path.join(v1, STORE_FILE), JSON.stringify({ schemaVersion: 99 }))
    const failures: Array<{ reason: string }> = []
    const store = await open(data, v1, { onImportFailed: (f) => failures.push(f) })
    await store.close()
    expect(failures[0].reason).toMatch(/newer Command Center/)
    expect(store.get().projects).toEqual([])
  })

  it('writes the untouched v4 file to backups before migrate, hash in meta', async () => {
    const { v1, data } = folders()
    const seen: string[] = []
    const imported = await importV1({
      dataDir: data,
      v1Dir: v1,
      // `parse` is the migration: nothing may have been written to the data folder before it has accepted the file.
      parse: (text) => (seen.push(...readdirSync(data)), parseStore(text)),
    })
    expect(seen).toEqual([])
    const backup = path.join(data, BACKUPS_DIR, 'cc-store-v4-before-v2-import.json')
    // Nothing has been saved as v5 yet: the data folder's store is still v4, byte for byte, and the backup is too.
    expect(readFileSync(backup).equals(readFileSync(path.join(v1, STORE_FILE)))).toBe(true)
    expect(readFileSync(path.join(data, STORE_FILE)).equals(readFileSync(path.join(v1, STORE_FILE)))).toBe(true)
    expect(imported?.schemaVersion).toBe(6)
    expect(imported?.meta.importedV1?.sha256).toBe(sha(path.join(v1, STORE_FILE)))
  })

  it('names the backup after the version the v1 file declares', () => {
    expect(preImportBackupName('{"schemaVersion":4}')).toBe('cc-store-v4-before-v2-import.json')
    expect(preImportBackupName('﻿{"schemaVersion":3}')).toBe('cc-store-v3-before-v2-import.json')
  })

  it('copies a store with a byte order mark and CRLF line endings', async () => {
    const { v1, data } = folders()
    const text = '﻿' + readFileSync(path.join(v1, STORE_FILE), 'utf8').split('\n').join('\r\n')
    writeFileSync(path.join(v1, STORE_FILE), text)
    const store = await open(data, v1)
    await store.close()
    expect(store.get().projects.length).toBeGreaterThan(0)
    expect(readFileSync(path.join(data, BACKUPS_DIR, 'cc-store-v4-before-v2-import.json'), 'utf8')).toBe(text)
  })
})
