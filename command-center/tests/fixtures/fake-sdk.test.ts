import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CanUseTool, Options, PermissionResult, Query, SDKMessage, SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import { readHistory } from '../../server/claude/sdk/history.ts'
import { readConversation, readTranscriptTail } from '../../server/claude/transcript.ts'
import { findTranscript as findTranscriptSync } from './claude-lines.mjs'
import { fakeQuery, USAGE_LIMIT } from './fake-sdk.ts'

let home = ''
beforeEach(() => {
  home = mkdtempSync(path.join(os.tmpdir(), 'cc-fakesdk-'))
})
afterEach(() => {
  vi.useRealTimers()
  rmSync(home, { recursive: true, force: true })
})

const start = (prompt: string | AsyncIterable<SDKUserMessage>, options: Options = {}): Query => fakeQuery({ prompt, options: { env: { CC_CLAUDE_HOME: home }, sessionId: 'fake-1', ...options } })

async function collect(q: AsyncIterable<SDKMessage>): Promise<SDKMessage[]> {
  const all: SDKMessage[] = []
  for await (const message of q) all.push(message)
  return all
}

/** Reads `q` into `seen` in the background; resolves when it ends. */
function follow(q: AsyncIterable<SDKMessage>, seen: SDKMessage[]): Promise<void> {
  return (async () => {
    for await (const m of q) seen.push(m)
  })()
}

const contentOf = (m: SDKMessage): Array<Record<string, unknown>> => {
  const content = (m as { message?: { content?: unknown } }).message?.content
  return Array.isArray(content) ? content : []
}
const blocks = (all: SDKMessage[], type: string) => all.filter((m) => m.type === 'assistant').flatMap(contentOf).filter((b) => b.type === type)
const texts = (all: SDKMessage[]) => blocks(all, 'text').map((b) => b.text as string)
const toolNames = (all: SDKMessage[]) => blocks(all, 'tool_use').map((b) => b.name as string)

/** A canUseTool that records its calls and answers with `answer`. */
function answering(answer: PermissionResult) {
  const calls: Array<{ tool: string; input: Record<string, unknown>; suggestions: unknown }> = []
  const canUseTool: CanUseTool = async (tool, input, o) => {
    calls.push({ tool, input, suggestions: o.suggestions })
    return answer
  }
  return { calls, canUseTool }
}

