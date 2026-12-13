/**
 * A scripted stand-in for the Agent SDK's `query()` (ADR-014, architecture §7), behind the `queryImpl` seam in
 * `server/claude/sdk/query.ts`: a chat session replies, uses tools, asks permission, asks a question, fails, streams
 * for a long time or is interrupted, with no tokens spent and no login touched (R-Q-3). Like `stub-claude.mjs`, the
 * last `#scenario:<name>` in a message picks the script:
 *
 * - `reply` (the default): a short answer.
 * - `tools`: Read, Edit and Bash calls with their results, then a summary (with `options.tools` set: only the calls in that list, and a summary that names the list). `#step-ms:<n>` in the message holds each call for n ms
 *   before its result (a step a page can be reloaded during); without it the steps are instant.
 * - `permission`: asks `canUseTool('Bash', {command: 'npm test'})`; on allow the tool runs, on deny Claude answers the denial.
 * - `question`: asks `canUseTool('AskUserQuestion', …)` with two questions (the second is multi-select); the answers come back in Claude's next text.
 * - `ask-text`: ends the turn with a question in plain text.
 * - `error`: the turn fails with a usage-limit message.
 * - `long`: 200 text deltas over 10 s, then the answer (`#long-ms:<n>` in the message spreads them over n ms instead).
 * - `slow`: starts a Bash call and keeps working until `interrupt()` (or `close()`).
 * - `wide`: a Read of a deeply nested path and a Bash call with a long command, then an answer with a 200-character unbroken word, a long path, a web address, a table and a fenced code block wider than a phone (T16.26).
 * - `plan`: asks `canUseTool('ExitPlanMode', {plan})`; on allow Claude starts, on deny Claude answers the message.
 * - `edit`: asks `canUseTool('Edit', …)` with a 30-line change, so the card's diff is taller than the dock allows (T16.22); on allow the edit runs, on deny Claude answers the denial.
 * - `three`: asks three Bash permissions at once, so three cards dock together (T16.22); the turn ends when all three are answered.
 *
 * `supportedModels()` lists Default, Opus, Sonnet and Haiku; `setModel('bad-model')` throws, as the CLI does for an unknown name.
 *
 * With `CC_FAKE_SDK_PROCESS=<path of stub-claude.mjs>` in the session's environment, creating the query also starts that stub
 * through `options.spawnClaudeCodeProcess` (a long-running `claude` the app owns: its pid is recorded on the session, so a test can
 * see what happens to a process tree when the helper dies, T20.02). The stub is not talked to; it only has to exist.
 *
 * With `CC_FAKE_SDK_ENV_LOG=<file>` in the helper's environment, each query appends `{configDir}` (the `CLAUDE_CONFIG_DIR` the app gave it, or null) as one JSON line (T21.03).
 *
 * Every turn is also written as a transcript under `CLAUDE_CONFIG_DIR` when the app set one (an account, T21.03), else `CC_CLAUDE_HOME` (a temp folder, as for the stub), so the history
 * readers see the session. The message shapes follow the pinned SDK types; the transcript lines follow `claude-lines.mjs`.
 */
