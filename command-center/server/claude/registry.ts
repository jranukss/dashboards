/**
 * Claude's live registry: `<home>/sessions/<pid>.json`, one entry per running interactive session
 * (R-CL-10, ADR-005). An entry counts only while its process exists, so a file left behind by a
 * crashed session is ignored. Ported from the POC's `liveStatus`.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { claudeHome } from '../host/paths.ts'
import { isAlive } from '../host/processes.ts'

export interface RegistryEntry {
  pid: number
  sessionId: string
  cwd?: string
  /** Claude's own busy/idle flag; anything but `busy` reads as idle. */
  status: 'busy' | 'idle'
}

/** The live sessions in the registry. A file being written, or one that is not an entry, is skipped. */
export async function readRegistry(home: string = claudeHome().path, alive: (pid: number) => boolean = isAlive): Promise<RegistryEntry[]> {
  const dir = path.join(home, 'sessions')
  const entries: RegistryEntry[] = []
  for (const name of await fs.readdir(dir).catch(() => [] as string[])) {
    if (!name.endsWith('.json')) continue
    let raw: unknown
    try {
      raw = JSON.parse(await fs.readFile(path.join(dir, name), 'utf8'))
    } catch {
      continue
    }
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) continue
    const { pid, sessionId, cwd, status } = raw as Record<string, unknown>
    if (typeof pid !== 'number' || typeof sessionId !== 'string' || !sessionId || !alive(pid)) continue
    entries.push({ pid, sessionId, cwd: typeof cwd === 'string' ? cwd : undefined, status: status === 'busy' ? 'busy' : 'idle' })
  }
  return entries
}

/** The live entry for a session id, if it is running now. */
export function liveEntry(entries: readonly RegistryEntry[], sessionId: string): RegistryEntry | undefined {
  return entries.find((e) => e.sessionId === sessionId)
}
