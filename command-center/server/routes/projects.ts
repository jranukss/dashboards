/**
 * The project routes. `GET /api/projects/:id/claude-md` says whether the project's folder is still on this
 * machine and holds a CLAUDE.md, and gives its text, line ending and mtime (R-OS-11, R-PROJ-6).
 * `PUT` creates the file and never replaces one; with `expectMtime` it overwrites the file when it has not changed
 * on disk since it was read (T05.03, T05.05). `GET /api/projects/:id/running-sessions` counts the Claude sessions that
 * archiving or deleting the project would stop (T15.08). Nothing here runs git.
 */
import type { ServerResponse } from 'node:http'
import { runningSessions } from '../../shared/sessions.ts'
import { resolveFolder } from '../host/folders.ts'
import { open } from '../host/opener.ts'
import type { HostEnv } from '../host/paths.ts'
import type { Route } from '../http/router.ts'
import { send } from '../http/router.ts'
import { CLAUDE_MD_MAX_BYTES, createClaudeMd, hasClaudeMd, overwriteClaudeMd, readClaudeMd } from '../projects/claudeMd.ts'
import type { Store } from '../store/store.ts'

const NOT_HERE = { error: 'That project is not here any more.' }

/** What a read error means to Juan. */
function readFailure(error: unknown): string {
  const code = (error as NodeJS.ErrnoException).code
  return code === 'EFBIG' ? 'This CLAUDE.md is over 1 MB, too large to edit here.' : `Couldn't read the file (${code ?? 'unknown error'}).`
}

/** The disk version for a 409, or nothing when it can't be read either. */
async function onDisk(folder: string): Promise<{ diskText: string; mtime: number } | undefined> {
  try {
    const { text, mtime } = await readClaudeMd(folder)
    return { diskText: text, mtime }
  } catch {
    return undefined
  }
}

/**
 * `POST /api/open {target: 'folder', projectId}` (R-OS-23): shows the project's folder in the file manager. Only the
 * canonical folder of a project in the store is ever passed to the opener, never a path the page sends.
 */
export async function openProjectFolder(opened: Promise<Store>, res: ServerResponse, projectId: unknown, host: HostEnv): Promise<ServerResponse | undefined> {
  const project = typeof projectId === 'string' ? (await opened).get().projects.find((p) => p.id === projectId) : undefined
  if (!project) return send(res, 404, NOT_HERE)
  const folder = await resolveFolder(project.folder)
  if (!folder.ok) return send(res, 422, { error: "The project's folder can't be used.", reason: folder.reason })
  const result = await open(folder.path, { host })
  if (!result.ok) return send(res, 500, { error: result.reason })
  return send(res, 200, { ok: true })
}

export function projectRoutes(opened: Promise<Store>): Route[] {
  return [
    {
      method: 'GET',
      path: '/api/projects/:id/running-sessions',
      handler: async ({ res, params }) => {
        const { projects, sessions, tasks } = (await opened).get()
        if (!projects.some((p) => p.id === params.id)) return send(res, 404, NOT_HERE)
        return send(res, 200, { count: runningSessions(sessions, tasks, params.id!).length })
      },
    },

    {
      method: 'GET',
      path: '/api/projects/:id/claude-md',
      handler: async ({ res, params }) => {
        const project = (await opened).get().projects.find((p) => p.id === params.id)
        if (!project) return send(res, 404, NOT_HERE)
        const folder = await resolveFolder(project.folder)
        if (!folder.ok) return send(res, 200, { exists: false, folderMissing: true })
        if (!(await hasClaudeMd(folder.path))) return send(res, 200, { exists: false, folderMissing: false })
        try {
          return send(res, 200, { exists: true, folderMissing: false, ...(await readClaudeMd(folder.path)) })
        } catch (error) {
          return send(res, 200, { exists: true, folderMissing: false, readError: readFailure(error) })
        }
      },
    },

    {
      method: 'PUT',
      path: '/api/projects/:id/claude-md',
      handler: async ({ res, params, body }) => {
        const { text, expectMtime } = (body ?? {}) as { text?: unknown; expectMtime?: unknown }
        if (typeof text !== 'string' || Buffer.byteLength(text, 'utf8') > CLAUDE_MD_MAX_BYTES) return send(res, 400, { error: 'The instructions must be text of up to 1 MB.' })
        if (expectMtime !== undefined && (typeof expectMtime !== 'number' || !Number.isFinite(expectMtime))) return send(res, 400, { error: 'expectMtime must be a number.' })
        const project = (await opened).get().projects.find((p) => p.id === params.id)
        if (!project) return send(res, 404, NOT_HERE)
        const folder = await resolveFolder(project.folder)
        if (!folder.ok) return send(res, 422, { error: "The project's folder can't be used.", reason: folder.reason })
        try {
          if (expectMtime === undefined) return send(res, 200, { ok: true, mtime: await createClaudeMd(folder.path, text) })
          const saved = await overwriteClaudeMd(folder.path, text, expectMtime)
          if (saved.ok) return send(res, 200, saved)
          return send(res, 409, { error: 'CLAUDE.md changed on disk.', diskText: saved.disk.text, mtime: saved.disk.mtime })
        } catch (error) {
          const code = (error as NodeJS.ErrnoException).code
          if (code === 'EEXIST') return send(res, 409, { error: 'The folder already has a CLAUDE.md.', ...(await onDisk(folder.path)) })
          return send(res, 500, { error: `Couldn't write the file (${code ?? 'unknown error'}).` })
        }
      },
    },
  ]
}
