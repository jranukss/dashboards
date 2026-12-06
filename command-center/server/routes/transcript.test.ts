import { appendFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { STUB_CLAUDE, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { installFixtureStore } from '../../tests/fixtures/stores.ts'
import { createApp } from '../app.ts'
import { PAGE_SIZE, pageOf, stepOf } from '../claude/messages.ts'
import type { Line } from '../claude/messages.ts'
import { start } from '../main.ts'

let root = ''
let home = ''
let base = ''
let close: () => Promise<unknown>
const entry = (type: string, at: number, content: unknown, extra: object = {}) => JSON.stringify({ type, timestamp: new Date(at).toISOString(), message: { role: type, content }, ...extra }) + '\n'
const T0 = 1_792_000_000_000
const winPath = (...parts: string[]) => ['C:', ...parts].join(String.fromCharCode(92))

beforeAll(async () => {
  root = tempFolder('cc-transcript-route-')
  const dataDir = path.join(root, 'data')
  mkdirSync(dataDir)
  installFixtureStore('default', dataDir, path.join(root, 'sandbox'))
  home = tempFolder('cc-transcript-route-home-')
  const dir = path.join(home, 'projects', 'C--fixtures-playground')
  mkdirSync(dir, { recursive: true })
  // fx-working: 120 tool steps after one prompt, so the conversation has three pages.
  const lines = [entry('user', T0, 'Wire the calendar refresh')]
  for (let i = 0; i < 119; i++) lines.push(entry('assistant', T0 + (i + 1) * 1000, [{ type: 'tool_use', id: `t${i}`, name: 'Edit', input: { file_path: winPath('work', `file${i}.ts`), old_string: '{"secret":1}' } }]))
  lines.push(entry('user', T0 + 200_000, [{ type: 'tool_result', tool_use_id: 't0', content: 'ok' }]))
  lines.push(entry('assistant', T0 + 201_000, [{ type: 'thinking', thinking: 'hmm' }, { type: 'text', text: ' Done. ' }]))
  lines.push(entry('assistant', T0 + 202_000, [{ type: 'text', text: 'side' }], { isSidechain: true }))
  lines.push('{"type":"assistant","timestamp":"2026-1')
  writeFileSync(path.join(dir, 'fx-working.jsonl'), lines.join('') )
  const env = { ...process.env, CC_CLAUDE_BIN: STUB_CLAUDE, CC_CLAUDE_HOME: home }
  const server = await start({ appRoot: root, dataDir, port: 0 }, (config) => createApp({ ...config, env }))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  close = () => new Promise((resolve) => server.close(resolve))
})
afterAll(async () => {
  await close()
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

const get = (id: string, query = '', origin = base) => fetch(`${base}/api/tasks/${id}/transcript${query}`, { headers: { origin } })
const page = async (id: string, query = '') => (await (await get(id, query)).json()) as { lines: Line[]; earlier?: number; missing: boolean }

describe('T07.07 GET /api/tasks/:id/transcript', () => {
  it('answers the newest page first, tool steps as one line each, and pages back with the cursor (AC 4)', async () => {
    const newest = await page('t-working')
    expect(newest.lines).toHaveLength(PAGE_SIZE)
    expect(newest.lines.at(-1)).toMatchObject({ from: 'claude', text: 'Done.' })
    expect(newest.lines.filter((l) => l.from === 'tool').every((l) => /^Edited file\d+\.ts$/.test(l.text))).toBe(true)
    expect(JSON.stringify(newest)).not.toContain('secret')
    const before = await page('t-working', `?before=${newest.earlier}`)
    expect(before.lines.at(-1)!.i).toBe(newest.earlier! - 1)
    const first = await page('t-working', `?before=${before.earlier}`)
    expect(first.lines[0]).toMatchObject({ i: 0, from: 'you', text: 'Wire the calendar refresh' })
    expect(first.earlier).toBeUndefined()
  })

  it('keeps every line in its place while the transcript grows, and skips a half-written last line', async () => {
    const before = await page('t-working')
    appendFileSync(path.join(home, 'projects', 'C--fixtures-playground', 'fx-working.jsonl'), '\n' + entry('assistant', T0 + 300_000, [{ type: 'text', text: 'One more thing.' }]))
    const after = await page('t-working')
    expect(after.lines.at(-1)).toMatchObject({ text: 'One more thing.', i: before.lines.at(-1)!.i + 1 })
  })

  it('refuses a bad cursor, an unknown task and a request from another origin (negative)', async () => {
    expect((await get('t-working', '?before=-1')).status).toBe(400)
    expect((await get('t-working', '?before=abc')).status).toBe(400)
    expect((await get('nope')).status).toBe(404)
    expect((await get('t-working', '', 'http://evil.example')).status).toBe(403)
  })

  it('answers no lines for a task with no session, and missing for a session whose transcript is gone', async () => {
    expect(await page('t-onboarding')).toEqual({ lines: [], missing: false })
    expect(await page('t-needs-input')).toEqual({ lines: [], missing: true })
  })
})

describe('T07.07 messages', () => {
  it('stepOf reads like a person and never holds JSON', () => {
    expect(stepOf('Edit', { file_path: winPath('a', 'calc.py') })).toBe('Edited calc.py')
    expect(stepOf('Read', { file_path: '/a/b/README.md' })).toBe('Read README.md')
    expect(stepOf('Bash', { command: 'npm test\nrm -rf x' })).toBe('Ran npm test')
    expect(stepOf('Grep', { pattern: 'refresh' })).toBe('Searched for refresh')
    expect(stepOf('mcp__thing', { a: { b: 1 } })).toBe('Used mcp__thing')
  })

  it('pageOf: the last PAGE_SIZE lines, and where the page before ends', () => {
    const all: Line[] = Array.from({ length: 120 }, (_, i) => ({ i, from: 'tool', text: String(i), at: i }))
    expect(pageOf(all).lines.map((l) => l.i)[0]).toBe(70)
    expect(pageOf(all).earlier).toBe(70)
    expect(pageOf(all, 70).lines).toHaveLength(50)
    expect(pageOf(all, 20)).toEqual({ lines: all.slice(0, 20) })
    expect(pageOf(all, 9999).lines.at(-1)!.i).toBe(119)
  })
})
