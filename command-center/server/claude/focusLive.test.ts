import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import type { Store as StoreData, Task } from '../../shared/model.ts'
import { FIXTURES_DIR, STUB_CLAUDE, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { hostEnv } from '../host/paths.ts'
import type { StoreBackend } from '../store/backend.ts'
import { emptyStore, openStore } from '../store/store.ts'
import { openConversation } from './conversationOpen.ts'
import { focusLive } from './focusLive.ts'
import { createSessionOpener } from './openSession.ts'

const root = tempFolder('cc-focus-live-')
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))
const folder = path.join(root, 'Playground')
mkdirSync(folder, { recursive: true })

/** A copy of the fixture Claude home whose registry has `sessionId` live as this very test process. */
function claudeHome(sessionId?: string) {
  const home = path.join(root, `home-${Math.random().toString(36).slice(2)}`)
  cpSync(path.join(FIXTURES_DIR, 'claude-home'), home, { recursive: true })
  rmSync(path.join(home, 'sessions'), { recursive: true, force: true })
  mkdirSync(path.join(home, 'sessions'))
  if (sessionId) writeFileSync(path.join(home, 'sessions', `${process.pid}.json`), JSON.stringify({ pid: process.pid, sessionId, cwd: folder, status: 'idle' }))
  return home
}

const memory = (data: StoreData): StoreBackend => ({ load: async () => structuredClone(data), save: async () => undefined, watch: () => () => undefined })
const base: Task = { id: 't', title: 't', details: '', status: 'review', priority: 'none', order: 1, createdAt: 1, updatedAt: 1, history: [], rev: 1 }
const background: Task = { ...base, session: { kind: 'background', folder, prompt: 'p', startedAt: 1, cliSessionId: 'fx-needs-input', pid: undefined } }
const desktop: Task = { ...base, session: { kind: 'desktop', folder, prompt: 'p', startedAt: 1, cliSessionId: 'fx-needs-input', desktopSessionId: 'local_c51e9a08-7d3b-4a62-9f4e-6b2d8c0a1f37' } }
const chat: Task = { ...base, chat: { sessionId: 'fx-needs-input', startedAt: 1, messages: [] } }

async function setup(task: Task, home: string, focus: (pid: number) => Promise<boolean>) {
  const log = path.join(root, `opener-${Math.random().toString(36).slice(2)}.log`)
  writeFileSync(log, '')
  const store = await openStore(memory({ ...emptyStore(), tasks: [task] }))
  const host = hostEnv({ CC_OPENER_LOG: log, CC_CLAUDE_BIN: STUB_CLAUDE })
  const entries = () => readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { target: string })
  return { store, host, entries, open: createSessionOpener({ store, host, home, handler: async () => true, focus }) }
}

describe('T13.03 focusLive', () => {
  it('focuses the window of a session that is live in the registry', async () => {
    const seen: number[] = []
    const host = hostEnv({})
    expect(await focusLive('fx-needs-input', { home: claudeHome('fx-needs-input'), host, focus: async (pid) => (seen.push(pid), true) })).toBe(true)
    expect(seen).toEqual([process.pid])
  })

  it('AC 2: false when the session is not live, the window is not found, or the registry is unreadable', async () => {
    const host = hostEnv({})
    expect(await focusLive('fx-needs-input', { home: claudeHome(), host, focus: async () => true })).toBe(false)
    expect(await focusLive('fx-needs-input', { home: claudeHome('fx-needs-input'), host, focus: async () => false })).toBe(false)
    expect(await focusLive('fx-needs-input', { home: claudeHome('fx-needs-input'), host, focus: () => Promise.reject(new Error('x')) })).toBe(false)
    expect(await focusLive('fx-needs-input', { home: path.join(root, 'nope'), host, focus: async () => true })).toBe(false)
  })
})

describe('T13.03 a running session is brought to the front, not opened again', () => {
  it('AC 1: a task session live in a terminal opens no link and no terminal, whatever the target', async () => {
    for (const target of ['conversation', 'copy', 'terminal'] as const) {
      const { open, entries } = await setup(background, claudeHome('fx-needs-input'), async () => true)
      expect(await open('t', target)).toEqual({ ok: true })
      expect(entries()).toEqual([])
    }
  })

  it('AC 2: when the window cannot be found the usual open path runs (never nothing)', async () => {
    const { open, entries } = await setup(background, claudeHome('fx-needs-input'), async () => false)
    expect(await open('t', 'terminal')).toEqual({ ok: true })
    expect(entries()).toEqual([expect.objectContaining({ target: 'terminal' })])
  })

  it('a session that is not running opens as before', async () => {
    const { open, entries } = await setup(background, claudeHome(), async () => true)
    expect(await open('t', 'copy')).toEqual({ ok: true })
    expect(entries()).toEqual([expect.objectContaining({ target: 'claude://resume?session=fx-needs-input' })])
  })

  it('a desktop session is never focused: it opens in the app', async () => {
    const { open, entries } = await setup(desktop, claudeHome('fx-needs-input'), async () => true)
    expect(await open('t', 'terminal')).toEqual({ ok: true })
    expect(entries()).toEqual([expect.objectContaining({ target: expect.stringContaining('claude://claude.ai/epitaxy/') })])
  })

  it('AC 1 and 2: a general conversation running in a terminal is focused; otherwise its terminal opens', async () => {
    const home = claudeHome('fx-needs-input')
    for (const [focus, expected] of [[async () => true, []], [async () => false, ['terminal']]] as const) {
      const { store, host, entries } = await setup(chat, home, focus)
      const cwd = path.join(root, 'conversations')
      expect(await openConversation({ store, home, cwd, bin: () => STUB_CLAUDE, host, focus }, 't', 'terminal')).toEqual({ ok: true })
      expect(entries().map((e) => e.target)).toEqual(expected)
    }
  })
})
