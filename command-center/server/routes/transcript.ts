/**
 * `GET /api/tasks/:id/transcript?before=<cursor>` (R-CL-24, R-CL-33): the conversation of the task's Claude session, a page of the
 * newest messages first (the cursor `earlier` of the last answer asks for the page before it). `{lines, earlier?, missing}`:
 * `missing` is set when the task has a session whose transcript file is not there.
 */
import type { Route } from '../http/router.ts'
import { send } from '../http/router.ts'
import { pageOf, readLines } from '../claude/messages.ts'
import { findTranscript } from '../claude/transcript.ts'
import type { Store } from '../store/store.ts'
import { sessionForTask } from '../../shared/sessions.ts'

export function transcriptRoutes(store: Promise<Store>, home: () => string): Route[] {
  return [
    {
      method: 'GET',
      path: '/api/tasks/:id/transcript',
      handler: async ({ res, params, url }) => {
        const data = (await store).get()
        const task = data.tasks.find((t) => t.id === params.id)
        if (!task) return send(res, 404, { error: 'That task is not here any more.' })
        const cursor = url.searchParams.get('before')
        if (cursor !== null && !/^\d{1,9}$/.test(cursor)) return send(res, 400, { error: 'before must be a whole number.' })
        // A task the app runs keeps its Claude session id on the record (schema 5).
        const id = task.session?.cliSessionId ?? (task.session?.kind === 'app' ? sessionForTask(data, task)?.claudeSessionId : undefined)
        if (!id) return send(res, 200, { lines: [], missing: false })
        const file = await findTranscript(id, home())
        if (!file) return send(res, 200, { lines: [], missing: true })
        return send(res, 200, { ...pageOf(await readLines(file), cursor === null ? undefined : Number(cursor)), missing: false })
      },
    },
  ]
}
