import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { STUB_CLAUDE, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { isAlive } from '../host/processes.ts'
import { buildArgs, printJson } from './cli.ts'
import type { ClaudeContext, PrintJsonOptions } from './cli.ts'

const scripts = mkdtempSync(path.join(os.tmpdir(), 'cc-cli-scripts-'))
afterAll(() => rmSync(scripts, { recursive: true, force: true }))

let home = ''
let dataDir = ''
let cwd = ''
let context: ClaudeContext
beforeEach(() => {
  home = tempFolder('cc-cli-home-')
  dataDir = tempFolder('cc-cli-data-')
  cwd = tempFolder('cc-cli-cwd-')
  context = { bin: STUB_CLAUDE, dataDir, env: { ...process.env, CC_CLAUDE_HOME: home } }
  return () => {
    for (const dir of [home, dataDir, cwd]) rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }
})

const options = (over: Partial<PrintJsonOptions> = {}): PrintJsonOptions => ({ cwd, prompt: 'hello', preset: 'lean', systemPrompt: 'Be brief', timeoutMs: 20_000, kind: 'test', ...over }) as PrintJsonOptions

/** A stand-in `claude` that writes `body` and records its arguments next to itself. */
function script(name: string, body: string): string {
  const file = path.join(scripts, `${name}.mjs`)
  writeFileSync(file, `import { writeFileSync } from 'node:fs'\nwriteFileSync(${JSON.stringify(file + '.args')}, JSON.stringify(process.argv.slice(2)))\n${body}`)
  return file
}
const recordedArgs = (file: string): string[] => JSON.parse(readFileSync(file + '.args', 'utf8'))

describe('printJson', () => {
  it('T01.08 resolves with the structured output of a schema call', async () => {
    const answer = await printJson(options({ prompt: '#reply:{"reply":"ok","add":[]}', schema: { type: 'object' } }), context)
    expect(answer.structuredOutput).toEqual({ reply: 'ok', add: [] })
    expect(answer.totalCostUsd).toBe(0.0042)
    expect(answer.sessionId).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('T01.08 resolves with the plain text when there is no schema', async () => {
    const answer = await printJson(options(), context)
    expect(answer.text).not.toBe('')
    expect(answer.structuredOutput).toBeUndefined()
  })

  it('T01.08 rejects with the stderr text when the output is not JSON and the exit code is 1', async () => {
    const bin = script('plain-fail', "console.log('not json'); console.error('Login expired. Run claude /login.'); process.exit(1)")
    await expect(printJson(options(), { ...context, bin })).rejects.toThrow('Login expired. Run claude /login.')
  })

  it('T01.08 rejects with the result text when the answer says is_error', async () => {
    await expect(printJson(options({ prompt: '#scenario:error' }), context)).rejects.toThrow('The stub was asked to fail')
  })

  it('T01.08 reads the last JSON line even when the output arrives in pieces and starts with noise', async () => {
    const result = JSON.stringify({ type: 'result', is_error: false, result: 'whole', total_cost_usd: 0.5, usage: { input_tokens: 3, output_tokens: 4 } })
    const bin = script('chunks', `console.log('warming up')\nprocess.stdout.write(${JSON.stringify(result.slice(0, 20))})\nawait new Promise((r) => setTimeout(r, 100))\nprocess.stdout.write(${JSON.stringify(result.slice(20) + '\n')})`)
    const answer = await printJson(options(), { ...context, bin })
    expect(answer.text).toBe('whole')
    expect(answer.totalCostUsd).toBe(0.5)
  })

  it('T01.08 says so when claude cannot be started', async () => {
    await expect(printJson(options(), { ...context, bin: path.join(scripts, 'missing.exe') })).rejects.toThrow(/Couldn't start Claude: ENOENT/)
  })

  it('T01.08 sends the prompt on stdin, not in the arguments', async () => {
    const bin = script('stdin', "let s = ''\nfor await (const c of process.stdin) s += c\nconsole.log(JSON.stringify({ type: 'result', is_error: false, result: s }))")
    const answer = await printJson(options({ prompt: 'a prompt & more' }), { ...context, bin })
    expect(answer.text).toBe('a prompt & more')
    expect(recordedArgs(bin)).not.toContain('a prompt & more')
  })

  it('T01.08 on timeout kills the process and rejects with the reason', async () => {
    const pidFile = path.join(scripts, 'slow.pid')
    const bin = script('slow', `import('node:fs').then((fs) => fs.writeFileSync(${JSON.stringify(pidFile)}, String(process.pid)))\nsetInterval(() => {}, 1000)`)
    const started = Date.now()
    await expect(printJson(options({ timeoutMs: 500 }), { ...context, bin })).rejects.toThrow("Claude didn't answer within 0.5 s")
    expect(Date.now() - started).toBeGreaterThanOrEqual(450)
    const pid = Number(readFileSync(pidFile, 'utf8'))
    expect(isAlive(pid)).toBe(false)
  })

  it('T01.08 rejects with the first 500 characters when the output is not JSON and stderr is empty', async () => {
    const bin = script('noisy', "process.stdout.write('x'.repeat(5000)); process.exit(1)")
    const error = await printJson(options(), { ...context, bin }).catch((e: Error) => e)
    expect((error as Error).message).toBe('x'.repeat(500) + '...')
  })

  it('T01.08 treats a non-zero exit as a failure even when a JSON result without is_error was printed', async () => {
    const bin = script('exit-code', "console.log(JSON.stringify({ type: 'result', is_error: false, result: 'half done' })); console.error('crashed'); process.exit(3)")
    await expect(printJson(options(), { ...context, bin })).rejects.toThrow('crashed')
  })

  it('T01.08 stops the process and rejects when the output passes 8 MB', async () => {
    const pidFile = path.join(scripts, 'flood.pid')
    const bin = script('flood', `import('node:fs').then((fs) => fs.writeFileSync(${JSON.stringify(pidFile)}, String(process.pid)))
setInterval(() => process.stdout.write('y'.repeat(1_000_000)), 10)`)
    await expect(printJson(options(), { ...context, bin })).rejects.toThrow('more than 8 MB')
    const pid = Number(readFileSync(pidFile, 'utf8'))
    expect(isAlive(pid)).toBe(false)
  }, 30_000)

  it('T01.08 on timeout the stub in #scenario:slow is stopped too', async () => {
    await expect(printJson(options({ prompt: '#scenario:slow', timeoutMs: 500 }), context)).rejects.toThrow(/within 0\.5 s/)
  })
})


describe('presets', () => {
  it('T01.08 lean without a system prompt is refused before anything is started', () => {
    expect(() => buildArgs({ preset: 'lean' })).toThrow(/system prompt/)
  })

  it('T01.08 lean has --strict-mcp-config and never --bare (R-NB-1)', async () => {
    const bin = script('lean', "console.log(JSON.stringify({ type: 'result', is_error: false, result: 'x' }))")
    await printJson(options({ preset: 'lean', systemPrompt: 'Be brief' }), { ...context, bin })
    const args = recordedArgs(bin)
    expect(args).toEqual(expect.arrayContaining(['-p', '--output-format', 'json', '--tools', '', '--strict-mcp-config', '--disable-slash-commands', '--system-prompt', 'Be brief']))
    expect(args).not.toContain('--bare')
  })

  it('T01.08 calendar allows only the two calendar tools and cannot use --strict-mcp-config', () => {
    const args = buildArgs({ preset: 'calendar' })
    expect(args.slice(args.indexOf('--allowedTools'))).toEqual(['--allowedTools', 'mcp__claude_ai_Google_Calendar__list_events', 'mcp__claude_ai_Google_Calendar__list_calendars'])
    expect(args).not.toContain('--strict-mcp-config')
    expect(args).not.toContain('--bare')
  })

  it('T01.08 chat allows the read-only tools; model and schema are passed as single arguments', () => {
    const args = buildArgs({ preset: 'chat', model: 'opus', schema: { type: 'object' }, args: ['--session-id', 'abc'] })
    expect(args).toEqual(['-p', '--output-format', 'json', '--allowedTools', 'Read', 'Glob', 'Grep', 'WebSearch', 'WebFetch', '--model', 'opus', '--json-schema', '{"type":"object"}', '--session-id', 'abc'])
  })
})

describe('the cost log', () => {
  it('T01.08 gets one line per call, failed ones too, with no prompt in it', async () => {
    await printJson(options({ kind: 'assistant', model: 'opus', prompt: 'secret note text' }), context)
    await printJson(options({ kind: 'calendar', prompt: '#scenario:error' }), context).catch(() => {})
    const raw = readFileSync(path.join(dataDir, 'logs', 'claude-calls.jsonl'), 'utf8')
    const lines = raw.trim().split('\n').map((l) => JSON.parse(l))
    expect(lines).toHaveLength(2)
    expect(lines[0]).toMatchObject({ kind: 'assistant', model: 'opus', total_cost_usd: 0.0042, input_tokens: 1200, output_tokens: 80 })
    expect(lines[1]).toMatchObject({ kind: 'calendar', model: null, total_cost_usd: 0 })
    expect(raw).not.toContain('secret note text')
  })

  it('T01.08 a call still answers when the log cannot be written', async () => {
    mkdirSync(path.join(dataDir, 'logs', 'claude-calls.jsonl'), { recursive: true })
    await expect(printJson(options(), context)).resolves.toMatchObject({ totalCostUsd: 0.0042 })
  })
})