describe('fake SDK scenarios', () => {
  it('T20.02 with CC_FAKE_SDK_PROCESS it also starts that stub through spawnClaudeCodeProcess, and only then', () => {
    const spawn = vi.fn()
    start('hello', { spawnClaudeCodeProcess: spawn })
    expect(spawn).not.toHaveBeenCalled()
    start('hello', { env: { CC_CLAUDE_HOME: home, CC_FAKE_SDK_PROCESS: 'C:/stub/stub-claude.mjs' }, spawnClaudeCodeProcess: spawn })
    expect(spawn).toHaveBeenCalledTimes(1)
    expect(spawn.mock.calls[0][0]).toMatchObject({ command: 'node', args: ['C:/stub/stub-claude.mjs', 'work #scenario:slow', '--session-id', expect.any(String)] })
  })

  it('T15.03 reply: init, an answer and a success result (the default scenario)', async () => {
    const all = await collect(start('Hello'))
    expect(all.map((m) => m.type)).toEqual(['system', 'assistant', 'result'])
    expect(all[0]).toMatchObject({ type: 'system', subtype: 'init', session_id: 'fake-1' })
    expect(all[2]).toMatchObject({ subtype: 'success', is_error: false })
    expect(texts(all)).toHaveLength(1)
  })

  it('T15.03 an unknown scenario falls back to reply, and the last #scenario wins', async () => {
    expect(texts(await collect(start('x #scenario:nope')))).toHaveLength(1)
    const all = await collect(start('x #scenario:error then #scenario:tools'))
    expect(toolNames(all)).toEqual(['Read', 'Edit', 'Bash'])
  })

  it('T15.03 tools: Read, Edit and Bash calls each followed by a result, then a success result', async () => {
    const all = await collect(start('Tidy up #scenario:tools'))
    expect(toolNames(all)).toEqual(['Read', 'Edit', 'Bash'])
    const results = all.filter((m) => m.type === 'user').flatMap(contentOf)
    expect(results.map((b) => b.type)).toEqual(['tool_result', 'tool_result', 'tool_result'])
    expect(results.map((b) => b.tool_use_id)).toEqual(blocks(all, 'tool_use').map((b) => b.id))
    expect(all.at(-1)).toMatchObject({ type: 'result', subtype: 'success', is_error: false })
  })

  it('T16.26 wide: a long path and command, then an answer with a 200-character word and a fenced code block', async () => {
    const all = await collect(start('Show #scenario:wide'))
    expect(toolNames(all)).toEqual(['Read', 'Bash'])
    const reply = texts(all).at(-1) ?? ''
    expect(reply).toContain('W'.repeat(200))
    expect(reply).toContain('```ts\n')
    expect(all.at(-1)).toMatchObject({ type: 'result', subtype: 'success', is_error: false })
  })

  it('T16.12 tools with a tool list: only listed tools are called, and the reply names the list', async () => {
    const all = await collect(start('Edit README #scenario:tools', { tools: ['Read', 'Glob', 'Grep', 'WebSearch', 'WebFetch', 'AskUserQuestion'] }))
    expect(toolNames(all)).toEqual(['Read'])
    expect(texts(all).at(-1)).toBe('Tools available here: Read, Glob, Grep, WebSearch, WebFetch, AskUserQuestion. Nothing was changed.')
    expect(all.at(-1)).toMatchObject({ type: 'result', subtype: 'success', is_error: false })
  })

  it('T15.03 permission: asks canUseTool for Bash and waits; allow runs the tool', async () => {
    let answer: (r: PermissionResult) => void = () => {}
    const asked = vi.fn()
    const canUseTool: CanUseTool = (tool, input, o) => {
      asked(tool, input, o.signal instanceof AbortSignal, o.suggestions?.length, typeof o.toolUseID)
      return new Promise((resolve) => (answer = resolve))
    }
    const seen: SDKMessage[] = []
    const reading = follow(start('Run it #scenario:permission', { canUseTool }), seen)
    await vi.waitFor(() => expect(asked).toHaveBeenCalledWith('Bash', { command: 'npm test' }, true, 1, 'string'))
    expect(seen.map((m) => m.type)).toEqual(['system', 'assistant'])
    answer({ behavior: 'allow' })
    await reading
    expect(seen.at(-1)).toMatchObject({ type: 'result', is_error: false })
    expect(seen.filter((m) => m.type === 'user')).toHaveLength(1)
    expect(texts(seen).join(' ')).toContain('pass')
  })

  it("T15.03 permission: deny yields Claude's reply to the denial", async () => {
    const { canUseTool } = answering({ behavior: 'deny', message: 'Not on this machine.' })
    const all = await collect(start('Run it #scenario:permission', { canUseTool }))
    expect(texts(all).join(' ')).toContain('Not on this machine.')
    expect(JSON.stringify(all.filter((m) => m.type === 'user'))).toContain("doesn't want to proceed")
    expect(all.at(-1)).toMatchObject({ type: 'result', subtype: 'success' })
  })

  it('T15.03 permission: without a canUseTool the tool is denied', async () => {
    expect(texts(await collect(start('Run it #scenario:permission'))).join(' ')).toContain('did not run')
  })

  it('T15.03 question: AskUserQuestion gets two questions, one multi-select; the answers come back in the next text', async () => {
    const { calls, canUseTool } = answering({ behavior: 'allow', updatedInput: { answers: { 'Which layout do you want?': 'Split it', 'Which checks should run?': 'Lint, Tests' } } })
    const all = await collect(start('Ask me #scenario:question', { canUseTool }))
    expect(calls).toHaveLength(1)
    expect(calls[0].tool).toBe('AskUserQuestion')
    const questions = calls[0].input.questions as Array<{ multiSelect: boolean; options: unknown[] }>
    expect(questions.map((q) => q.multiSelect)).toEqual([false, true])
    expect(questions.every((q) => q.options.length >= 2)).toBe(true)
    expect(texts(all).join(' ')).toContain('Split it')
    expect(texts(all).join(' ')).toContain('Lint, Tests')
  })

  it('T15.03 ask-text: the answer ends with a question', async () => {
    expect(texts(await collect(start('Hmm #scenario:ask-text'))).at(-1)).toMatch(/\?$/)
  })

  it('T15.03 error: a result with is_error and a usage-limit message', async () => {
    const all = await collect(start('Go #scenario:error'))
    expect(all.at(-1)).toMatchObject({ type: 'result', is_error: true, result: USAGE_LIMIT })
    expect(USAGE_LIMIT).toMatch(/usage limit/)
  })

  it('T15.03 long: 200 deltas over 10 s when partial messages are on, then the answer', async () => {
    vi.useFakeTimers()
    const run = collect(start('Stream #scenario:long', { includePartialMessages: true }))
    await vi.advanceTimersByTimeAsync(10_000)
    const all = await run
    expect(all.filter((m) => m.type === 'stream_event')).toHaveLength(200)
    expect(all.at(-1)).toMatchObject({ type: 'result', is_error: false })
  })

  it('T20.04 long: #long-ms:<n> spreads the 200 deltas over n ms', async () => {
    vi.useFakeTimers()
    const run = collect(start('Stream #long-ms:30000 #scenario:long', { includePartialMessages: true }))
    await vi.advanceTimersByTimeAsync(10_000)
    let done = false
    void run.then(() => (done = true))
    await vi.advanceTimersByTimeAsync(0)
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(20_000)
    expect((await run).filter((m) => m.type === 'stream_event')).toHaveLength(200)
  })

  it('T15.03 long: interrupt stops the stream with an interrupted result', async () => {
    vi.useFakeTimers()
    const q = start('Stream #scenario:long', { includePartialMessages: true })
    const run = collect(q)
    await vi.advanceTimersByTimeAsync(1000)
    await q.interrupt()
    await vi.advanceTimersByTimeAsync(100)
    const all = await run
    expect(all.filter((m) => m.type === 'stream_event').length).toBeLessThan(200)
    expect(all.at(-1)).toMatchObject({ type: 'result', subtype: 'error_during_execution', terminal_reason: 'aborted_streaming' })
  })

  it('T15.03 slow: keeps working until interrupt(), then an interrupted result within 1 s', async () => {
    const q = start('Wait #scenario:slow')
    const seen: SDKMessage[] = []
    const reading = follow(q, seen)
    await vi.waitFor(() => expect(seen.map((m) => m.type)).toEqual(['system', 'assistant']))
    await new Promise((r) => setTimeout(r, 200))
    expect(seen).toHaveLength(2)
    const at = Date.now()
    await q.interrupt()
    await reading
    expect(Date.now() - at).toBeLessThan(1000)
    expect(seen.at(-1)).toMatchObject({ type: 'result', subtype: 'error_during_execution', is_error: true })
  })

  it('T15.03 plan: ExitPlanMode gets the plan; allow continues', async () => {
    const { calls, canUseTool } = answering({ behavior: 'allow' })
    const all = await collect(start('Plan it #scenario:plan', { canUseTool }))
    expect(calls[0]).toMatchObject({ tool: 'ExitPlanMode', input: { plan: '1. Read the code\n2. Fix it' } })
    expect(texts(all).join(' ')).toContain('Plan approved')
  })

  it('T15.03 plan: deny with a message gets a reply to it', async () => {
    const { canUseTool } = answering({ behavior: 'deny', message: 'Add a test first.' })
    const all = await collect(start('Plan it #scenario:plan', { canUseTool }))
    expect(texts(all).join(' ')).toContain('Add a test first.')
  })

  it('T15.03 streaming input: each pushed message is a turn; setModel and setPermissionMode show in the next init', async () => {
    const queue: SDKUserMessage[] = []
    let wake: () => void = () => {}
    let ended = false
    const input = {
      async *[Symbol.asyncIterator]() {
        for (;;) {
          while (queue.length) yield queue.shift() as SDKUserMessage
          if (ended) return
          await new Promise<void>((r) => (wake = r))
        }
      },
    }
    const push = (text: string) => {
      queue.push({ type: 'user', message: { role: 'user', content: text }, parent_tool_use_id: null })
      wake()
    }
    const q = start(input)
    const seen: SDKMessage[] = []
    const reading = follow(q, seen)
    push('one')
    await vi.waitFor(() => expect(seen.filter((m) => m.type === 'result')).toHaveLength(1))
    await q.setModel('claude-opus-4-1')
    await q.setPermissionMode('plan')
    push('two #scenario:ask-text')
    await vi.waitFor(() => expect(seen.filter((m) => m.type === 'result')).toHaveLength(2))
    expect(seen.filter((m) => m.type === 'system')[1]).toMatchObject({ model: 'claude-opus-4-1', permissionMode: 'plan' })
    ended = true
    wake()
    await reading
  })
})

