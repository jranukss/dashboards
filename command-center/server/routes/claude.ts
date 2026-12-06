/**
 * The routes for a v1 background run (R-CL-34, T18.01): `POST /api/claude/stop {taskId}` ends one that is still alive, and `POST /api/claude/resume {taskId}`
 * gives an ended one its app session and answers `{sessionId}`. A refusal answers `{error}` written for Juan. A new start is an app session,
 * `POST /api/sessions`.
 */
import type { Route } from '../http/router.ts'
import { send } from '../http/router.ts'
import type { Runs } from '../claude/runs.ts'

const taskIdOf = (body: unknown) => {
  const { taskId } = (body ?? {}) as { taskId?: unknown }
  return typeof taskId === 'string' && taskId ? taskId : undefined
}

export function claudeRoutes(runs: Promise<Runs>): Route[] {
  return [
    {
      method: 'POST',
      path: '/api/claude/resume',
      handler: async ({ res, body }) => {
        const taskId = taskIdOf(body)
        if (!taskId) return send(res, 400, { error: 'Say which task to continue.' })
        const resumed = await (await runs).resume(taskId)
        return resumed.ok ? send(res, 200, { sessionId: resumed.sessionId }) : send(res, resumed.status, { error: resumed.error })
      },
    },

    {
      method: 'POST',
      path: '/api/claude/stop',
      handler: async ({ res, body }) => {
        const taskId = taskIdOf(body)
        if (!taskId) return send(res, 400, { error: 'Say which task to stop.' })
        const stopped = await (await runs).stop(taskId)
        return stopped.ok ? send(res, 200, {}) : send(res, stopped.status, { error: stopped.error, ...(stopped.reason && { reason: stopped.reason }) })
      },
    },
  ]
}