import { randomUUID } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import type { Options, PermissionResult, Query, SDKAssistantMessage, SDKMessage, SDKPartialAssistantMessage, SDKResultMessage, SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import type { TranscriptLine } from './claude-lines.mjs'
import { appendLines, FIXTURE_CWD, lastEntry, projectDirName, REPLIES, requireTempFolder, transcriptWriter } from './claude-lines.mjs'

export const FAKE_MODEL = 'claude-sonnet-4-5'
const VERSION = '2.1.0'
const LONG_DELTAS = 200
const LONG_MS = 10_000
/** The one model name the fake's `setModel` refuses, the way the CLI refuses an unknown model (T16.06). */
export const REJECTED_MODEL = 'bad-model'
const MODELS = [
  { value: 'default', displayName: 'Default (recommended)', description: 'Use the default model' },
  { value: 'opus', displayName: 'Opus', description: 'Most capable, for complex work' },
  { value: 'sonnet', displayName: 'Sonnet', description: 'Best for everyday tasks' },
  { value: 'haiku', displayName: 'Haiku', description: 'Fastest for quick answers' },
]
export const USAGE_LIMIT = "You've hit your usage limit. It resets at 5pm."

export interface FakeQueryParams {
  prompt: string | AsyncIterable<SDKUserMessage>
  options?: Options
}

type Transcript = ReturnType<typeof transcriptWriter>

interface Turn {
  sessionId: string
  signal: AbortSignal
  options: Options
  partial: boolean
  /** How long a tool call runs before its result (`tools` scenario). */
  stepMs: number
  /** How long the `long` scenario streams. */
  longMs: number
  /** Appends lines to this session's transcript. */
  log(...lines: TranscriptLine[]): void
  w: Transcript
  model: () => string
}

type Script = (turn: Turn, prompt: string) => AsyncGenerator<SDKMessage, void>

/** Resolves false after `ms`, or true as soon as `signal` aborts. */
function pause(ms: number, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(true)
  return new Promise((resolve) => {
    const done = (aborted: boolean) => {
      clearTimeout(timer)
      signal.removeEventListener('abort', onAbort)
      resolve(aborted)
    }
    const onAbort = () => done(true)
    const timer = Number.isFinite(ms) ? setTimeout(() => done(false), ms) : undefined
    signal.addEventListener('abort', onAbort)
  })
}

const usage = () => ({
  input_tokens: 1200,
  output_tokens: 80,
  cache_creation_input_tokens: 0,
  cache_read_input_tokens: 0,
  cache_creation: { ephemeral_1h_input_tokens: 0, ephemeral_5m_input_tokens: 0 },
  server_tool_use: { web_search_requests: 0, web_fetch_requests: 0 },
  service_tier: 'standard' as const,
  inference_geo: 'not_available',
  iterations: [],
  speed: 'standard' as const,
  output_tokens_details: { thinking_tokens: 0 },
  fallback_credit: null,
})

function assistant(turn: Turn, content: unknown[], stopReason: 'end_turn' | 'tool_use'): SDKAssistantMessage {
  return {
    type: 'assistant',
    message: { id: `msg_${randomUUID().replace(/-/g, '')}`, type: 'message', role: 'assistant', model: turn.model(), content, stop_reason: stopReason, stop_sequence: null, stop_details: null, container: null, context_management: null, diagnostics: null, usage: usage() },
    parent_tool_use_id: null,
    uuid: randomUUID(),
    session_id: turn.sessionId,
  } as SDKAssistantMessage
}

function delta(turn: Turn, text: string): SDKPartialAssistantMessage {
  return {
    type: 'stream_event',
    event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
    parent_tool_use_id: null,
    uuid: randomUUID(),
    session_id: turn.sessionId,
  }
}

/** Claude saying `text`: the streamed deltas (when partial messages are on), then the whole message. */
async function* say(turn: Turn, text: string): AsyncGenerator<SDKMessage, void> {
  if (turn.partial) for (const word of text.match(/\S+\s*/g) ?? []) yield delta(turn, word)
  turn.log(turn.w.text(text))
  yield assistant(turn, [{ type: 'text', text }], 'end_turn')
}

/** Claude calling a tool; returns the tool_use id for `toolResult`. */
async function* callTool(turn: Turn, name: string, input: Record<string, unknown>): AsyncGenerator<SDKMessage, string> {
  const line = turn.w.toolUse(name, input)
  const { content } = line.message as { content: Array<{ id: string }> }
  turn.log(line)
  yield assistant(turn, content, 'tool_use')
  return content[0].id
}

function toolResult(turn: Turn, id: string, name: string, content: string): SDKUserMessage {
  turn.log(turn.w.toolResult({ message: { content: [{ id }] } }, content))
  return {
    type: 'user',
    message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content }] },
    parent_tool_use_id: null,
    tool_use_result: name === 'Bash' ? { stdout: content, stderr: '', interrupted: false } : content,
    uuid: randomUUID(),
    session_id: turn.sessionId,
  }
}

