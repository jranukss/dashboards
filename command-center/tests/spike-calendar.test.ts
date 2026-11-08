import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { STUB_CLAUDE, tempFolder } from './fixtures/sandbox.ts'

const SCRIPT = path.resolve(import.meta.dirname, 'spikes', 'calendar.mjs')
const EXTRA = '#scenario:dup-usage #reply:{"events":[]}'

let home = ''
let out = ''
let callLog = ''
beforeEach(() => {
  home = tempFolder('cc-spike-home-')
  out = tempFolder('cc-spike-out-')
  callLog = path.join(out, 'calls.log')
  return () => {
    for (const dir of [home, out]) rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }
})

function spike(...args: string[]) {
  const run = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings=ExperimentalWarning', SCRIPT, ...args], {
    encoding: 'utf8',
    env: { ...process.env, CC_CLAUDE_BIN: STUB_CLAUDE, CC_CLAUDE_HOME: home, CC_CLAUDE_ARGS_LOG: callLog },
  })
  return { code: run.status, stdout: run.stdout, stderr: run.stderr }
}
const calls = (): number => (existsSync(callLog) ? readFileSync(callLog, 'utf8').trim().split('\n').length : 0)
const transcripts = (): string[] => readdirSync(out).filter((n) => n.endsWith('.jsonl'))

describe('spike calendar.mjs', () => {
  it('T09.06 counts a message the transcript carries three times once, with no MISMATCH', () => {
    const run = spike('--model', 'haiku', '--out', out, '--extra', EXTRA)
    expect(run.code).toBe(0)
    expect(run.stdout).toContain('tokens (transcript, each message id once): input 1200, cache write 0, cache read 0, output 80')
    expect(run.stdout).not.toContain('MISMATCH')
    const saved = readFileSync(path.join(out, transcripts()[0]!), 'utf8')
    expect(saved.split('\n').filter((l) => l.includes('"type":"assistant"'))).toHaveLength(3)
  })

  it('T09.06 prints MISMATCH when the transcript and the CLI result differ', () => {
    const run = spike('--model', 'haiku', '--out', out, '--extra', '#reply:{"events":[]}')
    expect(run.code).toBe(0)
    expect(run.stdout).toContain('MISMATCH')
  })

  it('T09.06 recounts a saved transcript', () => {
    const lines = [
      { type: 'assistant', message: { id: 'm1', usage: { input_tokens: 1, cache_creation_input_tokens: 10, cache_read_input_tokens: 100, output_tokens: 5 } } },
      { type: 'assistant', message: { id: 'm1', usage: { input_tokens: 1, cache_creation_input_tokens: 10, cache_read_input_tokens: 100, output_tokens: 5 } } },
      { type: 'assistant', message: { usage: { input_tokens: 2, cache_creation_input_tokens: 20, cache_read_input_tokens: 200, output_tokens: 7 } } },
      { type: 'assistant', message: { usage: { input_tokens: 2, cache_creation_input_tokens: 20, cache_read_input_tokens: 200, output_tokens: 7 } } },
    ]
    const file = path.join(out, 'saved.jsonl')
    mkdirSync(out, { recursive: true })
    writeFileSync(file, lines.map((l) => JSON.stringify(l)).join('\n'))
    const run = spike('--recount', file)
    expect(run.code).toBe(0)
    expect(run.stdout).toContain('input 5, cache write 50, cache read 500, output 19')
    expect(calls()).toBe(0)
  })

  it('T09.06 --repeat 2 runs two calls with two session ids and two transcripts, then prints the total', () => {
    const run = spike('--model', 'haiku', '--out', out, '--extra', EXTRA, '--repeat', '2')
    expect(run.code).toBe(0)
    const sessions = [...run.stdout.matchAll(/^session: (\S+)$/gm)].map((m) => m[1])
    expect(sessions).toHaveLength(2)
    expect(new Set(sessions).size).toBe(2)
    expect(transcripts()).toHaveLength(2)
    expect(calls()).toBe(2)
    expect(run.stdout).toMatch(/call 1: ok, wall time [\d.]+ s, total_cost_usd 0\.0042, cache write 0, cache read 0/)
    expect(run.stdout).toMatch(/call 2: ok,/)
    expect(run.stdout).toMatch(/total: wall time [\d.]+ s, total_cost_usd 0\.0084, cache write 0, cache read 0/)
  })

  it('T09.06 --repeat keeps going after a failed call and prints the failure', () => {
    const run = spike('--model', 'haiku', '--out', out, '--extra', '#scenario:error', '--repeat', '2')
    expect(run.code).toBe(1)
    expect(calls()).toBe(2)
    expect(run.stdout).toContain('call 2: FAILED')
  })

  it.each(['4', '0'])('T09.06 --repeat %s prints the usage line, exits 2 and calls nothing', (n) => {
    const run = spike('--model', 'haiku', '--out', out, '--extra', EXTRA, '--repeat', n)
    expect(run.code).toBe(2)
    expect(run.stderr).toContain('Usage: node tests/spikes/calendar.mjs')
    expect(calls()).toBe(0)
  })
})
