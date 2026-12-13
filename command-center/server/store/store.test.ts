import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, afterEach, describe, expect, it } from 'vitest'
import type { Project, Store as StoreData, Task } from '../../shared/model.ts'
import { BACKUPS_DIR, STORE_FILE, fileBackend } from './backend.ts'
import type { StoreBackend } from './backend.ts'
import { emptyStore, openStore } from './store.ts'
import type { Store, StoreChange } from './store.ts'

const root = mkdtempSync(path.join(os.tmpdir(), 'cc-store-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

const opened: Store[] = []
afterEach(async () => {
  await Promise.all(opened.splice(0).map((s) => s.close()))
})

let dirs = 0
const newDataDir = () => path.join(root, `data-${++dirs}`)

async function open(dataDir: string) {
  const store = await openStore(fileBackend(dataDir, { log: () => undefined }))
  opened.push(store)
  return store
}

const readFile = (dataDir: string) => JSON.parse(readFileSync(path.join(dataDir, STORE_FILE), 'utf8')) as StoreData

const project = (id: string): Project => ({ id, name: id, color: 'cobalt', folder: `C:\\work\\${id}`, createdAt: 1, rev: 1 })
const task = (id: string, title = id): Task => ({
  id,
  title,
  details: '',
  status: 'pending',
  priority: 'none',
  order: 1024,
  createdAt: 1,
  updatedAt: 1,
  history: [],
  rev: 1,
})

describe('first start (T02.02 AC 1)', () => {
  it('creates an empty schema-6 store with no sample data', async () => {
    const dataDir = newDataDir()
    expect(existsSync(path.join(dataDir, STORE_FILE))).toBe(false)
    const store = await open(dataDir)
    const saved = readFile(dataDir)
    expect(saved).toEqual(emptyStore())
    expect(saved.schemaVersion).toBe(6)
    expect(saved.projects).toEqual([])
    expect(saved.tasks).toEqual([])
    expect(saved.notebooks).toEqual([])
    expect(store.get()).toEqual(saved)
    expect(store.rev()).toBe(0)
  })

  it('loads the existing file instead of replacing it', async () => {
    const dataDir = newDataDir()
    await open(dataDir)
    writeFileSync(path.join(dataDir, STORE_FILE), JSON.stringify({ ...emptyStore(), projects: [project('p-kept')] }))
    const store = await open(dataDir)
    expect(store.get().projects.map((p) => p.id)).toEqual(['p-kept'])
  })

  it('refuses a file it cannot read, with no backup to go back to, and leaves it untouched (negative)', async () => {
    for (const text of ['{ "schemaVersion": 4, "projects": [', JSON.stringify({ projects: [] }), JSON.stringify({ ...emptyStore(), schemaVersion: 3 })]) {
      const dataDir = newDataDir()
      await open(dataDir)
      rmSync(path.join(dataDir, 'backups'), { recursive: true })
      const file = path.join(dataDir, STORE_FILE)
      writeFileSync(file, text)
      await expect(openStore(fileBackend(dataDir))).rejects.toThrow(/cc-store\.json is not/)
      expect(readFileSync(file, 'utf8')).toBe(text)
    }
  })
})

describe('switch marks (T17.07)', () => {
  it('a session with switches loads and saves unchanged, and one without loads too (AC 3, AC 8)', async () => {
    const dataDir = newDataDir()
    await open(dataDir)
    const base = { id: 's1', claudeSessionId: 'c1', owner: { kind: 'general' }, cwd: '/w', title: 'T', view: 'chat', permissionMode: 'default', state: 'idle', createdAt: 1, updatedAt: 1, rev: 1 }
    const switches = [{ at: 5, until: 9, from: 'chat', to: 'terminal', cancelled: [{ promptKind: 'permission', line: 'Run it?', at: 4 }] }]
    writeFileSync(path.join(dataDir, STORE_FILE), JSON.stringify({ ...emptyStore(), sessions: [{ ...base, switches }, { ...base, id: 's2' }] }))
    const store = await open(dataDir)
    expect(store.get().sessions[0]!.switches).toEqual(switches)
    expect(store.get().sessions[1]).not.toHaveProperty('switches')
    store.apply((d) => void (d.sessions[1]!.title = 'Renamed'))
    await store.close()
    const saved = readFile(dataDir)
    expect(saved.sessions[0]!.switches).toEqual(switches)
    expect(saved.sessions[1]).not.toHaveProperty('switches')
  })
})

describe('apply', () => {
  it('bumps the rev of changed and new records only, and reports them', async () => {
    const dataDir = newDataDir()
    const store = await open(dataDir)
    store.apply((d) => void d.tasks.push(task('t-a'), task('t-b')))
    const changes: StoreChange[] = []
    store.subscribe((c) => changes.push(c))

    store.apply((d) => {
      d.tasks[0].title = 'Renamed'
      d.projects.push(project('p-new'))
    })

    const [a, b] = store.get().tasks
    expect(a.rev).toBe(2)
    expect(b.rev).toBe(1)
    expect(store.get().projects[0].rev).toBe(1)
    expect(changes).toEqual([
      { type: 'changes', rev: 2, projects: [store.get().projects[0]], tasks: [a], sessions: [], deleted: { projects: [], tasks: [], sessions: [] }, fields: {} },
    ])
  })

  it('keeps a higher rev a returning record carries, so a stale client still gets a 409', async () => {
    const store = await open(newDataDir())
    store.apply((d) => void d.tasks.push({ ...task('t-back'), rev: 7 }, { ...task('t-new'), rev: 0 }))
    expect(store.get().tasks.map((t) => t.rev)).toEqual([7, 1])
  })

  it('reports deleted records and other changed fields', async () => {
    const store = await open(newDataDir())
    store.apply((d) => void d.tasks.push(task('t-gone')))
    const changes: StoreChange[] = []
    store.subscribe((c) => changes.push(c))
    store.apply((d) => {
      d.tasks = []
      d.settings.theme = 'dark'
    })
    expect(changes).toMatchObject([{ type: 'changes', tasks: [], deleted: { tasks: ['t-gone'] }, fields: { settings: { theme: 'dark' } } }])
  })

  it('announces and saves nothing when nothing changed (negative)', async () => {
    const dataDir = newDataDir()
    const store = await open(dataDir)
    const changes: StoreChange[] = []
    store.subscribe((c) => changes.push(c))
    expect(store.apply(() => 42)).toBe(42)
    await store.flush()
    expect(changes).toEqual([])
    expect(store.rev()).toBe(0)
    expect(readdirSync(path.join(dataDir, BACKUPS_DIR))).toHaveLength(1) // the first-start save only
  })

  it('keeps the data as it was when the mutator throws (negative)', async () => {
    const store = await open(newDataDir())
    const before = structuredClone(store.get())
    expect(() =>
      store.apply((d) => {
        d.tasks.push(task('t-half'))
        throw new Error('refused')
      }),
    ).toThrow('refused')
    expect(store.get()).toEqual(before)
  })

  it('saves a burst of changes as one write of the latest data', async () => {
    const dataDir = newDataDir()
    const store = await open(dataDir)
    for (let i = 0; i < 5; i++) store.apply((d) => void d.tasks.push(task(`t-${i}`)))
    expect(readFile(dataDir).tasks).toEqual([])
    await store.flush()
    expect(readFile(dataDir).tasks.map((t) => t.id)).toEqual(['t-0', 't-1', 't-2', 't-3', 't-4'])
    expect(readdirSync(path.join(dataDir, BACKUPS_DIR))).toHaveLength(2)
  })

  it('saves on its own within the 50 ms debounce', async () => {
    const dataDir = newDataDir()
    const store = await open(dataDir)
    store.apply((d) => void d.tasks.push(task('t-later')))
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(readFile(dataDir).tasks.map((t) => t.id)).toEqual(['t-later'])
  })
})

describe('reload during a save (CR02.02-03)', () => {
  it('saves the reloaded data again after a save that was already writing', async () => {
    const saved: StoreData[] = []
    let release = () => {}
    let reload: (store: StoreData) => void = () => {}
    const backend: StoreBackend = {
      load: async () => emptyStore(),
      save: (store) => {
        saved.push(structuredClone(store))
        return new Promise<void>((resolve) => (release = resolve))
      },
      watch: (onChange) => ((reload = onChange), () => undefined),
    }
    const store = await openStore(backend)
    opened.push(store)
    store.apply((d) => void d.tasks.push(task('t-mine')))
    await new Promise((resolve) => setTimeout(resolve, 80)) // the save is now writing
    expect(saved).toHaveLength(1)

    reload({ ...emptyStore(), projects: [project('p-hand')] })
    release()
    await new Promise((resolve) => setTimeout(resolve, 80))
    release()
    await store.flush()

    expect(saved).toHaveLength(2)
    expect(saved[1].projects.map((p) => p.id)).toEqual(['p-hand'])
    expect(saved[1].tasks).toEqual([])
  })

  it('does not save a reload when no save is writing (negative)', async () => {
    let saves = 0
    let reload: (store: StoreData) => void = () => {}
    const backend: StoreBackend = {
      load: async () => emptyStore(),
      save: async () => void saves++,
      watch: (onChange) => ((reload = onChange), () => undefined),
    }
    const store = await openStore(backend)
    opened.push(store)
    reload({ ...emptyStore(), projects: [project('p-hand')] })
    await new Promise((resolve) => setTimeout(resolve, 100))
    await store.flush()
    expect(saves).toBe(0)
  })
})
