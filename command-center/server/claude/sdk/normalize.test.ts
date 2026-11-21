import { describe, expect, it } from 'vitest'
import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk'
import { USAGE_LIMIT } from '../../../tests/fixtures/fake-sdk.ts'
import type { ChatItem } from '../../../shared/chat.ts'
import { createNormalizer } from './normalize.ts'

const delta = (text: string, parent: string | null = null) => ({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } }, parent_tool_use_id: parent }) as unknown as SDKMessage
const assistant = (content: unknown[], extra: object = {}) => ({ type: 'assistant', message: { content }, parent_tool_use_id: null, ...extra }) as unknown as SDKMessage
const toolResult = (id: string, isError = false) => ({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: 'ok', ...(isError ? { is_error: true } : {}) }] }, parent_tool_use_id: null }) as unknown as SDKMessage
const result = (extra: object = {}) => ({ type: 'result', subtype: 'success', is_error: false, result: 'Done.', duration_ms: 1200, total_cost_usd: 0.02, ...extra }) as unknown as SDKMessage

function setup() {
  let t = 1000
  return createNormalizer({ sessionId: 's1', now: () => t++ })
}

describe('normalize', () => {
  it('T15.10 ids are numbered from `after`, so a new process never reuses the id of a paused message', () => {
    const n = createNormalizer({ sessionId: 's1', now: () => 1, after: 5 })
    expect(n.you('Hi').id).toBe('s1:6')
    expect(n.error('Oops').id).toBe('s1:7')
    expect(createNormalizer({ sessionId: 's1', now: () => 1 }).you('Hi').id).toBe('s1:1')
  })

  it('T15.04 deltas coalesce; tool use becomes activity with describeTool text; usage-limit error keeps the CLI text', () => {
    const n = setup()
    // Deltas: one growing item, then the whole message replaces it with the same id.
    const first = n.handle(delta('Hello '))
    const second = n.handle(delta('there'))
    expect(first.items[0]).toMatchObject({ kind: 'claude', text: 'Hello ', streaming: true })
    expect(second.items[0]).toMatchObject({ kind: 'claude', text: 'Hello there', streaming: true })
    const whole = n.handle(assistant([{ type: 'text', text: 'Hello there.' }]))
    expect(whole.items).toEqual([{ kind: 'claude', id: first.items[0]!.id, at: first.items[0]!.at, text: 'Hello there.' }])

    // Tool use: an activity labelled like the drawer; its result finishes it.
    const use = n.handle(assistant([{ type: 'tool_use', id: 'tu1', name: 'Read', input: { file_path: 'C:/work/calc.py' } }]))
    expect(use.items[0]).toMatchObject({ kind: 'activity', id: 'tu1', tool: 'Read', text: 'Reading calc.py' })
    expect(use.activity).toBe('Reading calc.py')
    const done = n.handle(toolResult('tu1'))
    expect(done.items[0]).toMatchObject({ kind: 'activity', id: 'tu1', text: 'Reading calc.py', done: true })
    expect(done.items[0]).not.toHaveProperty('failed')
    expect(done.activity).toBeNull()

    // A usage limit: the assistant text is not shown twice; the failed result carries the CLI's words.
    const limit = n.handle(assistant([{ type: 'text', text: USAGE_LIMIT }], { error: 'rate_limit' }))
    expect(limit.items).toEqual([])
    const ended = n.handle(result({ is_error: true, result: USAGE_LIMIT }))
    expect(ended.items[0]).toMatchObject({ kind: 'result', isError: true, error: USAGE_LIMIT, durationMs: 1200, costUsd: 0.02 })
    expect(ended.ended).toMatchObject({ isError: true, interrupted: false, error: USAGE_LIMIT })
  })

  it('a failed tool result marks the activity failed', () => {
    const n = setup()
    n.handle(assistant([{ type: 'tool_use', id: 'tu1', name: 'Bash', input: { command: 'npm test' } }]))
    expect(n.handle(toolResult('tu1', true)).items[0]).toMatchObject({ done: true, failed: true, text: 'Running npm test' })
  })

  it('an interrupted result is not an error, and a tool still running is closed as failed', () => {
    const n = setup()
    n.handle(assistant([{ type: 'tool_use', id: 'tu1', name: 'Bash', input: { command: 'sleep 600' } }]))
    const step = n.handle(result({ subtype: 'error_during_execution', is_error: true, errors: ['Request interrupted by user'], terminal_reason: 'aborted_tools' }))
    expect(step.items).toHaveLength(2)
    expect(step.items[0]).toMatchObject({ kind: 'activity', id: 'tu1', done: true, failed: true })
    expect(step.items[1]).toMatchObject({ kind: 'result', isError: false, interrupted: true })
    expect(step.items[1]).not.toHaveProperty('error')
    expect(step.ended).toMatchObject({ interrupted: true, isError: false })
  })

  it('an error result without text falls back to its errors, then to a plain sentence', () => {
    expect(setup().handle(result({ subtype: 'error_max_turns', is_error: true, result: undefined, errors: ['Reached the turn limit'] })).ended?.error).toBe('Reached the turn limit')
    expect(setup().handle(result({ subtype: 'error_during_execution', is_error: true, result: undefined })).ended?.error).toBe('Claude stopped with an error.')
  })

  it('shows nothing for a sub-agent, an init message, thinking or empty text (negative)', () => {
    const n = setup()
    const items = (m: SDKMessage): ChatItem[] => n.handle(m).items
    expect(items(delta('inside', 'toolu_parent'))).toEqual([])
    expect(items({ type: 'system', subtype: 'init' } as unknown as SDKMessage)).toEqual([])
    expect(items(assistant([{ type: 'thinking', thinking: 'hmm' }, { type: 'text', text: '   ' }]))).toEqual([])
    expect(items(assistant([{ type: 'text', text: 'x' }], { parent_tool_use_id: 'toolu_parent' }))).toEqual([])
  })

  it('you and error items get fresh ids', () => {
    const n = setup()
    const a = n.you('Hi')
    const b = n.you('Again', true)
    expect(a).toMatchObject({ kind: 'you', text: 'Hi' })
    expect(a).not.toHaveProperty('queued')
    expect(b).toMatchObject({ queued: true })
    expect(new Set([a.id, b.id, n.error('x').id]).size).toBe(3)
  })
})