describe('fake SDK transcripts', () => {
  const scenarios = ['reply', 'tools', 'permission', 'question', 'ask-text', 'error', 'plan', 'slow']

  it.each(scenarios)('T15.03 transcripts parse with transcript.ts: %s', async (name) => {
    const { canUseTool } = answering({ behavior: 'allow', updatedInput: { answers: { 'Which layout do you want?': 'Keep it' } } })
    const q = start(`Do the thing #scenario:${name}`, { canUseTool, cwd: path.join(home, 'work') })
    const reading = collect(q)
    if (name === 'slow') {
      await vi.waitFor(() => expect(findTranscriptNow()).toBeDefined())
      await q.interrupt()
    }
    await reading
    const file = findTranscriptNow() as string
    expect(file).toBeDefined()
    const lines = readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { type: string; sessionId: string })
    expect(lines[0]).toMatchObject({ type: 'user', sessionId: 'fake-1' })
    if (name === 'tools') expect(lines.map((l) => l.type)).toEqual(['user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant'])
    await expect(readTranscriptTail(file)).resolves.toBeDefined()
    const said = await readConversation(file)
    expect(said[0]).toMatchObject({ from: 'you' })
    if (name !== 'slow') expect(said.some((s) => s.from === 'claude')).toBe(true)
  })

  it('T16.19 writes transcript lines that readHistory reads back, and the interrupt marker as a stopped result', async () => {
    await collect(start('Fix it #scenario:tools'))
    const first = await readHistory(findTranscriptNow() as string)
    expect(first.items.map((i) => i.kind)).toEqual(['you', 'activity', 'activity', 'activity', 'claude'])
    expect(first.items[0]).toMatchObject({ text: 'Fix it #scenario:tools' })

    const q = start('Go slowly #scenario:slow', { resume: 'fake-1', sessionId: undefined })
    const reading = collect(q)
    await vi.waitFor(async () => expect((await readHistory(findTranscriptNow() as string)).items).toHaveLength(7))
    await q.interrupt()
    await reading
    const { items } = await readHistory(findTranscriptNow() as string)
    expect(items.slice(5).map((i) => i.kind)).toEqual(['you', 'activity', 'result'])
    expect(items.at(-1)).toMatchObject({ kind: 'result', interrupted: true })
  })

  it('T16.19 #step-ms:<n> holds each tool step for n ms (a step the page can be reloaded during); without it the steps are instant', async () => {
    const started = Date.now()
    await collect(start('go #scenario:tools #step-ms:60'))
    expect(Date.now() - started).toBeGreaterThanOrEqual(150)

    const quick = Date.now()
    await collect(start('go #scenario:tools', { resume: 'fake-1', sessionId: undefined }))
    expect(Date.now() - quick).toBeLessThan(150)
  })

  it('T15.03 a second query that resumes the session continues the same transcript chain', async () => {
    await collect(start('one'))
    await collect(start('two', { resume: 'fake-1', sessionId: undefined }))
    const lines = readFileSync(findTranscriptNow() as string, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { uuid: string; parentUuid: string | null })
    expect(lines).toHaveLength(4)
    expect(lines[2].parentUuid).toBe(lines[1].uuid)
  })

  it('T15.03 refuses to write outside a temp folder', () => {
    expect(() => fakeQuery({ prompt: 'x', options: { env: { CC_CLAUDE_HOME: path.join(path.parse(os.homedir()).root, 'nope') } } })).toThrow(/CC_CLAUDE_HOME/)
  })
})

function findTranscriptNow(): string | undefined {
  return findTranscriptSync(home, 'fake-1')
}
