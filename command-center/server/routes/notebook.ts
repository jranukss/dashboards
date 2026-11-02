/**
 * The Weekly sync Assistant routes (R-NB-1). `POST /api/notebook/send` answers 202 once Juan's message is
 * saved; the filed notes and the reply arrive as store changes. `POST /api/notebook/undo-filed` takes a
 * filed note back out and marks its receipt undone.
 */
import type { Route } from '../http/router.ts'
import { send } from '../http/router.ts'
import type { Assistant, SendResult } from '../notebook/assistant.ts'

const REFUSED_STATUS: Record<Exclude<SendResult, { ok: true }>['reason'], number> = { 'bad-text': 400, replying: 409 }

export function notebookRoutes(assistant: Promise<Assistant>): Route[] {
  return [
    {
      method: 'POST',
      path: '/api/notebook/send',
      handler: async ({ res, body }) => {
        const text = (body as { text?: unknown } | null)?.text
        const sent = await (await assistant).send(typeof text === 'string' ? text : '')
        return sent.ok ? send(res, 202, {}) : send(res, REFUSED_STATUS[sent.reason], { error: sent.message })
      },
    },

    {
      method: 'POST',
      path: '/api/notebook/undo-filed',
      handler: async ({ res, body }) => {
        const entryId = (body as { entryId?: unknown } | null)?.entryId
        if (typeof entryId !== 'string' || !entryId) return send(res, 400, { error: 'Say which note to take back.' })
        const undone = (await assistant).undoFiled(entryId)
        return undone.ok ? send(res, 200, {}) : send(res, 404, { error: undone.message })
      },
    },
  ]
}
