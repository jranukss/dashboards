import { mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PROJECT_COLORS } from '../../shared/projects.ts'
import { tempFolder } from '../../tests/fixtures/sandbox.ts'
import { isWithin, sameFolder } from '../host/folders.ts'
import * as folders from '../host/folders.ts'
import { SERVER_LOG_NAME } from '../host/log.ts'
import { fileBackend } from '../store/backend.ts'
import { runCommand } from '../store/commands/index.ts'
import { openStore } from '../store/store.ts'
import type { Store } from '../store/store.ts'
import { createImporter } from './import.ts'
import type { Classify } from './import.ts'

let root = ''
let claudeHome = ''
let desktopDir = ''
let dataDir = ''
let work = ''
let store: Store
/** Folders the fake classifier rejects: a home, a Temp, an AppData and a scratchpad, none of them the real ones. */
let fake: { home: string; temp: string; appData: string; scratch: string }

beforeEach(async () => {
  root = tempFolder('cc-import-')
  claudeHome = path.join(root, 'claude')
  desktopDir = path.join(root, 'desktop')
  dataDir = path.join(root, 'data')
  work = path.join(root, 'work')
  fake = { home: path.join(root, 'home'), temp: path.join(root, 'faketemp'), appData: path.join(root, 'AppData', 'Local'), scratch: path.join(root, 'scratchpad') }
  for (const dir of [work, ...Object.values(fake)]) mkdirSync(dir, { recursive: true })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  store = await openStore(fileBackend(dataDir))
})
afterEach(async () => {
  await store.close()
  vi.restoreAllMocks()
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

const classify: Classify = (folder, excluded) => {
  if (sameFolder(folder, fake.home)) return 'home'
  if ([fake.temp, fake.appData, fake.scratch, ...excluded].some((x) => isWithin(folder, x))) return 'temp'
}

const importer = (options: { classify?: Classify | null } = {}) =>
  createImporter({ claudeHome, desktopDir, dataDir, store, classify: options.classify === null ? undefined : (options.classify ?? classify) })

const folder = (...parts: string[]) => {
  const dir = path.join(work, ...parts)
  mkdirSync(dir, { recursive: true })
  return dir
}

let count = 0
/** A transcript in an encoded project folder of the temp Claude home, as Claude writes it: a mode line, then entries with the `cwd`. */
function transcript(cwd: string, { mtime, first }: { mtime?: number; first?: string } = {}) {
  const id = `session-${++count}`
  const dir = path.join(claudeHome, 'projects', cwd.replace(/[^a-z0-9]/gi, '-'))
  mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `${id}.jsonl`)
  const lines = [first ?? JSON.stringify({ type: 'permission-mode', sessionId: id }), JSON.stringify({ type: 'user', cwd, sessionId: id, message: { role: 'user', content: 'hello' } })]
  writeFileSync(file, lines.join('\n') + '\n')
  if (mtime) utimesSync(file, mtime / 1000, mtime / 1000)
  return file
}

const projects = () => store.get().projects
const serverLog = () => {
  try {
    return readFileSync(path.join(dataDir, 'logs', SERVER_LOG_NAME), 'utf8')
  } catch {
    return ''
  }
}

describe('the project import', () => {
  it('T05.01 creates a project named after a new folder, with the least-used colour (AC 1)', async () => {
    runCommand(store, { type: 'project.create', payload: { folder: folder('Existing'), color: PROJECT_COLORS[0] } })
    transcript(folder('Command Center'))
    await importer().run()
    expect(projects().map((p) => p.name)).toEqual(['Existing', 'Command Center'])
    expect(projects()[1]).toMatchObject({ folder: folder('Command Center'), color: PROJECT_COLORS[1] })
  })

  it('T05.01 reads the folder from the desktop app records too, and from a later line than the first', async () => {
    const recordsDir = path.join(desktopDir, 'claude-code-sessions', 'account', 'org')
    mkdirSync(recordsDir, { recursive: true })
    writeFileSync(path.join(recordsDir, 'local_0e1f2a3b-0000-4000-8000-000000000001.json'), JSON.stringify({ sessionId: 'local_0e1f2a3b-0000-4000-8000-000000000001', cwd: folder('From Desktop'), createdAt: 5 }))
    transcript(folder('From Transcript'))
    await importer().run()
    expect(projects().map((p) => p.name).sort()).toEqual(['From Desktop', 'From Transcript'])
  })

  it('T05.01 skips folders the classifier rejects (AC 2)', async () => {
    for (const dir of [fake.home, fake.temp, path.join(fake.temp, 'run-1'), fake.appData, path.join(fake.scratch, 'a'), path.join(dataDir, 'conversations')]) {
      mkdirSync(dir, { recursive: true })
      transcript(dir)
    }
    await importer().run()
    expect(projects()).toEqual([])
  })

  it('T05.09 a transcript in the data folder, in any spelling, makes no project (AC 5)', async () => {
    const link = path.join(root, 'data-link')
    mkdirSync(dataDir, { recursive: true })
    symlinkSync(dataDir, link, 'junction')
    for (const dir of [dataDir, link, path.join(dataDir, 'backups')]) transcript(dir)
    await importer().run()
    expect(projects()).toEqual([])
  })

  it('T05.01 uses notProjectKind when no classifier is passed (AC 2)', async () => {
    const spy = vi.spyOn(folders, 'notProjectKind')
    transcript(folder('Real Work'))
    await importer({ classify: null }).run()
    // The sandbox is under the OS temp folder, which the real classifier refuses.
    expect(spy).toHaveBeenCalled()
    expect(projects()).toEqual([])
  })

  it('T05.01 does not re-create a deleted project (AC 3)', async () => {
    transcript(folder('Doomed'))
    const job = importer()
    await job.run()
    const [created] = projects()
    const deleted = runCommand(store, { type: 'project.delete', payload: { id: created!.id }, expect: { rev: created!.rev } })
    const pendingId = (deleted.body as { pendingDeleteId: string }).pendingDeleteId
    // While the Undo toast shows, the folder stays out as well.
    await job.run()
    expect(projects()).toEqual([])
    runCommand(store, { type: 'pendingDelete.finalize', payload: { id: pendingId } })
    transcript(folder('Doomed'))
    await job.run()
    expect(projects()).toEqual([])
  })

  it('T05.01 skips a folder that no longer exists (AC 4)', async () => {
    transcript(path.join(work, 'Deleted Folder'))
    transcript(folder('Still Here'))
    await importer().run()
    expect(projects().map((p) => p.name)).toEqual(['Still Here'])
  })

  it('T05.01 counts case and 8.3 variants of a folder once (AC 5)', async () => {
    const dir = folder('Mixed Case Project')
    // On Windows the OS temp folder can be named by its 8.3 short form (C:\Users\JUANRA~1\...).
    const short = dir.replace(realpathSync.native(os.tmpdir()), os.tmpdir())
    for (const variant of [dir, dir.toUpperCase(), short]) transcript(variant)
    await importer().run()
    expect(projects()).toHaveLength(1)
  })

  it('T05.01 imports a folder with a space in its name once per folder, not per session', async () => {
    const dir = folder('My Notes App')
    transcript(dir)
    transcript(dir)
    await importer().run()
    expect(projects().map((p) => p.name)).toEqual(['My Notes App'])
  })

  it('T05.01 logs an unreadable transcript without its text, and imports the rest (AC 7)', async () => {
    const bad = transcript(folder('Never'), { first: 'SECRET transcript text, not JSON' })
    transcript(folder('Fine'))
    const job = importer()
    await job.run()
    expect(projects().map((p) => p.name)).toEqual(['Fine'])
    const lines = serverLog().trimEnd().split('\n')
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatch(/\[import\]/)
    expect(lines[0]).toContain(bad)
    expect(serverLog()).not.toContain('SECRET')
    // Unchanged, the transcript is not read (or logged) again.
    await job.run()
    expect(serverLog().trimEnd().split('\n')).toHaveLength(1)
  })

  it('T05.01 logs a transcript that can not be opened', async () => {
    const dir = path.join(claudeHome, 'projects', 'enc')
    mkdirSync(path.join(dir, 'broken.jsonl'), { recursive: true })
    transcript(folder('Fine'))
    await importer().run()
    expect(projects().map((p) => p.name)).toEqual(['Fine'])
    expect(serverLog()).toMatch(/\[import\].*broken\.jsonl/)
  })

  it('T05.01 logs a folder check that throws, and imports the others (AC 7)', async () => {
    transcript(folder('Throws'))
    transcript(folder('Fine'))
    const picky: Classify = (dir, excluded) => {
      if (dir.endsWith('Throws')) throw new Error('boom')
      return classify(dir, excluded)
    }
    await importer({ classify: picky }).run()
    expect(projects().map((p) => p.name)).toEqual(['Fine'])
    expect(serverLog()).toMatch(/\[import\] Could not import folder .*Throws: boom/)
  })

  it('T05.01 lists suggestions newest first, without used or rejected folders', async () => {
    transcript(folder('Old'), { mtime: Date.now() - 3_000_000 })
    transcript(folder('New'), { mtime: Date.now() - 1_000_000 })
    transcript(folder('Used'), { mtime: Date.now() })
    transcript(fake.temp)
    runCommand(store, { type: 'project.create', payload: { folder: folder('Used') } })
    expect((await importer().suggestions()).map((s) => s.name)).toEqual(['New', 'Old'])
  })

  it('T05.01 stop waits for a scan in flight, so the store can close after it', async () => {
    transcript(folder('One'))
    transcript(folder('Two'))
    const job = importer()
    void job.run()
    await job.stop()
    expect(projects().map((p) => p.name).sort()).toEqual(['One', 'Two'])
  })
})
