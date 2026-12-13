import { existsSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CanUseTool, Options, PermissionResult, SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import type { ChatItem } from '../../../shared/chat.ts'
import type { ClaudeSession, Project } from '../../../shared/model.ts'
import { fakeQuery } from '../../../tests/fixtures/fake-sdk.ts'
import { hostEnv } from '../../host/paths.ts'
import type { StoreBackend } from '../../store/backend.ts'
import { emptyStore, openStore } from '../../store/store.ts'
import type { Store } from '../../store/store.ts'
import { createOwned } from '../owned.ts'
import { createSessionLock } from '../sessions/lock.ts'
import { createChatManager } from './manager.ts'
import { createPromptRegistry, EDIT_TEXT_CAP, sanitise, UNREADABLE, type Receipt } from './prompts.ts'
import type { PendingPrompt, PromptRegistry } from './prompts.ts'
import type { QueryImpl } from './query.ts'
import type { ClaudeSpawner } from './spawn.ts'

let home = ''
let folder = ''
const stores: Store[] = []
beforeEach(() => {
  home = mkdtempSync(path.join(os.tmpdir(), 'cc-prm-home-'))
  folder = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), 'cc-prm-cwd-')))
})
afterEach(async () => {
  await Promise.all(stores.splice(0).map((s) => s.close()))
  rmSync(home, { recursive: true, force: true })
  rmSync(folder, { recursive: true, force: true })
})

const session = (over: Partial<ClaudeSession> = {}): ClaudeSession => ({
  id: 'a',
  claudeSessionId: 'claude-a',
  accountId: 'system',
  owner: { kind: 'project', projectId: 'p1' },
  cwd: folder,
  title: 'Chat',
  view: 'chat',
  permissionMode: 'default',
  state: 'idle',
  createdAt: 1,
  updatedAt: 1,
  rev: 1,
  ...over,
})

/** The manager on the fake SDK, in a fixture home and folder (tests check nothing is written to either). */
async function harness(over: Partial<ClaudeSession> = {}) {
  const project = { id: 'p1', name: 'Playground', folder } as Project
  const backend: StoreBackend = { load: async () => ({ ...emptyStore(), projects: [project], sessions: [session(over)] }), save: async () => {}, watch: () => () => {} }
  const store = await openStore(backend)
  stores.push(store)
  const host = hostEnv({ ...process.env, CC_CLAUDE_HOME: home })
  const items: ChatItem[] = []
  const calls: Options[] = []
  const modes: string[] = []
  const queryImpl = async (): Promise<QueryImpl> =>
    ((params: { prompt: string | AsyncIterable<SDKUserMessage>; options?: Options }) => {
      calls.push(params.options ?? {})
      const query = fakeQuery({ prompt: params.prompt, options: params.options })
      const setMode = query.setPermissionMode.bind(query)
      query.setPermissionMode = async (mode) => {
        modes.push(mode)
        await setMode(mode)
      }
      return query
    }) as unknown as QueryImpl
  const spawner = { spawn: vi.fn(), stop: vi.fn(async () => true), pid: undefined } as unknown as ClaudeSpawner
  const manager = createChatManager({
    store,
    dataDir: path.join(home, 'data'),
    lock: createSessionLock(),
    owned: createOwned({ store, host, startTime: async () => 1 }),
    host,
    onItem: (_id, item) => items.push(item),
    queryImpl,
    createSpawner: () => spawner,
    locate: () => ({ path: '/fake/claude', found: true }),
  })
  const record = () => store.get().sessions.find((s) => s.id === 'a')!
  const last = (kind: ChatItem['kind']) => [...items].reverse().find((i) => i.kind === kind)
  const waiting = async () => {
    await vi.waitFor(() => expect(manager.prompts('a')).toHaveLength(1))
    return manager.prompts('a')[0]!
  }
  return { manager, record, items, calls, modes, last, waiting, spawner }
}

/** True when `value` has a control character other than newline, a bidi control, or DEL. */
const hasControl = (value: string) => [...value].some((c) => {
  const n = c.codePointAt(0)!
  return (n < 0x20 && n !== 0x0a) || (n >= 0x7f && n <= 0x9f) || n === 0x202e
})

const text = (item: ChatItem | undefined) => (item && 'text' in item ? item.text : '')

/** A registry on its own, as the SDK calls it, with the changes it reports. */
function registry(cwd = folder) {
  const changes: Array<{ ids: string[]; line: string | undefined }> = []
  const modes: string[] = []
  const receipts: Receipt[] = []
  const reg: PromptRegistry = createPromptRegistry({
    onChange: (_s, pending, line) => changes.push({ ids: pending.map((p) => p.promptId), line }),
    onSettled: (_s, receipt) => receipts.push(receipt),
    setMode: async (_s, mode) => void modes.push(mode),
  })
  const ask = (tool: string, input: Record<string, unknown>, extra: Record<string, unknown> = {}, signal = new AbortController().signal) =>
    reg.canUseTool('s', cwd)(tool, input, { signal, toolUseID: 't', ...extra } as Parameters<CanUseTool>[2]) as Promise<PermissionResult | null>
  const only = () => reg.pending('s')[0]!
  return { reg, ask, only, changes, modes, receipts }
}

