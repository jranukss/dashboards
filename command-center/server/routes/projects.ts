/**
 * The project routes. `GET /api/projects/:id/claude-md` says whether the project's folder is still on this
 * machine and holds a CLAUDE.md (R-OS-11, R-PROJ-6); T05.05 adds the text, line endings and mtime.
 * `PUT` creates the file from the New project dialog's instructions (T05.03) and never replaces one.
 */
import { resolveFolder } from '../host/folders.ts'
import type { Route } from '../http/router.ts'
import { send } from '../http/router.ts'
import { CLAUDE_MD_MAX_BYTES, createClaudeMd, hasClaudeMd } from '../projects/claudeMd.ts'
import type { Store } from '../store/store.ts'

const NOT_HERE = { error: 'That project is not here any more.' }

export function projectRoutes(opened: Promise<Store>): Route[] {
  return [
    {
      method: 'GET',
      path: '/api/projects/:id/claude-md',
      handler: async ({ res, params }) => {
        const project = (await opened).get().projects.find((p) => p.id === params.id)
        if (!project) return send(res, 404, NOT_HERE)
        const folder = await resolveFolder(project.folder)
        if (!folder.ok) return send(res, 200, { exists: false, folderMissing: true })
        return send(res, 200, { exists: await hasClaudeMd(folder.path), folderMissing: false })
      },
    },

    {
      method: 'PUT',
      path: '/api/projects/:id/claude-md',
      handler: async ({ res, params, body }) => {
        const text = (body as { text?: unknown } | null)?.text
        if (typeof text !== 'string' || Buffer.byteLength(text, 'utf8') > CLAUDE_MD_MAX_BYTES) return send(res, 400, { error: 'The instructions must be text of up to 1 MB.' })
        const project = (await opened).get().projects.find((p) => p.id === params.id)
        if (!project) return send(res, 404, NOT_HERE)
        const folder = await resolveFolder(project.folder)
        if (!folder.ok) return send(res, 422, { error: "The project's folder can't be used.", reason: folder.reason })
        try {
          await createClaudeMd(folder.path, text)
        } catch (error) {
          const code = (error as NodeJS.ErrnoException).code
          if (code === 'EEXIST') return send(res, 409, { error: 'The folder already has a CLAUDE.md.' })
          return send(res, 500, { error: `Couldn't write the file (${code ?? 'unknown error'}).` })
        }
        return send(res, 200, { ok: true })
      },
    },
  ]
}
