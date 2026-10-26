/**
 * The folder routes the New project dialog uses (T05.03): the folders Claude has worked in that are
 * not projects yet, and the check of one folder before it is picked (R-OS-10, R-OS-11, R-PROJ-2).
 */
import type { Route } from '../http/router.ts'
import { send } from '../http/router.ts'
import { resolveFolder, sameFolder } from '../host/folders.ts'
import type { Importer } from '../projects/import.ts'
import type { Store } from '../store/store.ts'

/** `GET /api/folders/suggestions` and `POST /api/folders/check`; both ask the importer which folders can't be projects. */
export function folderRoutes(ready: Promise<{ store: Store; importer: Importer }>): Route[] {
  return [
    { method: 'GET', path: '/api/folders/suggestions', handler: async ({ res }) => send(res, 200, await (await ready).importer.suggestions()) },

    {
      method: 'POST',
      path: '/api/folders/check',
      handler: async ({ res, body }) => {
        const folder = await resolveFolder((body as { folder?: unknown } | null)?.folder)
        if (!folder.ok) return send(res, 200, folder)
        // A project's folder is named even when it is under %TEMP%, as every fixture folder is.
        const { store, importer } = await ready
        const user = store.get().projects.find((p) => sameFolder(p.folder, folder.path))
        if (user) return send(res, 200, { ok: true, path: folder.path, usedBy: { id: user.id, name: user.name, archived: user.closedAt !== undefined } })
        const notProject = await importer.notProject(folder.path)
        return send(res, 200, notProject ? { ok: true, path: folder.path, notProject } : { ok: true, path: folder.path })
      },
    },
  ]
}