function result(turn: Turn, text: string, isError = false): SDKResultMessage {
  return { ...resultBase(turn), subtype: 'success', is_error: isError, result: text, terminal_reason: 'completed' } as SDKResultMessage
}

function resultBase(turn: Turn) {
  return {
    type: 'result' as const,
    duration_ms: 1,
    duration_api_ms: 1,
    num_turns: 1,
    stop_reason: 'end_turn',
    total_cost_usd: 0,
    usage: usage(),
    modelUsage: {},
    permission_denials: [],
    uuid: randomUUID(),
    session_id: turn.sessionId,
  }
}

/** The turn ended by `interrupt()`: the transcript says so, as Claude Code's does. */
function* interrupted(turn: Turn, reason: 'aborted_streaming' | 'aborted_tools'): Generator<SDKMessage, void> {
  turn.log(turn.w.user('[Request interrupted by user]'))
  yield { ...resultBase(turn), subtype: 'error_during_execution', is_error: true, stop_reason: null, errors: ['Request interrupted by user'], terminal_reason: reason } as SDKResultMessage
}

/** Waits for the answer to a permission request, or for the turn to be interrupted (then undefined). */
async function ask(turn: Turn, toolUseID: string, tool: string, input: Record<string, unknown>): Promise<PermissionResult | undefined | null> {
  const { canUseTool } = turn.options
  if (!canUseTool) return { behavior: 'deny', message: 'No permission handler is set.' }
  const aborted = pause(Infinity, turn.signal).then(() => undefined)
  return Promise.race([canUseTool(tool, input, { signal: turn.signal, toolUseID, requestId: randomUUID(), suggestions: [{ type: 'addRules', rules: [{ toolName: tool }], behavior: 'allow', destination: 'session' }] }), aborted])
}

const deniedBy = (r: PermissionResult) => (r.behavior === 'deny' ? r.message : '')

/** The `wide` scenario's content: things that do not fit 360 px unless the page lets them wrap or scroll in their own box. */
export const WIDE_WORD = 'W'.repeat(200)
const WIDE_DIR = 'src/features/very-long-folder-name/another-very-long-folder-name/yet-another-long-folder-name'
const WIDE_COMMAND = 'npm run test -- --reporter=verbose --coverage --testPathPattern=src/features/very-long-folder-name/another-very-long-folder-name'
export const WIDE_CODE = 'const wideLineInsideTheCodeBlock = computeSomethingVeryLong(argumentNumberOne, argumentNumberTwo, argumentNumberThree)'
const WIDE_REPLY = [
  `Here is a long word: ${WIDE_WORD}`,
  'A path: C:/work/projects/very-long-folder-name/another-very-long-folder-name/file-with-a-long-name.test.tsx',
  'A link: https://example.com/a/very/long/address/that/has/no/spaces/and/keeps/going/and/going/until/it/is/wider/than/a/phone?query=1234567890',
  ['| Column one | Column two | Column three |', '| --- | --- | --- |', '| a long cell value number one | a long cell value number two | a long cell value number three |'].join('\n'),
  ['```ts', WIDE_CODE, '```'].join('\n'),
].join('\n\n')

