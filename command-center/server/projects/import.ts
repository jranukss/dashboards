/**
 * Automatic project import (R-PROJ-1, R-PROJ-2, R-PROJ-3): every folder Claude has worked in becomes
 * a project, unless it is temporary or the home folder, no longer exists, was deleted before, or a
 * project already uses it. The folders come from the `cwd` near the start of each CLI transcript and
 * from the desktop app's session records. Ported from the POC's `claudeProjects`.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { listDesktopRecords } from '../claude/desktop.ts'
import { notProjectKind, resolveFolder, sameFolder } from '../host/folders.ts'
import { readHead } from '../host/files.ts'
import { logServer } from '../host/log.ts'
import { errorReason } from '../host/paths.ts'
import type { Store } from '../store/store.ts'
import { runCommand } from '../store/commands/index.ts'

/** Same signature and result as `notProjectKind`; production passes that one, tests a fake. */
export type Classify = (folder: string, excluded: readonly string[]) => 'home' | 'temp' | undefined

/** How often the job looks again. */
export const IMPORT_INTERVAL_MS = 2 * 60_000
/** A transcript's `cwd` is in its first lines. */
const HEAD_BYTES = 32 * 1024

export interface ImporterOptions {
  /** Claude CLI's home, which holds `projects/`. */
  claudeHome: string
  /** The desktop app's data folder (holds `claude-code-sessions/`); empty when it is not installed. */
  desktopDir?: string
  dataDir: string
  store: Store
  classify?: Classify
  intervalMs?: number
}

/** A folder Claude has worked in, in canonical form. */
export interface WorkedFolder {
  folder: string
  name: string
  lastActivityAt: number
}

export interface Importer {
  /** Imports once. Never rejects; problems go to the server log. */
  run(): Promise<void>
  /** Folders Claude worked in that exist, no project uses and the classifier accepts, newest first. */
  suggestions(): Promise<WorkedFolder[]>
  /** The reason a resolved folder can't be a project, or undefined. */
  notProject(folder: string): Promise<'home' | 'temp' | undefined>
  /** Runs now and then every `intervalMs`. */
  start(): void
  /** Stops the timer and waits for a scan in flight, so the store can close after it. */
  stop(): Promise<void>
}

interface HeadCache {
  mtimeMs: number
  /** A promise, so a scan that starts while another is still reading the file waits for it. */
  cwd: Promise<string | undefined>
}

