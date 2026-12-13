import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import fsp from 'node:fs/promises'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { BACKUPS_DIR, fileBackend } from './backend.ts'
import { KEEP_LAST, backupName, backupsToDelete, pruneBackups, writeBackup } from './backups.ts'
import { logHost } from '../host/hostLog.ts'
import { logServer } from '../host/log.ts'
import { emptyStore, openStore } from './store.ts'

const root = mkdtempSync(path.join(os.tmpdir(), 'cc-backups-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

/** Local noon `daysAgo` days before Oct 20, 2026, plus `minutes`. */
const at = (daysAgo: number, minutes = 0) => new Date(2026, 9, 20 - daysAgo, 12, minutes)

describe('retention after 15 saves (T02.02 AC 3)', () => {
  it('keeps the last 10 plus the newest of each of the last 7 days, never more', async () => {
    const dataDir = path.join(root, 'spread')
    // Oldest first: one save 9 and 8 days ago, one 6 and 5 days ago, two 3 days ago, one yesterday, 8 today.
    const times = [at(9), at(8), at(6), at(5), at(3, 1), at(3, 2), at(1), ...Array.from({ length: 8 }, (_, i) => at(0, i))]
    expect(times).toHaveLength(15)
    let clock = times[0]
    const backend = fileBackend(dataDir, { now: () => clock })
    for (const [i, time] of times.entries()) {
      clock = time
      await backend.save({ ...emptyStore(), meta: { lastProjectId: `save-${i}` } })
    }

    const names = readdirSync(path.join(dataDir, BACKUPS_DIR)).sort()
    // The last 10 are saves 5 to 14; the days 5 and 6 ago add one each; 8 and 9 days ago are gone.
    expect(names).toEqual([at(6), at(5), at(3, 2), at(1), ...times.slice(7)].map((t) => backupName(t)))
    expect(names).toHaveLength(12)
    expect(names).not.toContain(backupName(at(3, 1)))
    // Each backup holds what that save wrote.
    const newest = JSON.parse(readFileSync(path.join(dataDir, BACKUPS_DIR, names[names.length - 1]), 'utf8'))
    expect(newest.meta.lastProjectId).toBe('save-14')
  })

  it('holds exactly 10 after 15 saves on the same day (negative)', async () => {
    const dataDir = path.join(root, 'same-day')
    let i = 0
    const backend = fileBackend(dataDir, { now: () => at(0, i) })
    for (; i < 15; i++) await backend.save(emptyStore())
    expect(readdirSync(path.join(dataDir, BACKUPS_DIR))).toHaveLength(KEEP_LAST)
  })
})

describe('backupsToDelete', () => {
  it('never touches files that are not store backups', () => {
    const names = ['claude-settings-2026-10-01.json', 'notes.txt', ...Array.from({ length: 12 }, (_, i) => backupName(at(0, i)))]
    expect(backupsToDelete(names, at(0))).toEqual([backupName(at(0, 1)), backupName(at(0, 0))])
  })

  it('orders two backups from the same millisecond by their suffix', () => {
    const names = [...Array.from({ length: 9 }, (_, i) => backupName(at(0, i + 1))), backupName(at(0), 1), backupName(at(0))]
    expect(backupsToDelete(names, at(0))).toEqual([backupName(at(0))])
  })
})

describe('writeBackup', () => {
  it('adds a suffix instead of overwriting a backup from the same millisecond', async () => {
    const dir = path.join(root, 'collide')
    mkdirSync(dir)
    writeFileSync(path.join(dir, backupName(at(0))), 'first')
    const second = await writeBackup(dir, 'second', at(0))
    expect(path.basename(second)).toBe(backupName(at(0), 1))
    expect(readFileSync(path.join(dir, backupName(at(0))), 'utf8')).toBe('first')
  })
})

describe('removeStaleTemps (T02.10 AC 4, 5)', () => {
  const now = new Date(2026, 9, 20, 12, 0)
  const aged = (file: string, minutes: number) => {
    writeFileSync(file, 'x')
    const t = new Date(now.getTime() - minutes * 60_000)
    utimesSync(file, t, t)
  }

  it('are removed at open; fresh ones and foreign names are kept', async () => {
    const dataDir = path.join(root, 'temps')
    const backups = path.join(dataDir, BACKUPS_DIR)
    mkdirSync(backups, { recursive: true })
    const stale = [1, 2, 3].map((n) => path.join(dataDir, `cc-store.json.${1000 + n}.${n}.tmp`))
    for (let n = 0; n < 12; n++) stale.push(path.join(backups, `${backupName(at(0, n))}.4321.${n + 1}.tmp`))
    stale.forEach((f) => aged(f, 60))
    const keep = [path.join(dataDir, 'cc-store.json.77.1.tmp'), path.join(dataDir, 'notes.tmp'), path.join(backups, 'cc-store-other.tmp'), path.join(backups, `${backupName(at(0, 30))}.9.9.tmp`)]
    aged(keep[0], 9)
    aged(keep[1], 600)
    aged(keep[2], 600)
    aged(keep[3], -90) // dated in the future: the clock moved back
    writeFileSync(path.join(dataDir, 'cc-store.json'), JSON.stringify(emptyStore()))
    writeFileSync(path.join(backups, backupName(at(0))), JSON.stringify(emptyStore()))
    const before = readdirSync(dataDir).sort()

    await fileBackend(dataDir, { now: () => now }).load()

    for (const f of stale) expect(existsSync(f), f).toBe(false)
    for (const f of keep) expect(existsSync(f), f).toBe(true)
    expect(existsSync(path.join(dataDir, 'cc-store.json'))).toBe(true)
    expect(existsSync(path.join(backups, backupName(at(0))))).toBe(true)
    expect(before).toContain(BACKUPS_DIR)
  })

  it('pruneBackups removes them too', async () => {
    const dir = path.join(root, 'prune-temps')
    mkdirSync(dir)
    const old = path.join(dir, `${backupName(at(0))}.5.1.tmp`)
    aged(old, 11)
    await pruneBackups(dir, now)
    expect(existsSync(old)).toBe(false)
  })

  describe('one that cannot be deleted (T02.12)', () => {
    afterEach(() => vi.restoreAllMocks())

    const setup = (name: string) => {
      const dir = path.join(root, name)
      mkdirSync(dir)
      const temps = [1, 2, 3].map((n) => path.join(dir, `${backupName(at(0))}.77.${n}.tmp`))
      temps.forEach((f) => aged(f, 60))
      // 12 backups on one old day: the newest 10 are kept, the oldest 2 fall outside the rule.
      const old = Array.from({ length: 12 }, (_, i) => backupName(at(20, i)))
      old.forEach((n) => writeFileSync(path.join(dir, n), '{}'))
      return { dir, temps, old }
    }
    const failOn = (locked: string) => {
      const real = fsp.rm.bind(fsp)
      return vi.spyOn(fsp, 'rm').mockImplementation(async (f, o) => {
        if (f === locked) throw Object.assign(new Error('operation not permitted'), { code: 'EPERM' })
        return real(f, o)
      })
    }

    it('a temp that cannot be deleted does not stop pruning', async () => {
      const { dir, temps, old } = setup('locked')
      failOn(temps[1])
      const log = vi.fn()

      await expect(pruneBackups(dir, now, log)).resolves.toBeUndefined()

      expect(existsSync(temps[0])).toBe(false)
      expect(existsSync(temps[1])).toBe(true)
      expect(existsSync(temps[2])).toBe(false)
      expect(old.filter((n) => existsSync(path.join(dir, n)))).toEqual(old.slice(2))
      expect(log).toHaveBeenCalledTimes(1)
      expect(log).toHaveBeenCalledWith(`stale temp not removed: ${path.basename(temps[1])}: EPERM`)
    })

    it('an undeletable backup does not stop the prune (T02.11 AC 6)', async () => {
      const dir = path.join(root, 'locked-backup')
      mkdirSync(dir)
      const old = Array.from({ length: 15 }, (_, i) => backupName(at(20, i)))
      old.forEach((n) => writeFileSync(path.join(dir, n), '{}'))
      failOn(path.join(dir, old[1]))
      const log = vi.fn()

      await expect(pruneBackups(dir, now, log)).resolves.toBeUndefined()

      expect(old.filter((n) => existsSync(path.join(dir, n)))).toEqual([old[1], ...old.slice(5)])
      expect(log).toHaveBeenCalledTimes(1)
      expect(log).toHaveBeenCalledWith(`backup not removed: ${old[1]}: EPERM`)
    })

    it('the leftover is removed on the next prune once it can be', async () => {
      const { dir, temps } = setup('unlocked')
      failOn(temps[1])
      await pruneBackups(dir, now, vi.fn())
      vi.restoreAllMocks()

      const log = vi.fn()
      await pruneBackups(dir, now, log)

      expect(existsSync(temps[1])).toBe(false)
      expect(log).not.toHaveBeenCalled()
    })
  })
})

describe('the pre-import backup (T14.04 AC 8)', () => {
  it('rotation keeps the pre-import backup, however many saves follow', async () => {
    const dataDir = path.join(root, 'pre-import')
    const name = 'cc-store-v4-before-v2-import.json'
    mkdirSync(path.join(dataDir, BACKUPS_DIR), { recursive: true })
    writeFileSync(path.join(dataDir, BACKUPS_DIR, name), '{"schemaVersion":4}')
    let clock = at(40)
    const backend = fileBackend(dataDir, { now: () => clock })
    for (let i = 0; i < 30; i++) {
      clock = at(40 - i)
      await backend.save({ ...emptyStore(), meta: { lastProjectId: `save-${i}` } })
    }
    const names = readdirSync(path.join(dataDir, BACKUPS_DIR))
    expect(names).toContain(name)
    expect(names.filter((n) => n !== name).length).toBeLessThan(30)
    expect(readFileSync(path.join(dataDir, BACKUPS_DIR, name), 'utf8')).toBe('{"schemaVersion":4}')
  })
})

describe('account logins stay out of everything the app writes (T21.01 AC 8)', () => {
  const SENTINEL = 'CC-SECRET-SENTINEL'
  const fixtures = path.join(import.meta.dirname, '../../tests/fixtures')

  /** Every file under `dir`, skipping `skip` (the account homes themselves, which are where the logins live). */
  function filesUnder(dir: string, skip: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const file = path.join(dir, e.name)
      return file === skip ? [] : e.isDirectory() ? filesUnder(file, skip) : [file]
    })
  }

  it('no credential sentinel in backups, logs, the store or the v1 import copy', async () => {
    const base = path.join(root, 'sentinel')
    const dataDir = path.join(base, 'data')
    const v1Dir = path.join(base, 'v1')
    mkdirSync(path.join(v1Dir, 'conversations'), { recursive: true })
    writeFileSync(path.join(v1Dir, 'cc-store.json'), readFileSync(path.join(fixtures, 'migrations/store-v4.json')))
    // The logins sit in the data folder and, as a worse case, in the v1 folder too.
    for (const dir of [dataDir, v1Dir]) cpSync(path.join(fixtures, 'claude-accounts'), path.join(dir, 'claude-accounts'), { recursive: true })
    const homes = path.join(dataDir, 'claude-accounts')
    expect(readFileSync(path.join(homes, 'acc-work0001', 'home', '.credentials.json'), 'utf8')).toContain(SENTINEL)

    const store = await openStore(fileBackend(dataDir, { v1Dir, log: () => undefined }))
    store.apply((draft) => {
      draft.meta.lastProjectId = 'saved-once'
    })
    await store.close()
    await logHost(dataDir, 'helper started: version 0, pid 1, port 2')
    await logServer(dataDir, 'test', 'a job ran')

    const written = filesUnder(dataDir, homes)
    expect(written.map((f) => path.relative(dataDir, f).split(path.sep)[0]).sort()).toEqual(expect.arrayContaining(['backups', 'cc-store.json', 'logs']))
    for (const file of written) expect(readFileSync(file, 'utf8'), path.relative(dataDir, file)).not.toContain(SENTINEL)
  })
})
