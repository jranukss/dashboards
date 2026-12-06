/**
 * The conversation route for general tasks (R-CL-41): the task's conversation as a chat session, made from its saved v1 conversation the first time
 * it is opened (T18.02). Messages go through the session routes now.
 */
import type { AdoptResult } from '../claude/sessions/conversation.ts'
import type { Route } from '../http/router.ts'
import { send } from '../http/router.ts'

/**
 * `POST /api/conversations/:taskId/session` answers `{session}` (201 when it was just made, 200 when the task had it): the task's conversation session.
 * A task with no saved conversation answers 409; a saved one whose transcript is gone answers 200 with `session: null` and `reason: 'transcript-gone'` (it is not a
 * failure: the page shows the saved messages read-only).
 */
export function conversationRoutes(adopting: (taskId: string) => Promise<AdoptResult>): Route[] {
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
  ]
}
