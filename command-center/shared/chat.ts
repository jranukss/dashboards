/**
 * The items of a chat session (v2 architecture §5.1): what the session manager normalises Claude's SDK messages into,
 * and what the chat view renders. An item with the same `id` as an earlier one replaces it (streaming text becoming
 * final text, an activity finishing, a queued message being delivered).
 */

export type ChatItem =
  /**
   * Juan's message. `queued` while it waits for the running turn to end; `paused` when it was queued and a Stop, an
   * error or a close came first, so it waits for Juan (T15.10); `sendError` is why the last try to send it failed.
   * At most one of `queued` and `paused`.
   */
  | { kind: 'you'; id: string; at: number; text: string; queued?: true; paused?: true; sendError?: string }
  /** Claude's text. `streaming` while its deltas still arrive. */
  | { kind: 'claude'; id: string; at: number; text: string; streaming?: true }
  /** A tool call, labelled like v1's drawer ("Reading calc.py"). `id` is the tool call's id. */
  | { kind: 'activity'; id: string; at: number; tool: string; text: string; done?: true; failed?: true }
  /** The end of a turn. `error` carries the reason as the CLI wrote it (a usage limit keeps its text). */
  | { kind: 'result'; id: string; at: number; durationMs: number; costUsd: number; isError: boolean; interrupted?: true; error?: string }
  /** Something went wrong outside a turn's result: the process died, or could not start. */
  | { kind: 'error'; id: string; at: number; text: string }
  /** Juan removed the message with this `id` (queued or paused): the view drops its row. */
  | { kind: 'removed'; id: string; at: number }
  /** A signal, never a row: Juan's turn made `count` paused messages queue again. `by` says which turn did (T16.16 announces it unless 'resume'). */
  | { kind: 'pauseLifted'; id: string; at: number; count: number; by: 'message' | 'send-one' | 'resume' }

export type ChatItemKind = ChatItem['kind']
