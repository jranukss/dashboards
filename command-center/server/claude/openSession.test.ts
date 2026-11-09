import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import type { Store as StoreData, Task } from '../../shared/model.ts'
import { STUB_CLAUDE, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { hostEnv } from '../host/paths.ts'
import type { StoreBackend } from '../store/backend.ts'
import { emptyStore, openStore } from '../store/store.ts'
import { createSessionOpener, NO_FOLDER } from './openSession.ts'

const root = tempFolder('cc-open-session-')
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))
const folder = path.join(root, 'Playground')
mkdirSync(folder, { recursive: true })

const memory = (data: StoreData): StoreBackend => ({ load: async () => structuredClone(data), save: async () => undefined, watch: () => () => undefined })
const base: Task = { id: 't', title: 't', details: '', status: 'review', priority: 'none', order: 1, createdAt: 1, updatedAt: 1, history: [], rev: 1 }
const desktop: Task = { ...base, session: { kind: 'desktop', folder, prompt: 'p', startedAt: 1, cliSessionId: 'fx-finished', desktopSessionId: 'local_c51e9a08-7d3b-4a62-9f4e-6b2d8c0a1f37' } }
const background: Task = { ...base, session: { kind: 'background', folder, prompt: 'p', startedAt: 1, cliSessionId: 'fx-needs-input', pid: undefined } }

/** An opener over one task with the opener log standing in for the OS, as its entries (links and terminals). */
async function setup(task: Task, { handler = true, openIn = 'desktop' as 'desktop' | 'terminal', env = {} as Record<string, string> } = {}) {
  const log = path.join(root, `opener-${Math.random().toString(36).slice(2)}.log`)
  writeFileSync(log, '')
  const store = await openStore(memory({ ...emptyStore(), tasks: [task], settings: { ...emptyStore().settings, openIn } }))
  const host = hostEnv({ CC_OPENER_LOG: log, CC_CLAUDE_BIN: STUB_CLAUDE, ...env })
  const open = createSessionOpener({ store, host, handler: async () => handler })
  const entries = () =>
    readFileSync(log, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l) as { target: string; folder?: string; argv?: string[] })
  return { open, entries, close: () => store.close() }
}

describe('T07.06 openSession', () => {
  it('AC 1: a desktop session opens its epitaxy link, whatever the target, and never starts a process', async () => {
    for (const target of ['conversation', 'copy', 'terminal'] as const) {
      const { open, entries, close } = await setup(desktop, { openIn: 'terminal' })
      expect(await open('t', target)).toEqual({ ok: true })
      expect(entries()).toEqual([{ target: 'claude://claude.ai/epitaxy/local_c51e9a08-7d3b-4a62-9f4e-6b2d8c0a1f37', at: expect.any(String) }])
      await close()
    }
  })

  it('a background session opens as a copy by resume link', async () => {
    const { open, entries } = await setup(background)
    expect(await open('t', 'copy')).toEqual({ ok: true })
    expect(entries()).toEqual([expect.objectContaining({ target: 'claude://resume?session=fx-needs-input' })])
  })

  it('AC 4: the terminal target resumes the same id in the session folder', async () => {
    const { open, entries } = await setup(background, { openIn: 'terminal' })
    expect(await open('t', 'terminal')).toEqual({ ok: true })
    expect(entries()).toEqual([expect.objectContaining({ target: 'terminal', folder: expect.stringContaining('Playground'), argv: [process.execPath, STUB_CLAUDE, '--resume', 'fx-needs-input'] })])
  })

  it('AC 5: with no claude: handler it falls back to a terminal and says so (negative: no link is opened)', async () => {
    const { open, entries } = await setup(background, { handler: false })
    expect(await open('t', 'copy')).toEqual({ ok: true, fellBack: 'terminal' })
    expect(entries().map((e) => e.target)).toEqual(['terminal'])
  })

  it('a desktop session with no handler is refused and no terminal opens (negative; CR-001)', async () => {
    const { open, entries } = await setup(desktop, { handler: false, openIn: 'terminal' })
    expect(await open('t', 'conversation')).toMatchObject({ ok: false, status: 422 })
    expect(entries()).toEqual([])
  })

  it('no folder on record: the reason, and nothing opens (negative)', async () => {
    const { open, entries } = await setup({ ...background, session: { ...background.session!, folder: '' } })
    expect(await open('t', 'terminal')).toEqual({ ok: false, status: 409, error: NO_FOLDER })
    expect(entries()).toEqual([])
  })

  it('a task with no session, a pending launch or no id, and a task that is gone, are refused', async () => {
    expect(await (await setup({ ...base })).open('t', 'copy')).toMatchObject({ ok: false, status: 409 })
    expect(await (await setup({ ...base, session: { ...desktop.session!, launch: { at: 1 }, desktopSessionId: undefined, cliSessionId: undefined } })).open('t', 'conversation')).toMatchObject({ ok: false, status: 409 })
    expect(await (await setup({ ...background, session: { ...background.session!, cliSessionId: undefined } })).open('t', 'copy')).toMatchObject({ ok: false, status: 409 })
    expect(await (await setup(background)).open('nope', 'copy')).toMatchObject({ ok: false, status: 404 })
  })

  it('an id that is not plain is never put in a link or a command (negative)', async () => {
    const { open, entries } = await setup({ ...background, session: { ...background.session!, cliSessionId: 'x&y --dangerous' } })
    expect(await open('t', 'copy')).toMatchObject({ ok: false, status: 409 })
    expect(entries()).toEqual([])
  })
})
