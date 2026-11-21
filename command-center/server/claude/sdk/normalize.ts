/**
 * SDK messages → `ChatItem`s (architecture §5.1). One normaliser per open session keeps what spans messages: the text
 * being streamed (deltas coalesce into one `claude` item that the whole message later replaces), the tool calls waiting
 * for their result, and the item counter.
 *
 * Messages from sub-agents (`parent_tool_use_id` set) are not shown: the chat tells what Claude itself said and did.
 */
import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk'
import type { ChatItem } from '../../../shared/chat.ts'
import { describeTool } from '../transcript.ts'

export interface Step {
  /** Items to show now; one with a known `id` replaces the earlier one. */
  items: ChatItem[]
  /** What Claude is doing now: text while a tool runs, `null` when that ended, undefined when nothing changed. */
  activity?: string | null
  /** Set when the message was a turn's result. */
  ended?: { isError: boolean; interrupted: boolean; text: string; error?: string }
}

export interface Normalizer {
  /** Juan's message, as an item. */
  you(text: string, queued?: boolean): ChatItem
  /** An error that is not a turn's result. */
  error(text: string): ChatItem
  handle(message: SDKMessage): Step
}

export interface NormalizerOptions {
  sessionId: string
  now?: () => number
  /** Ids are numbered from this one on, so a process that replaces an earlier one never reuses an id a paused message still has. */
  after?: number
}

interface Block {
  type?: string
  text?: string
  id?: string
  name?: string
  input?: Record<string, unknown>
  tool_use_id?: string
  is_error?: boolean
}

const blocksOf = (message: SDKMessage): Block[] => {
  const content = (message as { message?: { content?: unknown } }).message?.content
  return Array.isArray(content) ? (content as Block[]) : []
}

/** The text of a result that is an error, as the CLI wrote it. */
function errorText(result: Record<string, unknown>): string {
  const errors = Array.isArray(result.errors) ? (result.errors as unknown[]).filter((e): e is string => typeof e === 'string') : []
  if (errors.length) return errors.join('\n')
  if (typeof result.result === 'string' && result.result) return result.result
  return 'Claude stopped with an error.'
}

export function createNormalizer({ sessionId, now = Date.now, after = 0 }: NormalizerOptions): Normalizer {
  let counter = after
  const nextId = () => `${sessionId}:${++counter}`
  let streaming: { id: string; at: number; text: string } | undefined
  const tools = new Map<string, Extract<ChatItem, { kind: 'activity' }>>()

  return {
    you: (text, queued) => ({ kind: 'you', id: nextId(), at: now(), text, ...(queued ? { queued: true as const } : {}) }),
    error: (text) => ({ kind: 'error', id: nextId(), at: now(), text }),

    handle(message) {
      if ('parent_tool_use_id' in message && message.parent_tool_use_id) return { items: [] }

      if (message.type === 'stream_event') {
        const { event } = message
        if (event.type !== 'content_block_delta' || event.delta.type !== 'text_delta') return { items: [] }
        streaming ??= { id: nextId(), at: now(), text: '' }
        streaming.text += event.delta.text
        return { items: [{ kind: 'claude', id: streaming.id, at: streaming.at, text: streaming.text, streaming: true }], activity: null }
      }

      if (message.type === 'assistant') {
        // A rate or usage limit arrives as an assistant text and again as the failed result: the result carries it.
        if ((message as { error?: unknown }).error) {
          streaming = undefined
          return { items: [] }
        }
        const items: ChatItem[] = []
        let activity: string | null | undefined
        for (const block of blocksOf(message)) {
          if (block.type === 'text' && typeof block.text === 'string' && block.text.trim()) {
            const id = streaming?.id ?? nextId()
            items.push({ kind: 'claude', id, at: streaming?.at ?? now(), text: block.text })
            streaming = undefined
            activity = null
          } else if (block.type === 'tool_use' && typeof block.id === 'string' && typeof block.name === 'string') {
            const text = describeTool(block.name, block.input ?? {})
            const item = { kind: 'activity' as const, id: block.id, at: now(), tool: block.name, text }
            tools.set(block.id, item)
            items.push(item)
            activity = text
          }
        }
        return { items, activity }
      }

      if (message.type === 'user') {
        const items: ChatItem[] = []
        for (const block of blocksOf(message)) {
          const call = block.type === 'tool_result' && block.tool_use_id ? tools.get(block.tool_use_id) : undefined
          if (!call || !block.tool_use_id) continue
          tools.delete(block.tool_use_id)
          items.push({ ...call, done: true, ...(block.is_error ? { failed: true as const } : {}) })
        }
        return { items, activity: items.length ? null : undefined }
      }

      if (message.type === 'result') {
        const result = message as unknown as Record<string, unknown>
        const interrupted = typeof result.terminal_reason === 'string' && result.terminal_reason.startsWith('aborted')
        const isError = !interrupted && result.is_error === true
        const error = isError ? errorText(result) : undefined
        streaming = undefined
        // A tool still running when the turn ended (interrupted, or the process stopped) will never report back.
        const abandoned: ChatItem[] = [...tools.values()].map((call) => ({ ...call, done: true, failed: true }))
        tools.clear()
        const item: ChatItem = {
          kind: 'result',
          id: nextId(),
          at: now(),
          durationMs: typeof result.duration_ms === 'number' ? result.duration_ms : 0,
          costUsd: typeof result.total_cost_usd === 'number' ? result.total_cost_usd : 0,
          isError,
          ...(interrupted ? { interrupted: true as const } : {}),
          ...(error ? { error } : {}),
        }
        return { items: [...abandoned, item], activity: null, ended: { isError, interrupted, text: typeof result.result === 'string' ? result.result : '', error } }
      }

      return { items: [] }
    },
  }
}
