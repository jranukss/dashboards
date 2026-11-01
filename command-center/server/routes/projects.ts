/**
 * The project routes. `GET /api/projects/:id/claude-md` says whether the project's folder is still on this
 * machine and holds a CLAUDE.md (R-OS-11, R-PROJ-6); T05.05 adds the text, line endings and mtime.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { resolveFolder } from '../host/folders.ts'
import type { Route } from '../http/router.ts'
import { send } from '../http/router.ts'
import type { Store } from '../store/store.ts'

export function projectRoutes(opened: Promise<Store>): Route[] {
  return [
    {
      method: 'GET',
      path: '/api/projects/:id/claude-md',
      handler: async ({ res, params }) => {
        const project = (await opened).get().projects.find((p) => p.id === params.id)
        if (!project) return send(res, 404, { error: 'That project is not here any more.' })
        const folder = await resolveFolder(project.folder)
        if (!folder.ok) return send(res, 200, { exists: false, folderMissing: true })
        const exists = await fs.stat(path.join(folder.path, 'CLAUDE.md')).then((s) => s.isFile(), () => false)
        return send(res, 200, { exists, folderMissing: false })
      },
    },
  ]
}