const SCRIPTS: Record<string, Script> = {
  async *reply(turn) {
    yield* say(turn, 'Hello. This is the fake Claude: nothing here costs tokens.')
    yield result(turn, 'Hello. This is the fake Claude: nothing here costs tokens.')
  },

  async *wide(turn) {
    const read = yield* callTool(turn, 'Read', { file_path: path.join(FIXTURE_CWD, WIDE_DIR, 'README.md') })
    yield toolResult(turn, read, 'Read', '# Playground')
    const bash = yield* callTool(turn, 'Bash', { command: WIDE_COMMAND, description: 'Run the long command' })
    yield toolResult(turn, bash, 'Bash', 'ok')
    yield* say(turn, WIDE_REPLY)
    yield result(turn, WIDE_REPLY)
  },

  async *tools(turn) {
    // A session started with a tool list (`options.tools`, read-only conversations) can use no other tool, as with the CLI: Claude says what it has.
    const only = Array.isArray(turn.options.tools) ? turn.options.tools : undefined
    const allowed = (name: string) => !only || only.includes(name)
    if (allowed('Read')) {
      const read = yield* callTool(turn, 'Read', { file_path: path.join(FIXTURE_CWD, 'README.md') })
      if (turn.stepMs && (await pause(turn.stepMs, turn.signal))) return yield* interrupted(turn, 'aborted_tools')
      yield toolResult(turn, read, 'Read', '# Playground\n\nA sandbox project.')
    }
    if (allowed('Edit')) {
      const edit = yield* callTool(turn, 'Edit', { file_path: path.join(FIXTURE_CWD, 'README.md'), old_string: 'A sandbox project.', new_string: 'A sandbox project for tests.' })
      if (turn.stepMs && (await pause(turn.stepMs, turn.signal))) return yield* interrupted(turn, 'aborted_tools')
      yield toolResult(turn, edit, 'Edit', 'The file README.md has been updated.')
    }
    if (allowed('Bash')) {
      const bash = yield* callTool(turn, 'Bash', { command: 'npm test', description: 'Run the tests' })
      if (turn.stepMs && (await pause(turn.stepMs, turn.signal))) return yield* interrupted(turn, 'aborted_tools')
      yield toolResult(turn, bash, 'Bash', 'Tests: 12 passed')
    }
    const finish = only ? `Tools available here: ${only.join(', ')}. Nothing was changed.` : REPLIES.finish
    yield* say(turn, finish)
    yield result(turn, finish)
  },

  async *permission(turn) {
    const id = yield* callTool(turn, 'Bash', { command: 'npm test' })
    const answer = await ask(turn, id, 'Bash', { command: 'npm test' })
    if (!answer) return yield* interrupted(turn, 'aborted_tools')
    if (answer.behavior === 'allow') {
      yield toolResult(turn, id, 'Bash', 'Tests: 12 passed')
      yield* say(turn, 'I ran the tests and they pass.')
      return yield result(turn, 'I ran the tests and they pass.')
    }
    yield toolResult(turn, id, 'Bash', `The user doesn't want to proceed with this tool use. ${deniedBy(answer)}`)
    const text = `Understood, I did not run the tests. ${deniedBy(answer)}`.trim()
    yield* say(turn, text)
    yield result(turn, text)
  },

  async *edit(turn) {
    const input = {
      file_path: path.join(FIXTURE_CWD, 'README.md'),
      old_string: Array.from({ length: 30 }, (_, i) => `old line ${i + 1}`).join('\n'),
      new_string: Array.from({ length: 30 }, (_, i) => `new line ${i + 1}`).join('\n'),
    }
    const id = yield* callTool(turn, 'Edit', input)
    const answer = await ask(turn, id, 'Edit', input)
    if (!answer) return yield* interrupted(turn, 'aborted_tools')
    if (answer.behavior === 'allow') {
      yield toolResult(turn, id, 'Edit', 'The file README.md has been updated.')
      yield* say(turn, 'I made the change.')
      return yield result(turn, 'I made the change.')
    }
    yield toolResult(turn, id, 'Edit', `The user doesn't want to proceed with this tool use. ${deniedBy(answer)}`)
    const text = `Understood, I did not edit the file. ${deniedBy(answer)}`.trim()
    yield* say(turn, text)
    yield result(turn, text)
  },

  async *three(turn) {
    const inputs = ['npm test', 'npm run lint', 'npm run build'].map((command) => ({ command }))
    const ids: string[] = []
    for (const input of inputs) ids.push(yield* callTool(turn, 'Bash', input))
    const answers = await Promise.all(inputs.map((input, i) => ask(turn, ids[i]!, 'Bash', input)))
    if (answers.some((answer) => !answer)) return yield* interrupted(turn, 'aborted_tools')
    for (const [i, answer] of answers.entries()) {
      yield toolResult(turn, ids[i]!, 'Bash', answer!.behavior === 'allow' ? 'ok' : `The user doesn't want to proceed with this tool use. ${deniedBy(answer!)}`)
    }
    yield* say(turn, 'All three are answered.')
    yield result(turn, 'All three are answered.')
  },

  async *question(turn) {
    const questions = [
      { question: 'Which layout do you want?', header: 'Layout', multiSelect: false, options: [{ label: 'Keep it', description: 'Keep the current layout' }, { label: 'Split it', description: 'Split the page in two' }] },
      { question: 'Which checks should run?', header: 'Checks', multiSelect: true, options: [{ label: 'Lint', description: 'Run the linter' }, { label: 'Tests', description: 'Run the tests' }, { label: 'Types', description: 'Run the type check' }] },
    ]
    const id = yield* callTool(turn, 'AskUserQuestion', { questions })
    const answer = await ask(turn, id, 'AskUserQuestion', { questions })
    if (!answer) return yield* interrupted(turn, 'aborted_tools')
    if (answer.behavior === 'deny') {
      yield toolResult(turn, id, 'AskUserQuestion', `The user doesn't want to answer. ${answer.message}`)
      const text = 'Understood, I will carry on without asking.'
      yield* say(turn, text)
      return yield result(turn, text)
    }
    const answers = (answer.updatedInput?.answers ?? {}) as Record<string, string>
    yield toolResult(turn, id, 'AskUserQuestion', `User has answered your questions: ${JSON.stringify(answers)}`)
    const text = `Thanks. You answered: ${Object.entries(answers).map(([q, a]) => `${q} ${a}`).join('; ') || 'nothing'}.`
    yield* say(turn, text)
    yield result(turn, text)
  },

  async *'ask-text'(turn) {
    yield* say(turn, REPLIES.ask)
    yield result(turn, REPLIES.ask)
  },

  async *error(turn) {
    const line = turn.w.text(USAGE_LIMIT)
    turn.log(line)
    yield { ...assistant(turn, [{ type: 'text', text: USAGE_LIMIT }], 'end_turn'), error: 'rate_limit' } as SDKAssistantMessage
    yield result(turn, USAGE_LIMIT, true)
  },

  async *long(turn) {
    const words = Array.from({ length: LONG_DELTAS }, (_, i) => `word${i + 1} `)
    for (const word of words) {
      if (await pause(turn.longMs / LONG_DELTAS, turn.signal)) return yield* interrupted(turn, 'aborted_streaming')
      if (turn.partial) yield delta(turn, word)
    }
    const text = words.join('').trim()
    turn.log(turn.w.text(text))
    yield assistant(turn, [{ type: 'text', text }], 'end_turn')
    yield result(turn, text)
  },

  async *slow(turn) {
    yield* callTool(turn, 'Bash', { command: 'sleep 600', description: 'Wait' })
    await pause(Infinity, turn.signal)
    yield* interrupted(turn, 'aborted_tools')
  },

  async *plan(turn) {
    const plan = '1. Read the code\n2. Fix it'
    const id = yield* callTool(turn, 'ExitPlanMode', { plan })
    const answer = await ask(turn, id, 'ExitPlanMode', { plan })
    if (!answer) return yield* interrupted(turn, 'aborted_tools')
    if (answer.behavior === 'allow') {
      yield toolResult(turn, id, 'ExitPlanMode', 'User has approved your plan. You can now start coding.')
      const text = 'Plan approved. Starting with step 1.'
      yield* say(turn, text)
      return yield result(turn, text)
    }
    yield toolResult(turn, id, 'ExitPlanMode', `The user doesn't want to proceed with this plan. ${answer.message}`)
    const text = `Understood, I will change the plan. ${answer.message}`.trim()
    yield* say(turn, text)
    yield result(turn, text)
  },
}

