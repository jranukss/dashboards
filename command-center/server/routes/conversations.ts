/**
 * The conversation routes for general tasks (R-CL-41): the task's conversation as a chat session, made from its saved v1 conversation the first time
 * it is opened (T18.02), and continuing it outside the page. Messages go through the session routes now.
 */
import type { AdoptResult } from '../claude/sessions/conversation.ts'
import type { OpenAs, OpenOutcome } from '../claude/conversationOpen.ts'
import type { Route } from '../http/router.ts'
import { send } from '../http/router.ts'

/**
 * `POST /api/conversations/:taskId/session` answers `{session}` (201 when it was just made, 200 when the task had it): the task's conversation session.
 * A task with no saved conversation answers 409; a saved one whose transcript is gone answers 200 with `session: null` and `reason: 'transcript-gone'` (it is not a
 * failure: the page shows the saved messages read-only). `POST /api/conversations/:taskId/open {as: 'terminal' | 'app'}` continues it in a terminal or opens a copy in the Claude desktop app.
 */
export function conversationRoutes(adopting: (taskId: string) => Promise<AdoptResult>, opening: (taskId: string, as: OpenAs) => Promise<OpenOutcome>): Route[] {
  return [
    {
      method: 'POST',
      path: '/api/conversations/:taskId/session',
      handler: async ({ res, params }) => {
        const adopted = await adopting(params.taskId!)
        if (adopted.ok) return send(res, adopted.created ? 201 : 200, { session: adopted.session })
        if (adopted.reason) return send(res, 200, { session: null, reason: adopted.reason, error: adopted.error })
        return send(res, adopted.status, { error: adopted.error })
      },
    },

    {
      method: 'POST',
      path: '/api/conversations/:taskId/open',
      handler: async ({ res, params, body }) => {
        const as = (body as { as?: unknown } | null)?.as
        if (as !== 'terminal' && as !== 'app') return send(res, 400, { error: 'Say where to open it: terminal or app.' })
        const opened = await opening(params.taskId!, as)
        return opened.ok ? send(res, 200, {}) : send(res, opened.status, { error: opened.error })
      },
    },
  ]
}