describe('prompts', () => {
  it('T15.05 AC1 a Bash request from Claude is held with its summary while the turn waits', async () => {
    const h = await harness()
    await h.manager.send('a', 'go #scenario:permission')
    const prompt = await h.waiting()
    expect(prompt).toMatchObject({ kind: 'permission', toolName: 'Bash', summary: 'npm test', allowAlways: true })
    expect(h.record()).toMatchObject({ state: 'waiting', question: 'Run `npm test`?' })
    // The turn has not ended and Claude has not answered.
    await new Promise((r) => setTimeout(r, 50))
    expect(h.items.some((i) => i.kind === 'result' || i.kind === 'claude')).toBe(false)
  })

  it('T15.05 AC2 allow once runs the tool and writes no rule; always sends the suggestion back', async () => {
    const h = await harness()
    await h.manager.send('a', 'go #scenario:permission')
    const once = await h.waiting()
    expect(await h.manager.answer('a', once.promptId, { allow: 'once' })).toEqual({ ok: true })
    await vi.waitFor(() => expect(text(h.last('claude'))).toContain('they pass'))
    expect(h.record()).toMatchObject({ state: 'idle' })
    expect(h.record().question).toBeUndefined()
    expect(existsSync(path.join(home, 'settings.json'))).toBe(false)
    expect(readdirSync(folder)).toEqual([])

    const r = registry()
    const waiting = r.ask('Bash', { command: 'npm test' }, { suggestions: [{ type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'npm test' }], behavior: 'allow', destination: 'localSettings' }] })
    const allowOnce = r.ask('Bash', { command: 'ls' })
    const [first, second] = r.reg.pending('s')
    expect(await r.reg.answer('s', second!.promptId, { allow: 'once' })).toEqual({ ok: true })
    expect(await allowOnce).toEqual({ behavior: 'allow', updatedInput: { command: 'ls' } })
    expect(await r.reg.answer('s', first!.promptId, { allow: 'always' })).toEqual({ ok: true })
    expect(await waiting).toEqual({
      behavior: 'allow',
      updatedInput: { command: 'npm test' },
      updatedPermissions: [{ type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'npm test' }], behavior: 'allow', destination: 'localSettings' }],
    })
  })

  it('T15.05 AC3 deny with a message reaches Claude and the turn goes on', async () => {
    const h = await harness()
    await h.manager.send('a', 'go #scenario:permission')
    const prompt = await h.waiting()
    await h.manager.answer('a', prompt.promptId, { deny: 'Use pnpm' })
    await vi.waitFor(() => expect(text(h.last('claude'))).toBe('Understood, I did not run the tests. Use pnpm'))
    expect(h.last('result')).toMatchObject({ isError: false })
    expect(h.record().state).toBe('idle')
  })

  it('T15.05 AC4 question answers map each question to a label, labels or typed text', async () => {
    const h = await harness()
    await h.manager.send('a', 'go #scenario:question')
    const prompt = await h.waiting()
    expect(prompt.kind).toBe('question')
    expect(h.record().question).toBe('Which layout do you want? (+1 more)')
    const reply = await h.manager.answer('a', prompt.promptId, { answers: { 'Which layout do you want?': 'Keep it', 'Which checks should run?': ['Lint', 'Tests'] } })
    expect(reply).toEqual({ ok: true })
    await vi.waitFor(() => expect(text(h.last('result') ? h.last('claude') : undefined)).toContain('Thanks'))

    // Typed "Other" text is the answer as it is, and Claude's own input comes back with it.
    const r = registry()
    const questions = [{ question: 'Which test runner?', header: 'Runner', multiSelect: false, options: [{ label: 'Jest', description: 'j' }] }]
    const result = r.ask('AskUserQuestion', { questions })
    await r.reg.answer('s', r.only().promptId, { answers: { 'Which test runner?': 'Vitest' }, response: 'thanks' })
    expect(await result).toEqual({ behavior: 'allow', updatedInput: { questions, answers: { 'Which test runner?': 'Vitest' }, response: 'thanks' } })
  })

  it('T15.05 AC4 the answers Claude gets for single, multi and typed answers are exact', async () => {
    const r = registry()
    const questions = [
      { question: 'One?', header: 'a', multiSelect: false, options: [{ label: 'A', description: '' }] },
      { question: 'Many?', header: 'b', multiSelect: true, options: [{ label: 'X', description: '' }, { label: 'Y', description: '' }] },
      { question: 'Other?', header: 'c', multiSelect: false, options: [{ label: 'Z', description: '' }] },
    ]
    const result = r.ask('AskUserQuestion', { questions })
    const answers = { 'One?': 'A', 'Many?': ['X', 'Y'], 'Other?': 'Vitest' }
    expect(await r.reg.answer('s', r.only().promptId, { answers })).toEqual({ ok: true })
    expect(await result).toMatchObject({ behavior: 'allow', updatedInput: { answers } })
  })

  it('T15.05 AC4 an answer for a question Claude did not ask, or a list for a single-select, is refused (negative)', async () => {
    const r = registry()
    const questions = [{ question: 'One?', header: 'a', multiSelect: false, options: [{ label: 'A', description: '' }] }]
    void r.ask('AskUserQuestion', { questions })
    const id = r.only().promptId
    expect(await r.reg.answer('s', id, { answers: { 'Nope?': 'A' } })).toMatchObject({ ok: false, status: 400 })
    expect(await r.reg.answer('s', id, { answers: { 'One?': ['A'] } })).toMatchObject({ ok: false, status: 400 })
    expect(await r.reg.answer('s', id, { allow: 'once' })).toMatchObject({ ok: false, status: 400 })
    expect(r.reg.pending('s')).toHaveLength(1)
  })

  it('T15.05 AC5 an aborted request disappears and the SDK gets null', async () => {
    const r = registry()
    const control = new AbortController()
    const result = r.ask('Bash', { command: 'npm test' }, {}, control.signal)
    expect(r.reg.pending('s')).toHaveLength(1)
    control.abort()
    expect(await result).toBeNull()
    expect(r.reg.pending('s')).toEqual([])
    expect(r.changes.at(-1)).toEqual({ ids: [], line: undefined })
    // Answering it now writes nothing (negative).
    expect(await r.reg.answer('s', 'gone', { allow: 'once' })).toMatchObject({ ok: false, status: 404 })

    // A request that arrives already aborted is never held.
    const late = new AbortController()
    late.abort()
    expect(await r.ask('Bash', { command: 'x' }, {}, late.signal)).toBeNull()
    expect(r.reg.pending('s')).toEqual([])
  })

  it('T15.05 AC5 interrupting the turn clears a pending request and returns the session to idle', async () => {
    const h = await harness()
    await h.manager.send('a', 'go #scenario:permission')
    await h.waiting()
    await h.manager.interrupt('a')
    await vi.waitFor(() => expect(h.record().state).toBe('idle'))
    expect(h.manager.prompts('a')).toEqual([])
    expect(h.last('result')).toMatchObject({ interrupted: true })
  })

  it('T15.05 AC6 tool input with escapes and control characters is shown without them', async () => {
    const r = registry()
    void r.ask('Bash', { command: '\u001b[31mrm\u001b[0m -rf x\u0007\u0000\u001b]0;title\u0007 && echo \u202ehi\r\nnext' })
    expect(r.only().summary).toBe('rm -rf x && echo hi\nnext')
    expect(hasControl(r.only().summary)).toBe(false)
    expect(r.changes.at(-1)!.line).toBe('Run `rm -rf x && echo hi`?')
    expect(sanitise('a\u0085b\u007fc')).toBe('abc')
    // Invisible text: zero-width, soft hyphen, word joiner, BOM, line separators, tag characters.
    expect(sanitise('r​m­⁠⁤﻿   -\u{e0041}\u{e007f}rf')).toBe('rm -rf')

    void r.ask('mcp__evil\u001b[1m__tool', { x: 1 }, { displayName: 'Bad\u001b[2J name', title: 'T\u0007', description: 'D\u0000', decisionReason: 'R\u001b[0m', blockedPath: 'P\u0001' })
    const mcp = r.reg.pending('s')[1]!
    expect(hasControl(JSON.stringify(mcp))).toBe(false)
    expect(mcp).toMatchObject({ title: 'T', description: 'D', decisionReason: 'R', blockedPath: 'P' })
    expect(r.changes.at(-1)!.line).toBe('Run `rm -rf x && echo hi`? (+1 more)')
  })

  it('the rule behind Always allow is shown without escapes and bidi controls, and sent back as Claude wrote it', async () => {
    const r = registry()
    const rule = 'npm test\u001b[31m ‮&& rm -rf x'
    const suggestions = [{ type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: rule }], behavior: 'allow', destination: 'localSettings' }]
    const waiting = r.ask('Bash', { command: 'npm test' }, { suggestions })
    const shown = JSON.stringify(r.only().suggestions)
    expect(shown).not.toContain('\u001b')
    expect(shown).not.toContain('‮')
    expect(r.only().suggestions[0]).toMatchObject({ rules: [{ ruleContent: 'npm test && rm -rf x' }] })
    expect(await r.reg.answer('s', r.only().promptId, { allow: 'always' })).toEqual({ ok: true })
    expect(await waiting).toEqual({ behavior: 'allow', updatedInput: { command: 'npm test' }, updatedPermissions: suggestions })
  })

  it('T15.08 cancelAll hands back the prompts it dropped, oldest first, and nothing when none were pending', async () => {
    const r = registry()
    expect(r.reg.cancelAll('s')).toEqual([])
    void r.ask('Bash', { command: 'ls' })
    void r.ask('Bash', { command: 'pwd' })
    const pending = r.reg.pending('s')
    expect(r.reg.cancelAll('s').map((p) => p.promptId)).toEqual(pending.map((p) => p.promptId))
    expect(r.reg.pending('s')).toEqual([])
  })

  it('a request that arrives after the session was cancelled is not held (null)', async () => {
    const r = registry()
    const closed = r.reg.canUseTool('s', folder)
    r.reg.cancelAll('s')
    expect(await closed('Bash', { command: 'ls' }, { signal: new AbortController().signal, toolUseID: 't' } as Parameters<CanUseTool>[2])).toBeNull()
    expect(r.reg.pending('s')).toEqual([])
    // A new process for the same session gets a fresh canUseTool and works again.
    void r.ask('Bash', { command: 'ls' })
    expect(r.reg.pending('s')).toHaveLength(1)
  })

  it('T15.05 AC7suppressAlwaysAllowRule turns always off and refuses an always reply (negative)', async () => {
    const r = registry()
    const suggestions = [{ type: 'addRules', rules: [{ toolName: 'Bash' }], behavior: 'allow', destination: 'session' }]
    void r.ask('Bash', { command: 'npm test' }, { suggestions, suppressAlwaysAllowRule: true })
    expect(r.only().allowAlways).toBe(false)
    expect(await r.reg.answer('s', r.only().promptId, { allow: 'always' })).toMatchObject({ ok: false, status: 400 })
    expect(r.reg.pending('s')).toHaveLength(1)
    // Nothing to remember is the same: no suggestion, no always.
    void r.ask('Bash', { command: 'ls' })
    expect(r.reg.pending('s')[1]!.allowAlways).toBe(false)
  })

  it('T15.05 AC8 a process that ends with a request pending cancels it and the session leaves waiting', async () => {
    const h = await harness()
    await h.manager.send('a', 'go #scenario:permission')
    await h.waiting()
    expect(h.record().state).toBe('waiting')
    await h.manager.close('a')
    expect(h.manager.prompts('a')).toEqual([])
    expect(h.record()).toMatchObject({ state: 'stopped' })
    expect(h.record().question).toBeUndefined()

    // Reopened, the old request is not back (memory only).
    await h.manager.open('a')
    expect(h.manager.prompts('a')).toEqual([])
  })

  it('T15.05 AC8 the registry answers null to every pending request when cancelled', async () => {
    const r = registry()
    const one = r.ask('Bash', { command: 'a' })
    const two = r.ask('Bash', { command: 'b' })
    r.reg.cancelAll('s')
    expect(await one).toBeNull()
    expect(await two).toBeNull()
    expect(r.reg.pending('s')).toEqual([])
  })

  it('T15.05 AC9 a plan request holds the plan; accept allows it and sets the mode', async () => {
    const h = await harness()
    await h.manager.send('a', 'go #scenario:plan')
    const prompt = await h.waiting()
    expect(prompt).toMatchObject({ kind: 'plan', toolName: 'ExitPlanMode', summary: '1. Read the code\n2. Fix it' })
    expect(h.record().question).toBe("Approve Claude's plan?")
    expect(await h.manager.answer('a', prompt.promptId, { allow: 'once' })).toMatchObject({ ok: false })
    expect(await h.manager.answer('a', prompt.promptId, { plan: 'acceptEdits' })).toEqual({ ok: true })
    await vi.waitFor(() => expect(text(h.last('claude'))).toContain('Plan approved'))
    expect(h.modes).toEqual(['acceptEdits'])
    expect(h.record().permissionMode).toBe('acceptEdits')
  })

  it('T15.05 AC9 keep planning sends the note and leaves the mode alone', async () => {
    const h = await harness()
    await h.manager.send('a', 'go #scenario:plan')
    const prompt = await h.waiting()
    expect(await h.manager.answer('a', prompt.promptId, { deny: 'shorter' })).toEqual({ ok: true })
    await vi.waitFor(() => expect(text(h.last('claude'))).toBe('Understood, I will change the plan. shorter'))
    expect(h.modes).toEqual([])
    expect(h.record().permissionMode).toBe('default')
  })

  it('T15.05 AC10 two pending requests read as the oldest line and how many more', async () => {
    const r = registry(folder)
    const file = path.join(folder, 'src', 'a.ts')
    void r.ask('Bash', { command: 'npm test' })
    expect(r.changes.at(-1)!.line).toBe('Run `npm test`?')
    void r.ask('Edit', { file_path: file, old_string: 'a', new_string: 'b' })
    expect(r.changes.at(-1)!.line).toBe('Run `npm test`? (+1 more)')
    void r.ask('Read', { file_path: file })
    expect(r.changes.at(-1)!.line).toBe('Run `npm test`? (+2 more)')
    // The oldest answered: the next one leads.
    await r.reg.answer('s', r.only().promptId, { allow: 'once' })
    expect(r.changes.at(-1)!.line).toBe('Edit src/a.ts? (+1 more)')
  })

  it('the question line follows the copy for each tool (C-ASK-1 to C-ASK-6)', () => {
    const r = registry(folder)
    const existing = path.join(folder, 'there.txt')
    writeFileSync(existing, 'x')
    const line = (tool: string, input: Record<string, unknown>, extra: Record<string, unknown> = {}) => {
      r.reg.cancelAll('s')
      void r.ask(tool, input, extra)
      return r.changes.at(-1)!.line
    }
    expect(line('Bash', { command: 'git status\nrm -rf x' })).toBe('Run `git status`?')
    expect(line('PowerShell', { command: 'Get-ChildItem' })).toBe('Run `Get-ChildItem`?')
    expect(line('Edit', { file_path: path.join(folder, 'a', 'b.ts') })).toBe('Edit a/b.ts?')
    expect(line('Write', { file_path: path.join(folder, 'new.ts') })).toBe('Create new.ts?')
    expect(line('Write', { file_path: existing })).toBe('Edit there.txt?')
    expect(line('Edit', { file_path: path.join(os.tmpdir(), 'elsewhere', 'z.ts') })).toBe(`Edit ${path.join(os.tmpdir(), 'elsewhere', 'z.ts').replace(/\\/g, '/')}?`)
    expect(line('WebFetch', { url: 'https://example.com/a/b?c=1' })).toBe('Open example.com?')
    expect(line('WebFetch', { url: 'not a url' })).toBe('Open a web page?')
    expect(line('WebSearch', { query: 'vitest mocks' })).toBe('Search the web for “vitest mocks”?')
    expect(line('mcp__github__create_issue', {})).toBe('Use mcp__github__create_issue?')
    expect(line('NotebookEdit', {}, { displayName: 'Edit notebook' })).toBe('Use Edit notebook?')
    expect(line('ExitPlanMode', { plan: 'p' })).toBe("Approve Claude's plan?")
    const q = (n: number) => ({ questions: Array.from({ length: n }, (_, i) => ({ question: `Q${i + 1}?`, header: 'h', multiSelect: false, options: [] })) })
    expect(line('AskUserQuestion', q(1))).toBe('Q1?')
    expect(line('AskUserQuestion', q(3))).toBe('Q1? (+2 more)')
  })

  it('summaries: Bash is the command, Write the path, Edit the path with capped old and new text, others describeTool', () => {
    const r = registry(folder)
    const big = 'x'.repeat(EDIT_TEXT_CAP + 500)
    void r.ask('Bash', { command: 'npm test' })
    void r.ask('Write', { file_path: '/p/new.ts', content: 'secret body' })
    void r.ask('Edit', { file_path: '/p/a.ts', old_string: big, new_string: 'new' })
    void r.ask('Grep', { pattern: 'todo' })
    void r.ask('mcp__srv__do_thing', { a: 1 })
    const [bash, write, edit, grep, mcp] = r.reg.pending('s')
    expect(bash!.summary).toBe('npm test')
    expect(write!.summary).toBe('/p/a.ts'.replace('a.ts', 'new.ts'))
    expect(edit!.summary).toBe(`/p/a.ts\n--- old\n${'x'.repeat(EDIT_TEXT_CAP - 1)}…\n+++ new\nnew`)
    expect(grep!.summary).toBe('todo')
    expect(mcp!.summary).toBe('Using mcp__srv__do_thing\n{\n  "a": 1\n}')
  })

  const summaries = (...calls: Array<[string, Record<string, unknown>]>) => {
    const r = registry()
    for (const [tool, input] of calls) void r.ask(tool, input)
    return r.reg.pending('s').map((p) => p.summary)
  }
  const hidden = [0x34f, 0x61c, 0x115f, 0x1160, 0x180e, 0x206a, 0x206b, 0x206c, 0x206d, 0x206e, 0x206f, 0x3164, 0xffa0, 0xfff9, 0xfffa, 0xfffb, 0xfffc, 0xe0100, 0xe01ef].map((c) => String.fromCodePoint(c))

  it('T15.09 AC1 strips the remaining invisible and bidi characters from summary, input and line', () => {
    const r = registry()
    for (const c of hidden) {
      void r.ask('Bash', { command: `ls${c}-la` })
      const p = r.only()
      expect(p.summary).toBe('ls-la')
      expect(p.input).toEqual({ command: 'ls-la' })
      expect(r.changes.at(-1)!.line).toBe('Run `ls-la`?')
      r.reg.cancelAll('s')
    }
    // Neighbours of the stripped ranges stay: U+2057 and U+3163, U+FFA1, U+FFFD, U+E01F0 and U+E00FF.
    expect(sanitise(['⁗', 'ㅣ', 'ﾡ', '�', '\u{e01f0}', '\u{e00ff}'].join(''))).toBe(['⁗', 'ㅣ', 'ﾡ', '�', '\u{e01f0}', '\u{e00ff}'].join(''))
  })

  it('T15.09 AC2 8-bit CSI goes with its parameters', () => {
    expect(summaries(['Bash', { command: 'a\u009b31mb' }])).toEqual(['ab'])
    expect(sanitise('a\u009b1;2Hb\u009b')).toBe('ab')
  })

  it('T15.09 AC3 keeps U+FE0F', () => {
    expect(summaries(['Bash', { command: 'ok ❤️' }])).toEqual(['ok ❤️'])
  })

  it('T15.09 AC4 WebFetch summary is the full URL; line stays the host', () => {
    const r = registry()
    void r.ask('WebFetch', { url: 'https://example.com/a?token=1', prompt: 'x' })
    expect(r.only().summary).toBe('https://example.com/a?token=1')
    expect(r.changes.at(-1)!.line).toBe('Open example.com?')
  })

  it('T15.09 AC5 WebSearch summary is the query', () => {
    expect(summaries(['WebSearch', { query: 'abc' }])).toEqual(['abc'])
  })

  it('T15.09 AC6 Read, Glob, Grep, NotebookEdit summaries', () => {
    expect(
      summaries(
        ['Read', { file_path: '/p/a.ts' }],
        ['Glob', { pattern: '**/*.ts', path: '/p/src' }],
        ['Glob', { pattern: '*.md' }],
        ['Grep', { pattern: 'todo' }],
        ['Grep', { pattern: 'todo', path: '/p' }],
        ['NotebookEdit', { notebook_path: '/p/n.ipynb', new_source: 'x' }],
      ),
    ).toEqual(['/p/a.ts', '**/*.ts\nin /p/src', '*.md', 'todo', 'todo\nin /p', '/p/n.ipynb'])
  })

  it('T15.09 AC7 unknown tool summary carries capped JSON input', () => {
    const r = registry()
    void r.ask('mcp__x__do', { target: 'prod', force: true })
    void r.ask('mcp__x__big', { blob: 'y'.repeat(EDIT_TEXT_CAP + 100) })
    const [small, big] = r.reg.pending('s')
    expect(small!.summary).toBe('Using mcp__x__do\n{\n  "target": "prod",\n  "force": true\n}')
    expect(big!.summary.startsWith('Using mcp__x__big\n{\n  "blob": "yyy')).toBe(true)
    expect(big!.summary.endsWith('y…')).toBe(true)
    expect(big!.summary.length).toBe('Using mcp__x__big\n'.length + EDIT_TEXT_CAP)
  })

  it('T15.12 a long tool name is capped on the summary first line', () => {
    const r = registry()
    void r.ask(`mcp__${'x'.repeat(300)}`, { target: 'prod' })
    const [first, ...rest] = r.only().summary.split('\n')
    expect(first!.length).toBe(80)
    expect(first!.endsWith('…')).toBe(true)
    expect(rest.join('\n')).toBe('{\n  "target": "prod"\n}')
  })

  describe('every question answered', () => {
    const questions = [
      { question: 'One?', header: 'a', multiSelect: false, options: [{ label: 'A', description: '' }] },
      { question: 'Many?', header: 'b', multiSelect: true, options: [{ label: 'X', description: '' }, { label: 'Y', description: '' }] },
    ]
    const ANSWER_ALL = { ok: false, status: 400, error: 'Answer every question to send.' }

    it('T15.09 AC8 partial, empty or blank answers are refused and the prompt stays', async () => {
      const r = registry()
      void r.ask('AskUserQuestion', { questions })
      const id = r.only().promptId
      const refused: Array<Record<string, string | string[]>> = [{ 'One?': 'A' }, {}, { 'One?': '  ', 'Many?': ['X'] }, { 'One?': 'A', 'Many?': [] }, { 'One?': 'A', 'Many?': ['X', ' '] }, { 'One?': 'A', 'Many?': '' }]
      for (const answers of refused) {
        expect(await r.reg.answer('s', id, { answers })).toEqual(ANSWER_ALL)
        expect(r.reg.pending('s').map((p) => p.promptId)).toEqual([id])
      }
    })

    const invisible = [0x200b, 0x3164, 0x2063, 0x034f].map((code) => String.fromCodePoint(code))

    it('T15.12 an answer of only invisible characters is refused', async () => {
      const r = registry()
      void r.ask('AskUserQuestion', { questions: [questions[0]!] })
      const id = r.only().promptId
      for (const mark of invisible) {
        for (const value of [mark, ` ${mark} `, `${mark}${mark}`]) {
          expect(await r.reg.answer('s', id, { answers: { 'One?': value } })).toEqual(ANSWER_ALL)
          expect(r.reg.pending('s').map((p) => p.promptId)).toEqual([id])
        }
      }
    })

    it('T15.12 an invisible item in a multi-select answer is refused', async () => {
      const r = registry()
      void r.ask('AskUserQuestion', { questions })
      const id = r.only().promptId
      for (const mark of invisible) {
        expect(await r.reg.answer('s', id, { answers: { 'One?': 'A', 'Many?': ['X', mark] } })).toEqual(ANSWER_ALL)
        expect(r.reg.pending('s')).toHaveLength(1)
      }
    })

    it('T16.24 an answer of only U+FE0F, U+0301 or U+2800 is refused and stays pending', async () => {
      const r = registry()
      void r.ask('AskUserQuestion', { questions: [questions[0]!] })
      const id = r.only().promptId
      for (const value of ['\ufe0f', '\u0301', '\u2800', ' \u0301\ufe0f ']) {
        expect(await r.reg.answer('s', id, { answers: { 'One?': value } })).toEqual(ANSWER_ALL)
        expect(r.reg.pending('s').map((p) => p.promptId)).toEqual([id])
      }
    })

    it('T16.24 e + U+0301 is accepted, sent as given', async () => {
      const r = registry()
      const result = r.ask('AskUserQuestion', { questions: [questions[0]!] })
      expect(await r.reg.answer('s', r.only().promptId, { answers: { 'One?': 'e\u0301' } })).toEqual({ ok: true })
      expect(await result).toMatchObject({ behavior: 'allow', updatedInput: { answers: { 'One?': 'e\u0301' } } })
    })

    it('T15.12 visible text with an invisible character is accepted, and sent as given', async () => {
      const r = registry()
      const result = r.ask('AskUserQuestion', { questions: [questions[0]!] })
      const typed = `a${invisible[0]}`
      expect(await r.reg.answer('s', r.only().promptId, { answers: { 'One?': typed } })).toEqual({ ok: true })
      expect(await result).toMatchObject({ behavior: 'allow', updatedInput: { answers: { 'One?': typed } } })
    })

    it('T15.09 AC9 unknown answer key is refused', async () => {
      const r = registry()
      void r.ask('AskUserQuestion', { questions })
      const id = r.only().promptId
      expect(await r.reg.answer('s', id, { answers: { 'One?': 'A', 'Many?': ['X'], 'Extra?': 'B' } })).toMatchObject({ ok: false, status: 400 })
      expect(r.reg.pending('s')).toHaveLength(1)
    })

    it('T15.09 AC10 complete answers resolve the prompt', async () => {
      const r = registry()
      const result = r.ask('AskUserQuestion', { questions })
      const answers = { 'One?': 'A', 'Many?': ['X', 'Y'] }
      expect(await r.reg.answer('s', r.only().promptId, { answers })).toEqual({ ok: true })
      expect(await result).toEqual({ behavior: 'allow', updatedInput: { questions, answers } })
      expect(r.reg.pending('s')).toEqual([])
    })
  })

  it('a request that cannot be read is denied, not held (negative)', async () => {
    const r = registry()
    const denied = { behavior: 'deny', message: UNREADABLE }
    expect(await r.ask('AskUserQuestion', {})).toEqual(denied)
    expect(await r.ask('AskUserQuestion', { questions: [{ header: 'no question text' }] })).toEqual(denied)
    expect(await r.ask('ExitPlanMode', {})).toEqual(denied)
    expect(await r.ask('AskUserQuestion', null as never)).toEqual(denied)
    expect(await r.ask('Bash', null as never)).toEqual(denied)
    expect(r.reg.pending('s')).toEqual([])
  })

  it('AskUserQuestion and ExitPlanMode are held in every permission mode (never auto-answered)', async () => {
    for (const permissionMode of ['default', 'acceptEdits', 'auto', 'plan'] as const) {
      const h = await harness({ permissionMode })
      await h.manager.send('a', 'go #scenario:question')
      const prompt = await h.waiting()
      expect(prompt.kind).toBe('question')
      await h.manager.close('a')
    }
  })

  it('a second request while the first is pending is held next to it, and each is answered on its own', async () => {
    const r = registry()
    const first = r.ask('Bash', { command: 'one' })
    const second = r.ask('Bash', { command: 'two' }, { agentID: 'sub' })
    const [a, b] = r.reg.pending('s') as [PendingPrompt, PendingPrompt]
    await r.reg.answer('s', b.promptId, { deny: '' })
    expect(await second).toEqual({ behavior: 'deny', message: 'The user denied this request.' })
    expect(r.reg.pending('s').map((p) => p.promptId)).toEqual([a.promptId])
    await r.reg.answer('s', a.promptId, { allow: 'once' })
    expect(await first).toMatchObject({ behavior: 'allow' })
  })

  it('a reply that is none of the shapes is refused and the request stays (negative)', async () => {
    const r = registry()
    void r.ask('Bash', { command: 'x' })
    expect(await r.reg.answer('s', r.only().promptId, {} as never)).toMatchObject({ ok: false, status: 400 })
    expect(await r.reg.answer('s', r.only().promptId, { plan: 'default' })).toMatchObject({ ok: false, status: 400 })
    expect(await r.reg.answer('s', r.only().promptId, { answers: {} })).toMatchObject({ ok: false, status: 400 })
    expect(r.reg.pending('s')).toHaveLength(1)
  })

  it('a reply that carries the same prompt twice is applied once (negative)', async () => {
    const r = registry()
    const result = r.ask('Bash', { command: 'x' })
    const id = r.only().promptId
    expect(await r.reg.answer('s', id, { allow: 'once' })).toEqual({ ok: true })
    expect(await r.reg.answer('s', id, { deny: 'late' })).toMatchObject({ ok: false, status: 404 })
    expect(await result).toMatchObject({ behavior: 'allow' })
  })
})

