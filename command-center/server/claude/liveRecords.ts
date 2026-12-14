/**
 * Claude Code's live-session records, `<home>/sessions/<pid>.json` (R-OS-1, R-OS-40), read from every Claude home
 * (R-ACC-6): System default's and each account's, which keep their own. A file outlives its process, so an entry is
 * live only when its pid exists. A home that is not made yet has no records; a file that does not parse is skipped.
 */
import { realpathSync } from 'node:fs'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { isAlive } from '../host/processes.ts'

export interface LiveRecord {
  pid: number
  /** The Claude home the record was found in. */
  home: string
  /** Claude's own id for the session, when the record names it. */
  sessionId?: string
  /** `busy` or `idle` as Claude wrote it, when the record says. */
  status?: string
}

const FILE = /^(\d{1,10})\.json$/
const text = (v: unknown) => (typeof v === 'string' && v ? v : undefined)

/** The live records of `homes`, each home's `sessions/` once even when two paths reach it, in the order of the homes. */
export async function readLiveRecords(homes: readonly string[], alive: (pid: number) => boolean = isAlive): Promise<LiveRecord[]> {
  const found: LiveRecord[] = []
  const seen = new Set<string>()
  for (const home of homes) {
    const dir = path.join(home, 'sessions')
    let key: string
    try {
      key = realpathSync.native(dir)
    } catch {
      continue
    }
    if (process.platform === 'win32') key = key.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    for (const name of await readdir(dir).catch(() => [] as string[])) {
      const pid = FILE.exec(name)?.[1]
      if (!pid || !alive(Number(pid))) continue
      try {
        const body = JSON.parse(await readFile(path.join(dir, name), 'utf8')) as Record<string, unknown>
        found.push({ pid: Number(pid), home, ...(text(body.sessionId) && { sessionId: text(body.sessionId)! }), ...(text(body.status) && { status: text(body.status)! }) })
      } catch {
        continue
      }
    }
  }
  return found
}
