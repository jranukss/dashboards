/**
 * The items of a chat session (v2 architecture §5.1): what the session manager normalises Claude's SDK messages into,
 * and what the chat view renders. An item with the same `id` as an earlier one replaces it (streaming text becoming
 * final text, an activity finishing, a queued message being delivered).
 */

export type ChatItem =
  /** Juan's message. `queued` while it waits for the running turn to end. */
  | { kind: 'you'; id: string; at: number; text: string; queued?: true }
  /** Claude's text. `streaming` while its deltas still arrive. */
  | { kind: 'claude'; id: string; at: number; text: string; streaming?: true }
  /** A tool call, labelled like v1's drawer ("Reading calc.py"). `id` is the tool call's id. */
  | { kind: 'activity'; id: string; at: number; tool: string; text: string; done?: true; failed?: true }
  /** The end of a turn. `error` carries the reason as the CLI wrote it (a usage limit keeps its text). */
  | { kind: 'result'; id: string; at: number; durationMs: number; costUsd: number; isError: boolean; interrupted?: true; error?: string }
  /** Something went wrong outside a turn's result: the process died, or could not start. */
  | { kind: 'error'; id: string; at: number; text: string }

export type ChatItemKind = ChatItem['kind']
