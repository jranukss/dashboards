/**
 * What the Claude desktop app leaves on disk: one record per Code session
 * (`claude-code-sessions/<account>/<org>/local_<uuid>.json`, pairing its own id with the CLI
 * session id; R-CL-10, R-OS-2), and the transcripts it started (`"entrypoint":"claude-desktop"`).
 * Ported from the POC's `desktopRecords` and the transcript scan in `findDesktopSession`.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { readHead } from '../host/files.ts'
import { claudeHome, DESKTOP_SESSIONS } from '../host/paths.ts'
import type { DesktopTranscript } from './linker.ts'

export interface DesktopRecord {
  /** `local_<uuid>`, the desktop app's own id. */
  sessionId: string
  /** The CLI transcript id; absent until the app has started the session. */
  cliSessionId?: string
  cwd?: string
  createdAt?: number
  lastActivityAt?: number
  title?: string
}

/** Records sit at most this many folders below `claude-code-sessions`. */
const MAX_DEPTH = 4
const RECORD_NAME = /^local_[0-9a-f-]{36}\.json$/i
const HEAD_BYTES = 64 * 1024

interface DirCache {
  mtimeMs: number
  folders: string[]
  files: string[]
}
interface FileCache {
  mtimeMs: number
  size: number
  record: DesktopRecord
}
/** The desktop working folder of a transcript (none for a transcript the app did not start), by the file's modified time. */
const cwds = new Map<string, { mtimeMs: number; cwd?: string }>()
const dirs = new Map<string, DirCache>()
const files = new Map<string, FileCache>()

/**
 * Every record under a desktop data folder (the one `desktopData` resolved, classic or MSIX). A
 * folder is listed again only when its modified time changes, and a record is read again only when
 * its own time or size changes, so a 3 s poll does not re-read hundreds of files. A record that does
 * not parse (the app is writing it) keeps its last good version, or is skipped if it has none.
 */
export async function listDesktopRecords(dataDir: string): Promise<DesktopRecord[]> {
  const records: DesktopRecord[] = []
  const walk = async (dir: string, depth: number) => {
    const listing = await listFolder(dir)
    if (!listing) return
    if (depth < MAX_DEPTH) for (const folder of listing.folders) await walk(path.join(dir, folder), depth + 1)
    for (const name of listing.files) {
      const record = await readRecord(path.join(dir, name))
      if (record) records.push(record)
    }
  }
  await walk(path.join(dataDir, DESKTOP_SESSIONS), 0)
  return records
}

async function listFolder(dir: string): Promise<DirCache | undefined> {
  try {
    const { mtimeMs } = await fs.stat(dir)
    const cached = dirs.get(dir)
    if (cached?.mtimeMs === mtimeMs) return cached
    const entries = await fs.readdir(dir, { withFileTypes: true })
    const fresh: DirCache = {
      mtimeMs,
      folders: entries.filter((e) => e.isDirectory()).map((e) => e.name),
      files: entries.filter((e) => e.isFile() && RECORD_NAME.test(e.name)).map((e) => e.name),
    }
    dirs.set(dir, fresh)
    return fresh
  } catch {
    dirs.delete(dir)
  }
}

async function readRecord(file: string): Promise<DesktopRecord | undefined> {
  const cached = files.get(file)
  try {
    const { mtimeMs, size } = await fs.stat(file)
    if (cached?.mtimeMs === mtimeMs && cached.size === size) return cached.record
    const record = toRecord(JSON.parse(await fs.readFile(file, 'utf8')))
    if (!record) return cached?.record
    files.set(file, { mtimeMs, size, record })
    return record
  } catch (error) {
    // Half-written: JSON.parse threw, so keep the last good version. Gone: the next listing drops it.
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') return cached?.record
    files.delete(file)
  }
}

function toRecord(raw: unknown): DesktopRecord | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  if (typeof r.sessionId !== 'string' || !r.sessionId) return undefined
  const text = (v: unknown) => (typeof v === 'string' && v ? v : undefined)
  const time = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
  return { sessionId: r.sessionId, cliSessionId: text(r.cliSessionId), cwd: text(r.cwd), createdAt: time(r.createdAt), lastActivityAt: time(r.lastActivityAt), title: text(r.title) }
}

/**
 * The transcripts the desktop app started that appeared at or after `since` (epoch ms): the linker's
 * fallback when no record shows up. A file's birth is the earlier of its creation and last change,
 * because a copied or restored file can carry a creation time later than its content. A file's
 * folder is read again only when the file changes, so a launch that waits for days costs no reads.
 */
export async function listDesktopTranscripts(since: number, home: string = claudeHome().path): Promise<DesktopTranscript[]> {
  const root = path.join(home, 'projects')
  const found: DesktopTranscript[] = []
  for (const dir of await fs.readdir(root).catch(() => [] as string[])) {
    for (const name of await fs.readdir(path.join(root, dir)).catch(() => [] as string[])) {
      if (!name.endsWith('.jsonl')) continue
      const file = path.join(root, dir, name)
      try {
        const stat = await fs.stat(file)
        const bornAt = Math.min(stat.birthtimeMs, stat.mtimeMs)
        if (bornAt < since) continue
        let known = cwds.get(file)
        if (known?.mtimeMs !== stat.mtimeMs) cwds.set(file, (known = { mtimeMs: stat.mtimeMs, cwd: await desktopCwd(file) }))
        const { cwd } = known
        if (cwd) found.push({ id: name.slice(0, -'.jsonl'.length), cwd, bornAt })
      } catch {
        // Deleted or locked while we looked.
      }
    }
  }
  return found
}

/** The working folder of the first desktop entry near the start of a transcript. */
async function desktopCwd(file: string): Promise<string | undefined> {
  for (const line of await readHead(file, HEAD_BYTES)) {
    if (!line.includes('"entrypoint":"claude-desktop"')) continue
    try {
      const { cwd } = JSON.parse(line) as { cwd?: unknown }
      if (typeof cwd === 'string' && cwd) return cwd
    } catch {
      continue
    }
  }
}
