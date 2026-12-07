/**
 * The items of a chat session (v2 architecture §5.1): what the session manager normalises Claude's SDK messages into,
 * and what the chat view renders. An item with the same `id` as an earlier one replaces it (streaming text becoming
 * final text, an activity finishing, a queued message being delivered).
 */
import type { SessionLive } from './live.ts'

export type ChatItem =
  /**
   * Juan's message. `queued` while it waits for the running turn to end; `paused` when it was queued and a Stop, an
   * error or a close came first, so it waits for Juan (T15.10); `sendError` is why the last try to send it failed.
   * At most one of `queued` and `paused`. `turn` is on the stream's copy only, once Claude has taken it (see `Turned`).
   */
  | { kind: 'you'; id: string; at: number; text: string; queued?: true; paused?: true; sendError?: string; turn?: number }
  /** Claude's text. `streaming` while its deltas still arrive. */
  | { kind: 'claude'; id: string; at: number; text: string; streaming?: true; turn?: number }
  /** A tool call, labelled like v1's drawer ("Reading calc.py"). `id` is the tool call's id. */
  | { kind: 'activity'; id: string; at: number; tool: string; text: string; done?: true; failed?: true; turn?: number }
  /** The end of a turn. `error` carries the reason as the CLI wrote it (a usage limit keeps its text). */
  | { kind: 'result'; id: string; at: number; durationMs: number; costUsd: number; isError: boolean; interrupted?: true; error?: string; turn?: number }
  /** Something went wrong outside a turn's result: the process died, or could not start. */
  | { kind: 'error'; id: string; at: number; text: string }
  /** Juan removed the message with this `id` (queued or paused): the view drops its row. */
  | { kind: 'removed'; id: string; at: number }
  /** A signal, never a row: Juan's turn made `count` paused messages queue again. `by` says which turn did (T16.16 announces it unless 'resume'). */
  | { kind: 'pauseLifted'; id: string; at: number; count: number; by: 'message' | 'send-one' | 'resume' }
  /** The request `id` (its prompt id) was cancelled because of `reason`, not answered: the view turns its card into the receipt for that reason (C-PERM-15 for 'archive', C-PERM-14 for 'switch', which names the view Juan switched to). */
  | { kind: 'cancelled'; id: string; at: number; promptKind: ChatPromptKind; reason: CancelReason; line: string; switchedTo?: 'chat' | 'terminal' }
  /**
   * The request `id` was answered, here or in another window: the receipt that stays in the log (C-PERM-8, C-Q-3, C-PLAN-4). `line` is its question
   * line (C-ASK). `result`: 'allowed' (Allow once, or a plan started), 'always' (with `rule`), 'denied' (with Juan's `note`, or a plan kept),
   * 'answered' (a question, with `answers`).
   */
  | { kind: 'answered'; id: string; at: number; promptKind: ChatPromptKind; line: string; result: 'allowed' | 'always' | 'denied' | 'answered'; rule?: string; note?: string; answers?: AnsweredQuestion[] }
  /** Claude took the request back (the SDK aborted it, e.g. after Stop): the receipt says it is no longer needed (C-PERM-9). */
  | { kind: 'withdrawn'; id: string; at: number; promptKind: ChatPromptKind; line: string }

export type ChatItemKind = ChatItem['kind']

/**
 * `turn` (T16.21): the epoch ms start of the turn a stream item belongs to, stamped by the session manager on the items the transcript
 * also holds (Juan's message once Claude took it, Claude's text, steps, a stopped turn's result). History items never carry it. The page uses
 * it to show a turn that had ended when the transcript was read once, from the transcript (`endedTurns` of `GET /history`).
 */
export type Turned = Extract<ChatItem, { kind: 'you' | 'claude' | 'activity' | 'result' }>

/** One question of an answered question card, with what Juan chose (his own text last). */
export interface AnsweredQuestion {
  header?: string
  question: string
  values: string[]
}

/** Why a pending request was cancelled; each reason has its own receipt wording (product/v2/copy.md C-PERM-12 to C-PERM-15). */
export type CancelReason = 'archive' | 'switch'

export type ChatPromptKind = 'permission' | 'question' | 'plan'

/** A request waiting for Juan, as the server sends it (the session manager's `PendingPrompt`): its text is already made safe to show. */
export interface ChatPrompt {
  promptId: string
  kind: ChatPromptKind
  toolName: string
  summary: string
  input: Record<string, unknown>
  suggestions: readonly unknown[]
  /** Offered only when Claude asked for it to be possible and there is a rule to remember. */
  allowAlways: boolean
  title?: string
  description?: string
  decisionReason?: string
  blockedPath?: string
  /** The question line of the request (C-ASK-1 to C-ASK-6), for the board, notifications and receipts. */
  line: string
  at: number
}

/** The `chat` message on the event stream: what one session changed in the last 50 ms. `live` and `prompts` come when they changed. */
export interface ChatMessage {
  sessionId: string
  items?: ChatItem[]
  live?: SessionLive
  prompts?: ChatPrompt[]
}
