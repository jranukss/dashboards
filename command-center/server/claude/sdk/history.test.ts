import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readHistory } from './history.ts'

let dir = ''
let file = ''
beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'cc-history-'))
  file = path.join(dir, 's.jsonl')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const at = (n: number) => new Date(Date.UTC(2026, 10, 22, 12, 0, n)).toISOString()
const user = (n: number, content: unknown) => ({ type: 'user', timestamp: at(n), message: { role: 'user', content } })
const assistant = (n: number, content: unknown[]) => ({ type: 'assistant', timestamp: at(n), message: { role: 'assistant', content } })
const write = (...entries: object[]) => writeFileSync(file, entries.map((e) => JSON.stringify(e)).join('\n') + '\n')

describe('readHistory', () => {
  it('turns lines into you, claude and activity items with ids that follow the transcript', async () => {
    write(user(1, 'Fix it'), assistant(2, [{ type: 'tool_use', id: 't1', name: 'Read', input: { file_path: 'C:\\x\\a.ts' } }]), assistant(3, [{ type: 'text', text: 'Done' }]))
    const page = await readHistory(file)
    expect(page.items).toEqual([
      { kind: 'you', id: 'h:0', at: Date.parse(at(1)), text: 'Fix it' },
      { kind: 'activity', id: 'h:1', at: Date.parse(at(2)), tool: 'Read', text: 'Read a.ts', done: true },
      { kind: 'claude', id: 'h:2', at: Date.parse(at(3)), text: 'Done' },
    ])
  })

  it.each(['[Request interrupted by user]', '[Request interrupted by user for tool use]'])('T16.19 the interrupt marker line %s becomes an interrupted result item, not a you item (BUG-099)', async (marker) => {
    write(user(1, 'Go'), assistant(2, [{ type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'sleep 600' } }]), user(3, [{ type: 'text', text: marker }]))
    const { items } = await readHistory(file)
    expect(items.map((i) => i.kind)).toEqual(['you', 'activity', 'result'])
    expect(items[2]).toEqual({ kind: 'result', id: 'h:2', at: Date.parse(at(3)), durationMs: 0, costUsd: 0, isError: false, interrupted: true })
  })

  it('T16.19 a message that only mentions the marker stays Juan\'s, and a string-content marker line counts too', async () => {
    write(user(1, 'Why does it say [Request interrupted by user]?'), user(2, '[Request interrupted by user]'))
    const { items } = await readHistory(file)
    expect(items.map((i) => i.kind)).toEqual(['you', 'result'])
  })

  it('T16.19 a tool result that carries the interrupt marker adds no failed step (BUG-099)', async () => {
    write(
      user(1, 'Go'),
      assistant(2, [{ type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'sleep 600' } }]),
      user(3, [{ type: 'tool_result', tool_use_id: 't1', is_error: true, content: '[Request interrupted by user for tool use]' }]),
      user(4, [{ type: 'text', text: '[Request interrupted by user for tool use]' }]),
    )
    const { items } = await readHistory(file)
    expect(items.map((i) => i.kind)).toEqual(['you', 'activity', 'result'])
    expect(items[1]).toMatchObject({ kind: 'activity', done: true })
    expect(items[1]).not.toHaveProperty('failed')
  })
})
