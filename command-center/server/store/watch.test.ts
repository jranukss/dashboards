import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, afterEach, describe, expect, it } from 'vitest'
import type { Store as StoreData } from '../../shared/model.ts'
import { BACKUPS_DIR, STORE_FILE, fileBackend, parseStore } from './backend.ts'
import { openStore } from './store.ts'
import type { Store, StoreChange } from './store.ts'

const root = mkdtempSync(path.join(os.tmpdir(), 'cc-watch-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

const opened: Store[] = []
afterEach(async () => {
  await Promise.all(opened.splice(0).map((s) => s.close()))
})

let dirs = 0

/** A store in a fresh data folder, with every change it announces and every line it logs. */
async function setup() {
  const dataDir = path.join(root, `data-${++dirs}`)
  const logs: string[] = []
  const store = await openStore(fileBackend(dataDir, { log: (m) => logs.push(m) }))
  opened.push(store)
  const changes: StoreChange[] = []
  store.subscribe((c) => changes.push(c))
  const file = path.join(dataDir, STORE_FILE)
  const reloads = () => changes.filter((c) => c.type === 'reload')
  return { store, file, logs, changes, reloads }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function within(ms: number, check: () => boolean) {
  const start = Date.now()
  while (!check()) {
    if (Date.now() - start > ms) throw new Error(`not within ${ms} ms`)
    await sleep(10)
  }
  return Date.now() - start
}

/** Edits the file the way an editor does: read, change, write in place. */
function handEdit(file: string, change: (data: StoreData) => void) {
  const data = JSON.parse(readFileSync(file, 'utf8')) as StoreData
  change(data)
  writeFileSync(file, JSON.stringify(data, null, 2))
}

const handProject = { id: 'p-hand', name: 'By hand', color: 'teal', folder: 'C:\\work\\hand', createdAt: 1, rev: 1 } as const

describe('hand edits (T02.02 AC 4)', () => {
  it('reloads within 1 s and emits one reload', async () => {
    const { store, file, reloads } = await setup()
    handEdit(file, (d) => d.projects.push({ ...handProject }))
    await within(1000, () => store.get().projects.length === 1)
    expect(store.get().projects[0]).toMatchObject({ id: 'p-hand', name: 'By hand' })
    expect(reloads()).toEqual([{ type: 'reload', rev: 1 }])
    // Windows reports one write as several events; none of them reloads a second time.
    await sleep(300)
    expect(reloads()).toHaveLength(1)
  })

  it('bumps every record past both the file and the memory rev', async () => {
    const { store, file } = await setup()
    store.apply((d) => void d.projects.push({ ...handProject }))
    store.apply((d) => void (d.projects[0].name = 'Twice'))
    await store.flush()
    expect(store.get().projects[0].rev).toBe(2)
    // Juan edits the name and also sets an older rev; a tab holding rev 2 must still be refused.
    handEdit(file, (d) => Object.assign(d.projects[0], { name: 'Edited', rev: 1 }))
    await within(1000, () => store.get().projects[0].name === 'Edited')
    expect(store.get().projects[0].rev).toBe(3)
  })

  it('reloads a restored backup of an earlier save (CR02.02-01)', async () => {
    const { store, file, reloads } = await setup()
    for (const name of ['A', 'B', 'C']) {
      store.apply((d) => void (d.projects = [{ ...handProject, name }]))
      await store.flush()
    }
    const backups = path.join(path.dirname(file), BACKUPS_DIR)
    const holdingA = readdirSync(backups).find((f) => readFileSync(path.join(backups, f), 'utf8').includes('"name": "A"'))
    expect(holdingA).toBeDefined()
    copyFileSync(path.join(backups, holdingA!), file)
    await within(1000, () => store.get().projects[0].name === 'A')
    expect(reloads()).toHaveLength(1)
  })

  it('reloads the file put back to what it held at startup (CR02.02-01)', async () => {
    const { store, file } = await setup()
    const startup = readFileSync(file, 'utf8')
    store.apply((d) => void d.projects.push({ ...handProject }))
    await store.flush()
    writeFileSync(file, startup)
    await within(1000, () => store.get().projects.length === 0)
  })

  it('logs where an invalid hand edit is broken, never its text (CR02.02-02)', async () => {
    const { store, file, logs, reloads } = await setup()
    handEdit(file, (d) => d.projects.push({ ...handProject }))
    await within(1000, () => store.get().projects.length === 1)
    // An unquoted word, the typo V8 quotes in its message.
    writeFileSync(file, readFileSync(file, 'utf8').replace('"By hand"', 'Bysecretword hand'))
    await within(1000, () => logs.length > 0)
    expect(logs[0]).toMatch(/cc-store\.json is not valid JSON/)
    expect(logs[0]).not.toContain('secret')
    expect(reloads()).toHaveLength(1)
  })

  it('ignores a hand edit that is not valid JSON and keeps the data (negative)', async () => {
    const { store, file, logs, reloads } = await setup()
    store.apply((d) => void d.projects.push({ ...handProject }))
    await store.flush()
    writeFileSync(file, '{ "schemaVersion": 4, "projects": [')
    await within(1000, () => logs.length > 0)
    expect(logs[0]).toMatch(/was not loaded: cc-store\.json is not valid JSON/)
    expect(logs[0]).not.toContain('"projects"')
    expect(reloads()).toEqual([])
    expect(store.get().projects).toHaveLength(1)
  })
})

describe('parseStore', () => {
  it('reports the line and column of a syntax error, never the text around it (CR02.02-02)', () => {
    expect(() => parseStore('{"a": 1,\n "b" 2}')).toThrow(/^cc-store\.json is not valid JSON \(line 2 column 6\)$/)
    expect(() => parseStore('{"details": hello world}')).toThrow(/^cc-store\.json is not valid JSON$/)
  })
})

describe('own writes (T02.02 AC 5)', () => {
  it('never emits reload for the server’s own saves (negative)', async () => {
    const { store, reloads, changes } = await setup()
    for (let i = 0; i < 10; i++) {
      store.apply((d) => void (d.settings.theme = i % 2 ? 'dark' : 'light'))
      await store.flush()
    }
    await sleep(500)
    expect(reloads()).toEqual([])
    expect(changes).toHaveLength(10)
  })

  it('stops watching once closed', async () => {
    const { store, file, reloads } = await setup()
    await store.close()
    handEdit(file, (d) => d.projects.push({ ...handProject }))
    await sleep(300)
    expect(reloads()).toEqual([])
  })
})

describe('a byte order mark on a hand edit (T02.10 AC 2)', () => {
  it('a BOM-prefixed disk change is loaded', async () => {
    const { store, file, logs, reloads } = await setup()
    const data = JSON.parse(readFileSync(file, 'utf8')) as StoreData
    data.projects.push({ ...handProject })
    writeFileSync(file, '\ufeff' + JSON.stringify(data, null, 2))
    await within(1000, () => store.get().projects.length === 1)
    expect(reloads()).toHaveLength(1)
    expect(logs).toEqual([])
  })
})
