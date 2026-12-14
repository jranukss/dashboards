import { spawn } from 'node:child_process'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { NEEDS_INPUT, projectDirName } from './claude-lines.mjs'
import { makeSandboxProject, STUB_CLAUDE, tempFolder } from './sandbox.ts'

interface Run {
  code: number | null
  stdout: string
  stderr: string
}

let home = ''
let project = ''
beforeEach(() => {
  home = tempFolder('cc-stub-home-')
  project = makeSandboxProject()
})
afterEach(() => {
  rmSync(home, { recursive: true, force: true })
  rmSync(path.dirname(project), { recursive: true, force: true })
})

function stub(args: string[], stdin: string, env: Record<string, string | undefined> = { CC_CLAUDE_HOME: home }): Promise<Run> {
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, [STUB_CLAUDE, ...args], { cwd: project, env: { ...process.env, ...env }, windowsHide: true })
    let stdout = ''
    let stderr = ''
    proc.stdout.on('data', (d) => (stdout += d))
    proc.stderr.on('data', (d) => (stderr += d))
    proc.on('error', reject)
    proc.on('close', (code) => resolve({ code, stdout, stderr }))
    proc.stdin.end(stdin)
  })
}

const transcriptFile = (id: string) => path.join(home, 'projects', projectDirName(project), `${id}.jsonl`)
const lines = (id: string) =>
  readFileSync(transcriptFile(id), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l))