export function createImporter({ claudeHome, desktopDir, dataDir, store, classify = notProjectKind, intervalMs = IMPORT_INTERVAL_MS }: ImporterOptions): Importer {
  const heads = new Map<string, HeadCache>()
  /** The app's own folders for general tasks and notebooks: Claude works there, but they are not projects. */
  const excluded = [path.join(dataDir, 'conversations'), path.join(dataDir, 'notebooks')]
  const log = (job: string, message: string) => logServer(dataDir, job, message)

  async function excludedFolders(): Promise<string[]> {
    const resolved = await Promise.all(excluded.map((folder) => resolveFolder(folder)))
    return [...excluded, ...resolved.flatMap((r) => (r.ok ? [r.path] : []))]
  }

  /** The `cwd` of a transcript. A first line that is not JSON throws, without quoting it. */
  async function headCwd(file: string): Promise<string | undefined> {
    const lines = await readHead(file, HEAD_BYTES)
    if (!lines.length) return undefined
    try {
      JSON.parse(lines[0]!)
    } catch {
      throw new Error('the first line is not JSON')
    }
    for (const line of lines) {
      try {
        const { cwd } = JSON.parse(line) as { cwd?: unknown }
        if (typeof cwd === 'string' && cwd) return cwd
      } catch {
        // A line after the first that does not parse says nothing about the folder.
      }
    }
  }

  /** Each folder named by a transcript or desktop record, as written, with its last activity. */
  async function cwds(job: string): Promise<Map<string, number>> {
    const found = new Map<string, number>()
    const add = (cwd: string, at: number) => found.set(cwd, Math.max(found.get(cwd) ?? 0, at))
    const seen = new Set<string>()
    const root = path.join(claudeHome, 'projects')
    for (const dir of await fs.readdir(root).catch(() => [] as string[])) {
      const names = (await fs.readdir(path.join(root, dir)).catch(() => [] as string[])).filter((name) => name.endsWith('.jsonl'))
      // A folder's transcripts are checked together: the second scan is 2,000 stats.
      await Promise.all(
        names.map(async (name) => {
          const file = path.join(root, dir, name)
          seen.add(file)
          try {
            const { mtimeMs } = await fs.stat(file)
            let cached = heads.get(file)
            if (cached?.mtimeMs !== mtimeMs) {
              // A transcript that can't be read is logged once, not on every run, and counts as having no folder.
              const cwd = headCwd(file).catch((error) => log(job, `Could not read transcript ${file}: ${errorReason(error)}`).then(() => undefined))
              cached = { mtimeMs, cwd }
              heads.set(file, cached)
            }
            const cwd = await cached.cwd
            if (cwd) add(cwd, mtimeMs)
          } catch (error) {
            await log(job, `Could not read transcript ${file}: ${errorReason(error)}`)
          }
        }),
      )
    }
    for (const file of heads.keys()) if (!seen.has(file)) heads.delete(file)
    if (desktopDir) {
      try {
        for (const record of await listDesktopRecords(desktopDir)) if (record.cwd) add(record.cwd, record.lastActivityAt ?? record.createdAt ?? 0)
      } catch (error) {
        await log(job, `Could not read the desktop session records in ${desktopDir}: ${errorReason(error)}`)
      }
    }
    return found
  }

  /** The folders Claude worked in that exist, in canonical form, where 8.3 and case variants count once. */
  async function workedFolders(job: string): Promise<WorkedFolder[]> {
    const folders: WorkedFolder[] = []
    for (const [cwd, at] of await cwds(job)) {
      try {
        const resolved = await resolveFolder(cwd)
        if (!resolved.ok) continue
        const same = folders.find((f) => sameFolder(f.folder, resolved.path))
        if (same) same.lastActivityAt = Math.max(same.lastActivityAt, at)
        else folders.push({ folder: resolved.path, name: path.basename(resolved.path), lastActivityAt: at })
      } catch (error) {
        await log(job, `Could not check folder ${cwd}: ${errorReason(error)}`)
      }
    }
    return folders
  }

  const usedByProject = (folder: string) => store.get().projects.some((p) => sameFolder(p.folder, folder))

  const gone = (folder: string) => {
    const { deletedFolders, pendingDeletes } = store.get()
    return deletedFolders.some((f) => sameFolder(f, folder)) || pendingDeletes.some((d) => d.project && sameFolder(d.project.folder, folder))
  }

  let running: Promise<void> | undefined
  let timer: ReturnType<typeof setInterval> | undefined

  async function scan() {
    const skip = await excludedFolders()
    for (const { folder } of await workedFolders('import')) {
      try {
        if (usedByProject(folder) || gone(folder) || classify(folder, skip)) continue
        const outcome = runCommand(store, { type: 'project.create', payload: { folder } })
        if (outcome.status !== 200) await log('import', `Could not create a project for ${folder}: ${'error' in outcome.body ? outcome.body.error : 'the data changed'}`)
      } catch (error) {
        await log('import', `Could not import folder ${folder}: ${errorReason(error)}`)
      }
    }
  }

  const importer: Importer = {
    run() {
      running ??= scan()
        .catch((error) => log('import', `The import stopped: ${errorReason(error)}`))
        .finally(() => (running = undefined))
      return running
    },
    async suggestions() {
      const skip = await excludedFolders()
      const out: WorkedFolder[] = []
      for (const worked of await workedFolders('suggestions')) {
        try {
          if (!usedByProject(worked.folder) && !classify(worked.folder, skip)) out.push(worked)
        } catch (error) {
          await log('suggestions', `Could not check folder ${worked.folder}: ${errorReason(error)}`)
        }
      }
      return out.sort((a, b) => b.lastActivityAt - a.lastActivityAt)
    },
    async notProject(folder) {
      return classify(folder, await excludedFolders())
    },
    start() {
      if (timer) return
      void importer.run()
      timer = setInterval(() => void importer.run(), intervalMs)
      timer.unref()
    },
    async stop() {
      clearInterval(timer)
      timer = undefined
      await running
    },
  }
  return importer
}
