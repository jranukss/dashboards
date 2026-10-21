import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { BACKUPS_DIR, fileBackend } from './backend.ts'
import { KEEP_LAST, backupName, backupsToDelete, writeBackup } from './backups.ts'
import { emptyStore } from './store.ts'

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
