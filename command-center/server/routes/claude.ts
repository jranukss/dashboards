/**
 * The Start in Claude routes (R-CL-1, R-CL-4, R-CL-10, R-CL-34). `POST /api/claude/start {taskId, mode, prompt?}` opens the
 * task in the Claude desktop app (`mode: 'desktop'`) and answers `{cut}`, or runs it in the background (`mode: 'background'`) and
 * answers `{cut: false}`; `POST /api/claude/retry {taskId}` opens the same link again for a launch still pending;
 * `POST /api/claude/stop {taskId}` ends a background run; `POST /api/claude/reply {taskId, text}` resumes a background session with Juan's
 * answer (T07.06); `POST /api/open {target: 'conversation' | 'copy' | 'terminal', taskId}` opens a session (`openRoute`). A refusal answers `{error}` written for Juan, with `reason` when it is a "Couldn't start Claude: ‹reason›".
 */
import type { Route } from '../http/router.ts'
import { send } from '../http/router.ts'
import type { Runs } from '../claude/runs.ts'
import type { OpenTarget, SessionOpener } from '../claude/openSession.ts'
import type { StartResult, Starter } from '../claude/start.ts'

function answer(res: Parameters<typeof send>[0], result: StartResult | { ok: true }) {
  if (result.ok) return send(res, 200, { cut: 'cut' in result && result.cut })
  return send(res, result.status, { error: result.error, ...(result.reason && { reason: result.reason }) })
}

const taskIdOf = (body: unknown) => {
  const { taskId } = (body ?? {}) as { taskId?: unknown }
  return typeof taskId === 'string' && taskId ? taskId : undefined
}

const TARGETS: readonly unknown[] = ['conversation', 'copy', 'terminal']

/** True for a body `POST /api/open` answers with `openRoute`. */
export const isSessionTarget = (target: unknown): target is OpenTarget => TARGETS.includes(target)

/** `POST /api/open` for a task's session: `{}`, or `{fellBack: 'terminal'}` when the app could not be opened and a terminal was. */
export async function openRoute(res: Parameters<typeof send>[0], opener: SessionOpener, body: unknown) {
  const { target } = (body ?? {}) as { target?: unknown }
  const taskId = taskIdOf(body)
  if (!taskId || !isSessionTarget(target)) return send(res, 400, { error: 'Say which task to open, and where.' })
  const opened = await opener(taskId, target)
  return opened.ok ? send(res, 200, opened.fellBack ? { fellBack: opened.fellBack } : {}) : send(res, opened.status, { error: opened.error })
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
      path: '/api/claude/reply',
      handler: async ({ res, body }) => {
        const taskId = taskIdOf(body)
        if (!taskId) return send(res, 400, { error: 'Say which task to reply to.' })
        return answer(res, await (await runs).reply(taskId, (body as { text?: unknown }).text))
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
