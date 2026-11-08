/**
 * The folder routes the New project dialog uses (T05.03): the folders Claude has worked in that are
 * not projects yet, the check of one folder before it is picked (R-OS-10, R-OS-11, R-PROJ-2), and Browse.
 */
import type { Route } from '../http/router.ts'
import { send } from '../http/router.ts'
import { resolveFolder, sameFolder } from '../host/folders.ts'
import { pickFolder } from '../host/folderPicker.ts'
import type { PickResult } from '../host/folderPicker.ts'
import { hasClaudeMd } from '../projects/claudeMd.ts'
import type { Importer } from '../projects/import.ts'
import type { Store } from '../store/store.ts'

/**
 * `GET /api/folders/suggestions` and `POST /api/folders/check` ask the importer which folders can't be projects.
 * `POST /api/folders/pick` is Browse: `CC_FOLDER_PICK_RESULT` (read from `env` on each request) stands in for the
 * native dialog (tests and fixtures): `error`, `cancel` or the path to answer with. Unset, `pick` opens the real
 * Windows dialog (T05.04): a second request while it is open gets 409.
 */
export function folderRoutes(
  ready: Promise<{ store: Store; importer: Importer }>,
  env: NodeJS.ProcessEnv = process.env,
  pick: () => Promise<PickResult> = pickFolder,
): Route[] {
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
        if (notProject) return send(res, 200, { ok: true, path: folder.path, notProject })
        return send(res, 200, { ok: true, path: folder.path, claudeMd: await hasClaudeMd(folder.path) })
      },
    },

    {
      method: 'POST',
      path: '/api/folders/pick',
      handler: async ({ res }) => {
        const result = env.CC_FOLDER_PICK_RESULT
        if (result === 'error') return send(res, 500, { error: 'The folder picker failed.' })
        if (result) return send(res, 200, result === 'cancel' ? { cancelled: true } : { path: result })
        const picked = await pick()
        if ('busy' in picked) return send(res, 409, { error: 'A folder picker is already open.' })
        if ('error' in picked) return send(res, 500, { error: 'The folder picker failed.' })
        return send(res, 200, picked)
      },
    },
  ]
}