const lastText = (id: string): string =>
  lines(id)
    .filter((l) => l.type === 'assistant')
    .flatMap((l) => l.message.content)
    .filter((c: { type: string }) => c.type === 'text')
    .at(-1).text
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`
const json = (run: Run) => JSON.parse(run.stdout.trim())

describe('stub claude', () => {
  it("T21.03 CLAUDE_CONFIG_DIR wins over CC_CLAUDE_HOME: the transcript lands in the account home and the args log names it", async () => {
    const account = tempFolder('cc-stub-account-')
    const argsLog = path.join(account, 'args.jsonl')
    try {
      const run = await stub(['-p', '--output-format', 'json', '--session-id', id(1)], 'hello', { CC_CLAUDE_HOME: home, CLAUDE_CONFIG_DIR: account, CC_CLAUDE_ARGS_LOG: argsLog })
      expect(run.code).toBe(0)
      expect(existsSync(path.join(account, 'projects', projectDirName(project), `${id(1)}.jsonl`))).toBe(true)
      expect(existsSync(transcriptFile(id(1)))).toBe(false)
      expect(JSON.parse(readFileSync(argsLog, 'utf8').trim())).toMatchObject({ configDir: account })
    } finally {
      rmSync(account, { recursive: true, force: true })
    }
  })

  it('#scenario:ask writes a transcript for --session-id whose last text is a question (AC 2)', async () => {
    const run = await stub(['-p', '--output-format', 'json', '--session-id', id(1)], 'Pick a library #scenario:ask')
    expect(run.code).toBe(0)
    expect(lastText(id(1))).toMatch(/\?$/)
    expect(json(run)).toMatchObject({ type: 'result', subtype: 'success', is_error: false, session_id: id(1), result: lastText(id(1)) })
    expect(json(run).total_cost_usd).toBeGreaterThan(0)
    const [first] = lines(id(1))
    expect(first).toMatchObject({ type: 'user', sessionId: id(1), cwd: project, entrypoint: 'sdk-cli', message: { role: 'user', content: 'Pick a library #scenario:ask' } })
  })

  it('finishes by default, ending the turn with a summary', async () => {
    const run = await stub(['-p', '--output-format', 'json', '--session-id', id(2)], 'Tidy the README')
    expect(run.code).toBe(0)
    const last = lines(id(2)).at(-1)
    expect(last).toMatchObject({ type: 'assistant', message: { stop_reason: 'end_turn' } })
    expect(lastText(id(2))).not.toMatch(/\?$/)
    expect(lines(id(2)).some((l) => l.message?.content?.[0]?.type === 'tool_use')).toBe(true)
  })

  it('#scenario:needs-input ends with the marker', async () => {
    const run = await stub(['-p', '--output-format', 'json', '--session-id', id(3)], '#scenario:needs-input')
    expect(run.code).toBe(0)
    expect(lastText(id(3)).endsWith(NEEDS_INPUT)).toBe(true)
    expect(json(run).result.endsWith(NEEDS_INPUT)).toBe(true)
  })

  it('CC_CLAUDE_ARGS_LOG records the arguments and folder of every call (T10.02)', async () => {
    const log = path.join(home, 'args.jsonl')
    const env = { CC_CLAUDE_HOME: home, CC_CLAUDE_ARGS_LOG: log }
    await stub(['-p', '--model', 'opus', '--session-id', id(7)], 'First', env)
    await stub(['-p', '--resume', id(7)], 'Second', env)
    const calls = readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    expect(calls.map((c) => c.args)).toEqual([['-p', '--model', 'opus', '--session-id', id(7)], ['-p', '--resume', id(7)]])
    expect(path.resolve(calls[0].cwd).toLowerCase()).toBe(path.resolve(project).toLowerCase())
  })

  it('#scenario:error fails with exit code 1 and an error result', async () => {
    const run = await stub(['-p', '--output-format', 'json', '--session-id', id(4)], '#scenario:error')
    expect(run.code).toBe(1)
    expect(json(run)).toMatchObject({ is_error: true, subtype: 'error_during_execution', session_id: id(4) })
    expect(lines(id(4))).toHaveLength(1)
  })

  it('#scenario:error-midway works a step first, then fails with exit code 1', async () => {
    const run = await stub(['-p', '--output-format', 'json', '--session-id', id(8)], '#scenario:error-midway')
    expect(run.code).toBe(1)
    expect(json(run)).toMatchObject({ is_error: true, session_id: id(8) })
    expect(lines(id(8)).length).toBeGreaterThan(1)
  })

  it('#scenario:slow keeps running mid-step until killed (AC 3)', async () => {
    const proc = spawn(process.execPath, [STUB_CLAUDE, '-p', '--output-format', 'json', '--session-id', id(5)], { cwd: project, env: { ...process.env, CC_CLAUDE_HOME: home }, windowsHide: true })
    const exited = new Promise<number | null>((resolve) => proc.on('exit', (code) => resolve(code)))
    proc.stdin.end('Build it #scenario:slow')
    await expect.poll(() => existsSync(transcriptFile(id(5))) && lines(id(5)).at(-1)?.message?.stop_reason, { timeout: 5000 }).toBe('tool_use')
    await new Promise((r) => setTimeout(r, 1500))
    expect(proc.exitCode).toBeNull()
    proc.kill()
    await exited
    expect(proc.killed).toBe(true)
  })

  it('--resume appends to the same transcript, continuing its chain', async () => {
    await stub(['-p', '--output-format', 'json', '--session-id', id(6)], '#scenario:ask')
    const before = lines(id(6))
    const run = await stub(['-p', '--output-format', 'json', '--resume', id(6)], 'The small one')
    expect(run.code).toBe(0)
    const after = lines(id(6))
    expect(after.slice(0, before.length)).toEqual(before)
    expect(after[before.length]).toMatchObject({ type: 'user', parentUuid: before.at(-1).uuid, message: { content: 'The small one' } })
  })

  it('CC_STUB_RESUME_DELAY_MS delays the appended user line on --resume', async () => {
    await stub(['-p', '--output-format', 'json', '--session-id', id(9)], '#scenario:ask')
    const before = lines(id(9)).length
    const started = Date.now()
    const run = stub(['-p', '--output-format', 'json', '--resume', id(9)], 'Go', { CC_CLAUDE_HOME: home, CC_STUB_RESUME_DELAY_MS: '600' })
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(lines(id(9))).toHaveLength(before)
    expect((await run).code).toBe(0)
    expect(Date.now() - started).toBeGreaterThanOrEqual(550)
    expect(lines(id(9)).length).toBeGreaterThan(before)
  })

  it('--resume of an unknown session fails like claude does', async () => {
    const run = await stub(['-p', '--output-format', 'json', '--resume', id(7)], 'Hello')
    expect(run.code).toBe(1)
    expect(json(run)).toMatchObject({ is_error: true })
  })

  it('--json-schema echoes #reply as structured_output', async () => {
    const reply = { reply: 'Filed one note.', add: [{ client: 'Acme Corp', text: 'Launch moved.' }] }
    const run = await stub(['-p', '--output-format', 'json', '--session-id', id(8), '--json-schema', '{"type":"object"}'], `acme launch moved\n#reply:${JSON.stringify(reply)}`)
    expect(run.code).toBe(0)
    expect(json(run).structured_output).toEqual(reply)
  })

  it('--json-schema without #reply is an error, so a test that forgot it fails loudly', async () => {
    const run = await stub(['-p', '--output-format', 'json', '--session-id', id(9), '--json-schema', '{}'], 'hello')
    expect(run.code).toBe(1)
    expect(json(run).is_error).toBe(true)
  })

  it('takes the prompt as an argument, prints text without --output-format, and makes up a session id', async () => {
    const run = await stub(['-p', '--output-format', 'json', '--allowedTools', 'Read', 'Grep', '--model', 'sonnet'], 'Look around')
    expect(run.code).toBe(0)
    const sessionId = json(run).session_id
    expect(sessionId).toMatch(/^[0-9a-f-]{36}$/)
    expect(lines(sessionId)[0].message.content).toBe('Look around')
    const withArg = await stub(['-p', 'Tidy the README #scenario:ask'], '')
    expect(withArg.code).toBe(0)
    expect(withArg.stdout.trim()).toMatch(/\?$/)
  })

  it('refuses to run without CC_CLAUDE_HOME or with one outside the temp folder, writing nothing', async () => {
    const unset = await stub(['-p', '--session-id', id(1)], 'hi', { CC_CLAUDE_HOME: '' })
    expect(unset.code).toBe(2)
    expect(unset.stderr).toMatch(/CC_CLAUDE_HOME is not set/)
    const outside = await stub(['-p', '--session-id', id(1)], 'hi', { CC_CLAUDE_HOME: path.resolve(import.meta.dirname) })
    expect(outside.code).toBe(2)
    expect(outside.stderr).toMatch(/inside/)
    expect(existsSync(path.join(import.meta.dirname, 'projects'))).toBe(false)
  })

  it('T10.06 --system-prompt-file: logs the file text (UTF-8) and path, a missing file gives the real error, and CC_STUB_REJECT_PROMPT_FILE rejects the flag', async () => {
    const log = path.join(home, 'calls.jsonl')
    const file = path.join(home, 'prompt.txt')
    const text = 'café "x" ñ 🙂'
    writeFileSync(file, text, 'utf8')
    const ok = await stub(['-p', '--system-prompt-file', file, '--output-format', 'json'], 'hi', { CC_CLAUDE_HOME: home, CC_CLAUDE_ARGS_LOG: log })
    expect(ok.code).toBe(0)
    expect(JSON.parse(readFileSync(log, 'utf8').trim())).toMatchObject({ systemPrompt: text, systemPromptFile: file })

    const missing = await stub(['-p', '--system-prompt-file', path.join(home, 'nope.txt')], 'hi')
    expect(missing.code).toBe(1)
    expect(missing.stderr).toContain('Error: System prompt file not found:')

    const rejected = await stub(['-p', '--system-prompt-file', file], 'hi', { CC_CLAUDE_HOME: home, CC_STUB_REJECT_PROMPT_FILE: '1' })
    expect(rejected.code).toBe(1)
    expect(rejected.stderr).toContain("error: unknown option '--system-prompt-file'")
  })

  describe('T09.04 calendar calls (CC_STUB_CALENDAR)', () => {
    const LIST = 'mcp__claude_ai_Google_Calendar__list_events'
    const args = (n: number) => ['-p', '--output-format', 'json', '--tools', '', '--allowedTools', LIST, 'mcp__claude_ai_Google_Calendar__list_calendars', '--json-schema', '{}', '--session-id', id(n)]
    const toolNames = (n: number): string[] => lines(id(n)).flatMap((l) => (Array.isArray(l.message?.content) ? l.message.content : []).filter((c: { type: string }) => c.type === 'tool_use').map((c: { name: string }) => c.name))

    it('ok (the default) writes a list_events call to the transcript and answers three events with the local offset, with no #reply', async () => {
      const run = await stub(args(1), 'What is on today?')
      expect(run.code).toBe(0)
      expect(toolNames(1)).toEqual([LIST, 'StructuredOutput'])
      const { events } = json(run).structured_output
      expect(events).toHaveLength(3)
      for (const e of events) expect(e.start).toMatch(/T\d\d:\d\d:\d\d[+-]\d\d:\d\d$/)
      expect(events.every((e: { start: string; end: string }) => Date.parse(e.start) < Date.parse(e.end))).toBe(true)
    })

    it('notool answers with no list_events call in the transcript, and [] unless CC_STUB_CALENDAR_EVENTS says otherwise', async () => {
      const run = await stub(args(2), 'What is on today?', { CC_CLAUDE_HOME: home, CC_STUB_CALENDAR: 'notool' })
      expect(run.code).toBe(0)
      expect(toolNames(2)).toEqual(['StructuredOutput'])
      expect(json(run).structured_output).toEqual({ events: [] })

      const custom = JSON.stringify([{ title: 'X', start: 'a', end: 'b', joinUrl: '', meta: '' }])
      const again = await stub(args(3), 'x', { CC_CLAUDE_HOME: home, CC_STUB_CALENDAR: 'ok', CC_STUB_CALENDAR_EVENTS: custom })
      expect(json(again).structured_output.events).toEqual(JSON.parse(custom))
      expect(toolNames(3)).toContain(LIST)
    })

    it('error and disconnected fail with exit code 1', async () => {
      const error = await stub(args(4), 'x', { CC_CLAUDE_HOME: home, CC_STUB_CALENDAR: 'error' })
      expect(error.code).toBe(1)
      expect(json(error)).toMatchObject({ is_error: true })
      const off = await stub(args(5), 'x', { CC_CLAUDE_HOME: home, CC_STUB_CALENDAR: 'disconnected' })
      expect(off.code).toBe(1)
      expect(json(off).result).toMatch(/not connected/)
    })

    it('a call without the calendar tool is not a calendar call, and an unknown setting is refused', async () => {
      const plain = await stub(['-p', '--output-format', 'json', '--session-id', id(6)], 'Tidy', { CC_CLAUDE_HOME: home, CC_STUB_CALENDAR: 'error' })
      expect(plain.code).toBe(0)
      const unknown = await stub(args(7), 'x', { CC_CLAUDE_HOME: home, CC_STUB_CALENDAR: 'sometimes' })
      expect(unknown.code).toBe(2)
      expect(unknown.stderr).toMatch(/unknown CC_STUB_CALENDAR/)
    })
  })
})
