/**
 * The Start in Claude routes (R-CL-1, R-CL-4, R-CL-10, R-CL-34). `POST /api/claude/start {taskId, mode, prompt?}` opens the
 * task in the Claude desktop app (`mode: 'desktop'`) and answers `{cut}`, or runs it in the background (`mode: 'background'`) and
 * answers `{cut: false}`; `POST /api/claude/retry {taskId}` opens the same link again for a launch still pending;
 * `POST /api/claude/stop {taskId}` ends a background run. A refusal answers `{error}` written for Juan, with `reason` when it is a "Couldn't start Claude: ‹reason›".
 */
import type { Route } from '../http/router.ts'
import { send } from '../http/router.ts'
import type { Runs } from '../claude/runs.ts'
import type { StartResult, Starter } from '../claude/start.ts'

function answer(res: Parameters<typeof send>[0], result: StartResult | { ok: true }) {
  if (result.ok) return send(res, 200, { cut: 'cut' in result && result.cut })
  return send(res, result.status, { error: result.error, ...(result.reason && { reason: result.reason }) })
}

const taskIdOf = (body: unknown) => {
  const { taskId } = (body ?? {}) as { taskId?: unknown }
  return typeof taskId === 'string' && taskId ? taskId : undefined
}

export function claudeRoutes(starter: Promise<Starter>, runs: Promise<Runs>): Route[] {
  return [
    {
      method: 'POST',
      path: '/api/claude/start',
      handler: async ({ res, body }) => {
        const taskId = taskIdOf(body)
        if (!taskId) return send(res, 400, { error: 'Say which task to start.' })
        const { mode, prompt } = body as { mode?: unknown; prompt?: unknown }
        if (mode !== 'desktop' && mode !== 'background') return send(res, 400, { error: 'Say where to run it: desktop or background.' })
        return answer(res, mode === 'desktop' ? await (await starter).start(taskId, prompt) : await (await runs).start(taskId, prompt))
      },
    },

    {
      method: 'POST',
      path: '/api/claude/retry',
      handler: async ({ res, body }) => {
        const taskId = taskIdOf(body)
        if (!taskId) return send(res, 400, { error: 'Say which task to try again.' })
        return answer(res, await (await starter).retry(taskId))
      },
    },

    {
      method: 'POST',
      path: '/api/claude/stop',
      handler: async ({ res, body }) => {
        const taskId = taskIdOf(body)
        if (!taskId) return send(res, 400, { error: 'Say which task to stop.' })
        return answer(res, await (await runs).stop(taskId))
      },
    },
  ]
}