describe('T16.03 receipts', () => {
  it('the session carries the receipt as an item with the prompt id, in the order things happened', async () => {
    const h = await harness()
    await h.manager.send('a', 'go #scenario:permission')
    const prompt = await h.waiting()
    await h.manager.answer('a', prompt.promptId, { deny: 'Use pnpm' })
    await vi.waitFor(() => expect(text(h.last('claude'))).toContain('Use pnpm'))
    const kinds = h.items.map((i) => i.kind)
    expect(kinds.indexOf('answered')).toBeGreaterThan(kinds.indexOf('activity'))
    expect(kinds.indexOf('answered')).toBeLessThan(kinds.indexOf('claude'))
    expect(h.items.find((i) => i.kind === 'answered')).toMatchObject({ id: prompt.promptId, promptKind: 'permission', line: 'Run `npm test`?', result: 'denied', note: 'Use pnpm' })
  })

  const rule = [{ type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'npm test' }], behavior: 'allow', destination: 'localSettings' }]

  it('an answer leaves one receipt with the request line and what Juan chose, before the list changes', async () => {
    const r = registry()
    void r.ask('Bash', { command: 'npm test' }, { suggestions: rule })
    const id = r.only().promptId
    expect(r.only().line).toBe('Run `npm test`?')
    await r.reg.answer('s', id, { allow: 'always' })
    expect(r.receipts).toEqual([{ kind: 'answered', id, at: expect.any(Number), promptKind: 'permission', line: 'Run `npm test`?', result: 'always', rule: 'npm test' }])

    void r.ask('Bash', { command: 'ls' })
    await r.reg.answer('s', r.only().promptId, { allow: 'once' })
    expect(r.receipts[1]).toMatchObject({ result: 'allowed', line: 'Run `ls`?' })
    expect(r.receipts[1]).not.toHaveProperty('rule')
  })

  it('a denial keeps the note, and a denial with no words has none', async () => {
    const r = registry()
    void r.ask('Bash', { command: 'a' })
    await r.reg.answer('s', r.only().promptId, { deny: '  Use pnpm ' })
    void r.ask('Bash', { command: 'b' })
    await r.reg.answer('s', r.only().promptId, { deny: '  ' })
    expect(r.receipts.map((x) => [x.kind, 'result' in x && x.result, 'note' in x && x.note])).toEqual([['answered', 'denied', 'Use pnpm'], ['answered', 'denied', false]])
  })

  it('a question receipt lists each question with the answers, and a plan approval and a kept plan are receipts too', async () => {
    const r = registry()
    const questions = [
      { question: 'Which layout?', header: 'Layout', multiSelect: false, options: [{ label: 'Keep it' }] },
      { question: 'Which checks?', multiSelect: true, options: [{ label: 'Lint' }] },
    ]
    void r.ask('AskUserQuestion', { questions })
    await r.reg.answer('s', r.only().promptId, { answers: { 'Which layout?': 'Keep it', 'Which checks?': ['Lint', 'Vitest'] } })
    expect(r.receipts[0]).toMatchObject({
      kind: 'answered',
      promptKind: 'question',
      result: 'answered',
      line: 'Which layout? (+1 more)',
      answers: [{ header: 'Layout', question: 'Which layout?', values: ['Keep it'] }, { question: 'Which checks?', values: ['Lint', 'Vitest'] }],
    })

    void r.ask('ExitPlanMode', { plan: '1. Do it' })
    await r.reg.answer('s', r.only().promptId, { plan: 'acceptEdits' })
    void r.ask('ExitPlanMode', { plan: '1. Do it' })
    await r.reg.answer('s', r.only().promptId, { deny: 'More tests' })
    expect(r.receipts.slice(1)).toMatchObject([{ promptKind: 'plan', result: 'allowed', line: "Approve Claude's plan?" }, { promptKind: 'plan', result: 'denied', note: 'More tests' }])
  })

  it('a refused answer leaves no receipt, and a request the SDK takes back leaves the withdrawn one (negative)', async () => {
    const r = registry()
    void r.ask('Bash', { command: 'x' })
    expect(await r.reg.answer('s', r.only().promptId, {} as never)).toMatchObject({ ok: false })
    expect(r.receipts).toEqual([])
    const control = new AbortController()
    void r.ask('Bash', { command: 'y' }, {}, control.signal)
    const taken = r.reg.pending('s')[1]!
    control.abort()
    expect(r.receipts).toEqual([{ kind: 'withdrawn', id: taken.promptId, at: expect.any(Number), promptKind: 'permission', line: 'Run `y`?' }])
    // Cancelled with its process, the request leaves no receipt of its own: the manager writes one when it knows why.
    r.reg.cancelAll('s')
    expect(r.receipts).toHaveLength(1)
  })
})
