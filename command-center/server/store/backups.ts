/**
 * Rolling backups of the store (R-DATA-7, ADR-002): every save is copied to
 * `data/backups/cc-store-<local timestamp>.json`, keeping the last 10 plus the newest of each of the
 * last 7 days. Only our own `cc-store-*.json` files are ever pruned; anything else in the folder
 * (the Claude settings backups of R-DATA-2) is left alone.
 */
import { existsSync, promises as fs } from 'node:fs'
import path from 'node:path'
import { isoDate } from '../../shared/dates.ts'
import { writeFileAtomic } from '../host/files.ts'

export const KEEP_LAST = 10
export const KEEP_DAYS = 7

const NAME = /^cc-store-(\d{4}-\d{2}-\d{2})T(\d{2}-\d{2}-\d{2}-\d{3})(?:-(\d+))?\.json$/

const pad = (n: number, width = 2) => String(n).padStart(width, '0')

/** `cc-store-2026-10-20T14-05-09-031.json`, in local time; `-<n>` is added when the name is taken. */
export function backupName(at: Date, n = 0): string {
  const time = `${pad(at.getHours())}-${pad(at.getMinutes())}-${pad(at.getSeconds())}-${pad(at.getMilliseconds(), 3)}`
  return `cc-store-${isoDate(at)}T${time}${n ? `-${n}` : ''}.json`
}

/** Writes `text` as a new backup and returns its path. */
export async function writeBackup(dir: string, text: string, at: Date): Promise<string> {
  await fs.mkdir(dir, { recursive: true })
  let n = 0
  while (existsSync(path.join(dir, backupName(at, n)))) n++
  const file = path.join(dir, backupName(at, n))
  await writeFileAtomic(file, text)
  return file
}

/** Our own backups among `names`, newest first. */
function listBackups(names: readonly string[]) {
  return names
    .map((name) => ({ name, match: NAME.exec(name) }))
    .filter((b): b is { name: string; match: RegExpExecArray } => !!b.match)
    .map(({ name, match }) => ({ name, day: match[1], key: `${match[1]}T${match[2]}-${pad(Number(match[3] ?? 0), 6)}` }))
    .sort((a, b) => (a.key < b.key ? 1 : a.key > b.key ? -1 : 0))
}

/** The names of our backups in `dir`, newest first. */
export async function newestBackups(dir: string): Promise<string[]> {
  return listBackups(await fs.readdir(dir).catch(() => [] as string[])).map((b) => b.name)
}

/** The backups among `names` that fall outside the retention rule, given today is `now`. */
export function backupsToDelete(names: readonly string[], now: Date): string[] {
  const backups = listBackups(names)
  const keep = new Set(backups.slice(0, KEEP_LAST).map((b) => b.name))
  for (let i = 0; i < KEEP_DAYS; i++) {
    const day = isoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i))
    const newest = backups.find((b) => b.day === day)
    if (newest) keep.add(newest.name)
  }
  return backups.filter((b) => !keep.has(b.name)).map((b) => b.name)
}

/** `cc-store.json.<pid>.<n>.tmp` in data/, `cc-store-<time>.json.<pid>.<n>.tmp` in data/backups/ (see `writeFileAtomic`). */
const TEMP_NAME = /^cc-store(?:-[\d\-T]+)?\.json\.\d+\.\d+\.tmp$/
/** A save takes milliseconds; a temp this old was left by a process that was killed mid-save. */
export const STALE_TEMP_MS = 10 * 60 * 1000

/**
 * Deletes our own temp files in `dir` that were last written more than 10 minutes before `now`. A
 * younger one may be a save in flight, and a file dated in the future (the clock moved back) is
 * kept too. Other names are never touched. One that cannot be deleted (Windows holds it open for
 * antivirus or the indexer) is logged and skipped, so the others still go and the call never rejects.
 */
export async function removeStaleTemps(dir: string, now: Date, log: (message: string) => void = console.warn): Promise<void> {
  const names = (await fs.readdir(dir).catch(() => [] as string[])).filter((name) => TEMP_NAME.test(name))
  await Promise.all(
    names.map(async (name) => {
      const file = path.join(dir, name)
      const stat = await fs.stat(file).catch(() => undefined)
      if (!stat?.isFile() || now.getTime() - stat.mtimeMs <= STALE_TEMP_MS) return
      try {
        await fs.rm(file, { force: true })
      } catch (e) {
        log(`stale temp not removed: ${name}: ${(e as NodeJS.ErrnoException).code ?? 'unknown'}`)
      }
    }),
  )
}

/** Applies the retention rule. A backup that cannot be deleted is logged and skipped; the call never rejects for it. */
export async function pruneBackups(dir: string, now: Date, log?: (message: string) => void): Promise<void> {
  await removeStaleTemps(dir, now, log)
  const names = await fs.readdir(dir).catch(() => [] as string[])
  const old = backupsToDelete(names, now)
  const results = await Promise.allSettled(old.map((name) => fs.rm(path.join(dir, name), { force: true })))
  results.forEach((result, i) => {
    if (result.status === 'rejected') (log ?? console.warn)(`backup not removed: ${old[i]}: ${(result.reason as NodeJS.ErrnoException).code ?? 'unknown'}`)
  })
}