function textOf(message: SDKUserMessage): string {
  const { content } = message.message
  if (typeof content === 'string') return content
  return content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('\n')
}

async function* messagesOf(prompt: FakeQueryParams['prompt']): AsyncGenerator<SDKUserMessage, void> {
  if (typeof prompt !== 'string') return yield* prompt
  yield { type: 'user', message: { role: 'user', content: prompt }, parent_tool_use_id: null }
}

/** Where this session's transcript goes: under the account's `CLAUDE_CONFIG_DIR` when the app set one (T21.03), else the Claude home the app was started with. */
function transcriptFile(sessionId: string, cwd: string, env: Record<string, string | undefined>): string {
  const home = env.CLAUDE_CONFIG_DIR || env.CC_CLAUDE_HOME
  requireTempFolder(home)
  const dir = path.join(home as string, 'projects', projectDirName(cwd))
  mkdirSync(dir, { recursive: true })
  return path.join(dir, `${sessionId}.jsonl`)
}

/** A stand-in for `query()`: same arguments, same shape of result. Only the control calls the manager uses are scripted. */
export function fakeQuery({ prompt, options = {} }: FakeQueryParams): Query {
  const sessionId = options.resume ?? options.sessionId ?? randomUUID()
  const cwd = options.cwd ?? FIXTURE_CWD
  const file = transcriptFile(sessionId, cwd, { ...process.env, ...options.env })
  if (process.env.CC_FAKE_SDK_ENV_LOG) appendFileSync(process.env.CC_FAKE_SDK_ENV_LOG, JSON.stringify({ configDir: options.env?.CLAUDE_CONFIG_DIR ?? null }) + '\n')
  let mode: string = options.permissionMode ?? 'default'
  let model: string = options.model ?? FAKE_MODEL
  let closed = false
  let current: AbortController | undefined
  const stub = (options.env ?? process.env).CC_FAKE_SDK_PROCESS
  if (stub && options.spawnClaudeCodeProcess) {
    // The Node on PATH, not this process's executable (the helper is Electron's binary): the spawner drops ELECTRON_RUN_AS_NODE (T17.05).
    options.spawnClaudeCodeProcess({ command: 'node', args: [stub, 'work #scenario:slow', '--session-id', randomUUID()], cwd, env: options.env ?? process.env, signal: new AbortController().signal })
  }

  async function* run(): AsyncGenerator<SDKMessage, void> {
    for await (const message of messagesOf(prompt)) {
      if (closed) return
      const text = textOf(message)
      const name = [...text.matchAll(/#scenario:([\w-]+)/g)].at(-1)?.[1] ?? 'reply'
      const control = (current = new AbortController())
      const w = transcriptWriter({ sessionId, cwd, parentUuid: existsSync(file) ? (lastEntry(file)?.uuid ?? null) : null })
      const turn: Turn = {
        sessionId,
        signal: control.signal,
        options,
        partial: options.includePartialMessages === true,
        stepMs: Number(/#step-ms:(\d+)/.exec(text)?.[1] ?? 0),
        longMs: Number(/#long-ms:(\d+)/.exec(text)?.[1] ?? LONG_MS),
        log: (...lines) => appendLines(file, lines),
        w,
        model: () => model,
      }
      turn.log(w.user(text))
      yield {
        type: 'system',
        subtype: 'init',
        apiKeySource: 'none',
        claude_code_version: VERSION,
        cwd,
        tools: ['Read', 'Edit', 'Bash', 'AskUserQuestion', 'ExitPlanMode'],
        mcp_servers: [],
        model,
        permissionMode: mode,
        slash_commands: [],
        output_style: 'default',
        skills: [],
        plugins: [],
        uuid: randomUUID(),
        session_id: sessionId,
      } as SDKMessage
      yield* (SCRIPTS[name] ?? SCRIPTS.reply)(turn, text)
      current = undefined
    }
  }

  const generator = run()
  return Object.assign(generator, {
    interrupt: async () => {
      current?.abort()
      return undefined
    },
    setPermissionMode: async (next: string) => {
      mode = next
    },
    setModel: async (next?: string) => {
      if (next === REJECTED_MODEL) throw new Error(`There's an issue with the selected model (${next}). It may not exist or you may not have access to it.`)
      model = next ?? FAKE_MODEL
    },
    supportedModels: async () => MODELS,
    close: () => {
      closed = true
      current?.abort()
    },
  }) as unknown as Query
}
