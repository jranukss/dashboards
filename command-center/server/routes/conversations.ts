/**
 * The conversation routes for general tasks (R-CL-41): send a message, and read the conversation
 * rebuilt from its transcript. The reply to a send arrives as a `replied` message on the event stream.
 */
import type { Conversations, SendResult } from '../claude/conversation.ts'
import type { Route } from '../http/router.ts'
import { send } from '../http/router.ts'

const REFUSED_STATUS: Record<Exclude<SendResult, { ok: true }>['reason'], number> = {
  'bad-text': 400,
  'not-general': 400,
  'unknown-task': 404,
  replying: 409,
  'transcript-missing': 409,
}

/** `POST /api/conversations/:taskId/send` answers 202 once the message is saved; `GET /api/conversations/:taskId` answers `{messages, transcriptMissing}`. */
export function conversationRoutes(conversations: Promise<Conversations>): Route[] {
  return [
    {
      method: 'POST',
      path: '/api/conversations/:taskId/send',
      handler: async ({ res, params, body }) => {
        const text = (body as { text?: unknown } | null)?.text
        const sent = await (await conversations).send(params.taskId!, typeof text === 'string' ? text : '')
        return sent.ok ? send(res, 202, {}) : send(res, REFUSED_STATUS[sent.reason], { error: sent.message })
      },
    },

    {
      method: 'GET',
      path: '/api/conversations/:taskId',
      handler: async ({ res, params }) => {
        const conversation = await (await conversations).rebuild(params.taskId!)
        return conversation ? send(res, 200, conversation) : send(res, 404, { error: 'That task is not here any more.' })
      },
    },
  ]
}
