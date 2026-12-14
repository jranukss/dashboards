import { mkdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { withFixtureEnv } from '../../tests/fixtures/sandbox.ts'
import { describeTool, findTranscript, firstUserMessage, readConversation, readTranscriptTail, TAIL_BYTES, transcriptRoots } from './transcript.ts'

const fixture = withFixtureEnv()
afterAll(() => rmSync(fixture.root, { recursive: true, force: true }))

describe('describeTool', () => {
  it('AC 6: a Read of C:\\x\\calc.py is "Reading calc.py"', () => {
    expect(describeTool('Read', { file_path: 'C:\\x\\calc.py' })).toBe('Reading calc.py')
  })

  it('names edits by file, on either kind of path', () => {
    expect(describeTool('Edit', { file_path: 'C:\\x\\calc.py' })).toBe('Editing calc.py')
    expect(describeTool('MultiEdit', { file_path: '/home/x/calc.py' })).toBe('Editing calc.py')
    expect(describeTool('Write', {})).toBe('Editing a file')
    expect(describeTool('Read')).toBe('Reading a file')
  })

  it('names commands by their first line, cut at 48 characters', () => {
    expect(describeTool('Bash', { command: 'npm test' })).toBe('Running npm test')
    expect(describeTool('PowerShell', { command: 'Get-ChildItem\nWrite-Output done' })).toBe('Running Get-ChildItem')
    expect(describeTool('Bash', { command: 'x'.repeat(80) })).toBe(`Running ${'x'.repeat(48)}`)
  })

  it('names searches, the web and anything else', () => {
    expect(describeTool('Grep', { pattern: 'TODO' })).toBe('Searching for TODO')
    expect(describeTool('Glob', { pattern: '**/*.ts' })).toBe('Searching for **/*.ts')
    expect(describeTool('WebFetch', { url: 'https://example.com' })).toBe('Searching the web')
    expect(describeTool('WebSearch', { query: 'x' })).toBe('Searching the web')
    expect(describeTool('TodoWrite', {})).toBe('Using TodoWrite')
  })
})

describe('findTranscript', () => {
  it('finds a session under any project folder, and keeps finding it once cached', async () => {
    const file = await findTranscript('fx-finished', fixture.claudeHome)
    expect(file && path.basename(file)).toBe('fx-finished.jsonl')
    expect(await findTranscript('fx-finished', fixture.claudeHome)).toBe(file)
  })

  it('looks again when the cached file has moved', async () => {
    const file = (await findTranscript('fx-working', fixture.claudeHome))!
    const moved = path.join(fixture.claudeHome, 'projects', 'C--elsewhere')
    rmSync(moved, { recursive: true, force: true })
    renameSync(path.dirname(file), moved)
    try {
      expect(await findTranscript('fx-working', fixture.claudeHome)).toBe(path.join(moved, 'fx-working.jsonl'))
    } finally {
      renameSync(moved, path.dirname(file))
    }
  })

  it('is undefined for a session Claude has not saved, and for ids that are not plain names', async () => {
    expect(await findTranscript('not-saved-yet', fixture.claudeHome)).toBeUndefined()
    expect(await findTranscript('..\\..\\secrets', fixture.claudeHome)).toBeUndefined()
    expect(await findTranscript('../fx-finished', fixture.claudeHome)).toBeUndefined()
    expect(await findTranscript('fx-finished', path.join(fixture.root, 'no-home'))).toBeUndefined()
  })
})

describe('findTranscript across homes (T21.04)', () => {
  const homes = path.join(fixture.root, 't2104-homes')
  const system = path.join(homes, 'system')
  const work = path.join(homes, 'work')
  const old = path.join(homes, 'old')
  const missing = path.join(homes, 'not-made-yet')
  const save = (home: string, id: string) => {
    mkdirSync(path.join(home, 'projects', 'C--p'), { recursive: true })
    writeFileSync(path.join(home, 'projects', 'C--p', `${id}.jsonl`), '{}\n')
  }
  save(system, 't2104-system')
  save(work, 't2104-work')
  mkdirSync(old, { recursive: true })

  it('AC 4: finds a transcript that exists only under an account home', async () => {
    const file = await findTranscript('t2104-work', [system, work, old])
    expect(file).toBe(path.join(work, 'projects', 'C--p', 't2104-work.jsonl'))
    expect(await findTranscript('t2104-system', [system, work, old])).toBe(path.join(system, 'projects', 'C--p', 't2104-system.jsonl'))
    expect(await findTranscript('t2104-work', system)).toBeUndefined()
  })

  it('AC 4: lists a projects folder once when two homes reach it through a link', async () => {
    const linked = path.join(homes, 'linked')
    mkdirSync(linked, { recursive: true })
    symlinkSync(path.join(system, 'projects'), path.join(linked, 'projects'), 'junction')
    expect(await transcriptRoots([system, linked, work])).toEqual([path.join(system, 'projects'), path.join(work, 'projects')])
    expect(await findTranscript('t2104-system', [linked, system])).toBe(path.join(linked, 'projects', 'C--p', 't2104-system.jsonl'))
  })

  it('CR21.01-02: skips a home that is not made yet, and one without a projects folder', async () => {
    expect(await transcriptRoots([missing, old, system])).toEqual([path.join(system, 'projects')])
    expect(await findTranscript('t2104-system', [missing, old, system])).toBe(path.join(system, 'projects', 'C--p', 't2104-system.jsonl'))
    expect(await findTranscript('t2104-system', [missing, old])).toBeUndefined()
  })
})

describe('readTranscriptTail', () => {
  it('reads the last text, the turn state, the desktop flag and the file time', async () => {
    const info = await readTranscriptTail((await findTranscript('fx-finished', fixture.claudeHome))!)
    expect(info).toMatchObject({ endedTurn: true, turns: 2, activity: 'Writing a reply', lastText: 'Done. I updated the checklist, added the two missing steps and ran the tests; they pass.' })
    expect(info.lastActivityAt).toBeGreaterThan(0)
  })

  it('a background transcript mid-turn is not desktop and has not ended its turn', async () => {
    const info = await readTranscriptTail((await findTranscript('fx-working', fixture.claudeHome))!)
    expect(info).toMatchObject({ endedTurn: false, turns: 2, activity: 'Editing calendar.ts', lastText: 'I will look at how the calendar is loaded first.' })
  })

  it('AC 5: a half-written last line is ignored, never thrown on', async () => {
    const info = await readTranscriptTail((await findTranscript('fx-half-written', fixture.claudeHome))!)
    expect(info).toMatchObject({ endedTurn: false, turns: 1, activity: 'Reading README.md' })
  })

  it('reads only the end of a large transcript and skips lines that are not JSON', async () => {
    const file = path.join(fixture.root, 'big.jsonl')
    const filler = JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: 'C:\\x\\old.py' } }] } })
    const last = JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'All done.' }] } })
    const count = Math.ceil((TAIL_BYTES * 2) / filler.length)
    writeFileSync(file, `${filler}\n`.repeat(count) + 'not json\n' + `${last}\n`)
    const info = await readTranscriptTail(file)
    expect(info.turns).toBeLessThan(count / 1.5)
    expect(info).toMatchObject({ endedTurn: true, lastText: 'All done.' })
  })
})

describe('firstUserMessage', () => {
  const line = (entry: object) => JSON.stringify(entry)
  const write = (name: string, lines: string[]) => {
    const file = path.join(fixture.root, name)
    writeFileSync(file, lines.map((l) => `${l}\n`).join(''))
    return file
  }

  it('is the first real user message, trimmed, from the fixture transcript', async () => {
    expect(await firstUserMessage((await findTranscript('fx-working', fixture.claudeHome))!)).toBe('Wire the calendar refresh to the Refresh button on Home.')
  })

  it('skips meta entries, tool results and lines that are not JSON, and joins text blocks', async () => {
    const file = write('first.jsonl', [
      'not json',
      line({ type: 'user', isMeta: true, message: { role: 'user', content: 'caveat' } }),
      line({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', content: 'x' }] } }),
      line({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: '  Fix the bug ' }, { type: 'text', text: 'in calc.py' }] } }),
      line({ type: 'user', message: { role: 'user', content: 'a later message' } }),
    ])
    expect(await firstUserMessage(file)).toBe('Fix the bug \nin calc.py')
  })

  it('is undefined before a user message is saved', async () => {
    expect(await firstUserMessage(write('empty.jsonl', [line({ type: 'permission-mode' })]))).toBeUndefined()
  })
})

describe('readConversation', () => {
  const at = (n: number) => new Date(Date.UTC(2026, 9, 26, 9, 0, n)).toISOString()
  const entry = (type: 'user' | 'assistant', content: unknown, n: number, extra: object = {}) => JSON.stringify({ type, timestamp: at(n), message: { role: type, content }, ...extra })
  const write = (name: string, lines: string[]) => {
    const file = path.join(fixture.root, name)
    writeFileSync(file, lines.join('\n') + '\n')
    return file
  }

  it('keeps what was said, with the last text of a turn as its answer, and leaves out tools and meta entries', async () => {
    const file = write(
      'conversation.jsonl',
      [
        'not json',
        entry('user', 'caveat', 0, { isMeta: true }),
        entry('user', ' First question ', 1),
        entry('assistant', [{ type: 'text', text: 'Let me look.' }, { type: 'tool_use', name: 'Read', input: {} }], 2),
        entry('user', [{ type: 'tool_result', content: 'file text' }], 3),
        entry('assistant', [{ type: 'text', text: 'Side note' }], 4, { isSidechain: true }),
        entry('assistant', [{ type: 'text', text: 'The answer.' }], 5),
        entry('user', [{ type: 'text', text: 'Second' }, { type: 'text', text: 'question' }], 6),
        '{"type":"assistant","timestamp":"half',
      ],
    )
    expect(await readConversation(file)).toEqual([
      { from: 'you', text: 'First question', at: Date.parse(at(1)) },
      { from: 'claude', text: 'The answer.', at: Date.parse(at(5)) },
      { from: 'you', text: 'Second\nquestion', at: Date.parse(at(6)) },
    ])
  })
})
