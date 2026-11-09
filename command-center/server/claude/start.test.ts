import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Project, Store as StoreData, Task } from '../../shared/model.ts'
import { hostEnv } from '../host/paths.ts'
import type { StoreBackend } from '../store/backend.ts'
import { emptyStore, openStore } from '../store/store.ts'
import type { Store } from '../store/store.ts'
import { tempFolder } from '../../tests/fixtures/sandbox.ts'
import { taskPrompt } from '../../shared/prompt.ts'
import { createStarter } from './start.ts'
import type { Starter } from './start.ts'

const root = tempFolder('cc-start-')
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))

const NOW = 1_760_000_000_000
const log = path.join(root, 'opener.log')
const folder = path.join(root, 'Playground')
mkdirSync(folder, { recursive: true })

const memory = (data: StoreData): StoreBackend => ({ load: async () => structuredClone(data), save: async () => undefined, watch: () => () => undefined })
const project = (id: string, over: Partial<Project> = {}): Project => ({ id, name: id === 'p-acme' ? 'Acme Portal' : 'Playground', color: 'cobalt', folder, createdAt: 1, rev: 1, ...over })
const task = (id: string, over: Partial<Task> = {}): Task => ({ id, projectId: 'p-play', title: id, details: '', status: 'pending', priority: 'none', order: 1024, createdAt: 1, updatedAt: 1, history: [], rev: 1, ...over })

const opened: Store[] = []
afterEach(async () => {
  await Promise.all(opened.splice(0).map((s) => s.close()))
})
beforeEach(() => writeFileSync(log, ''))

async function setup(tasks: Task[], projects: Project[] = [project('p-play')], extra: { handler?: boolean; host?: ReturnType<typeof hostEnv> } = {}) {
  const store = await openStore(memory({ ...emptyStore(), projects, tasks }))
  opened.push(store)
  const starter: Starter = createStarter({ store, host: extra.host ?? hostEnv({ CC_OPENER_LOG: log }, 'win32'), now: () => NOW, handler: async () => extra.handler ?? true })
  const get = (id: string) => store.get().tasks.find((t) => t.id === id)!
  const links = () =>
    readFileSync(log, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => (JSON.parse(l) as { target: string }).target)
  return { starter, get, links }
}

describe('taskPrompt', () => {
  it('is the title, a blank line and the trimmed details; the title alone when there are none (R-CL-2)', () => {
    expect(taskPrompt({ title: 'T', details: '  body\nmore \n' })).toBe('T\n\nbody\nmore')
    expect(taskPrompt({ title: 'T', details: ' \n' })).toBe('T')
  })
})

describe('start', () => {
  it('AC 1: opens code/new with the prompt and the folder, and puts the task on top of In progress with a pending launch', async () => {
    const { starter, get, links } = await setup([task('t-a', { title: 'Write checklist', details: 'Steps & notes' }), task('t-b', { status: 'progress', order: 500 })])
    expect(await starter.start('t-a', undefined)).toEqual({ ok: true, cut: false })
    expect(links()).toEqual([`claude://code/new?q=Write%20checklist%0A%0ASteps%20%26%20notes&folder=${encodeURIComponent(folder)}`])
    expect(get('t-a')).toMatchObject({
      status: 'progress',
      order: 500 - 1024,
      updatedAt: NOW,
      history: [{ at: NOW, status: 'progress', text: 'Moved to In progress' }],
      session: { kind: 'desktop', folder, prompt: 'Write checklist\n\nSteps & notes', startedAt: NOW, launch: { at: NOW } },
    })
  })

  it('uses the prompt it was given instead of the task text', async () => {
    const { starter, get, links } = await setup([task('t-a', { title: 'Write checklist' })])
    await starter.start('t-a', 'Edited prompt')
    expect(links()[0]).toContain('q=Edited%20prompt&')
    expect(get('t-a').session!.prompt).toBe('Edited prompt')
  })

  it('AC 7: cuts a 20,000-character prompt to 14,000, says so, and stores what it sent', async () => {
    const { starter, get, links } = await setup([task('t-a', { title: 'Big', details: 'x'.repeat(20_000) })])
    expect(await starter.start('t-a', undefined)).toEqual({ ok: true, cut: true })
    expect(links()[0]).toMatch(/^claude:\/\/code\/new\?q=Big%0A%0Ax{13995}&folder=/)
    expect(get('t-a').session!.prompt).toHaveLength(14_000)
  })

  it('cuts a 14,000-character CJK prompt until the encoded link fits, and says so (BUG-064)', async () => {
    const { starter, get, links } = await setup([task('t-a', { title: 'Big', details: '日本語'.repeat(4667) })])
    expect(await starter.start('t-a', undefined)).toEqual({ ok: true, cut: true })
    expect(links()[0]!.length).toBeLessThanOrEqual(30_000)
    expect(get('t-a').session!.prompt.length).toBeLessThan(14_000)
  })

  it('AC 5: opens nothing and saves nothing when the folder is missing (negative)', async () => {
    const { starter, get, links } = await setup([task('t-a', { projectId: 'p-acme' })], [project('p-acme', { folder: path.join(root, 'gone') })])
    expect(await starter.start('t-a', undefined)).toEqual({
      ok: false,
      status: 422,
      error: "Couldn't start Claude: Acme Portal's folder isn't on this machine any more",
      reason: "Acme Portal's folder isn't on this machine any more",
    })
    expect(links()).toEqual([])
    expect(get('t-a')).toMatchObject({ status: 'pending', rev: 1 })
    expect(get('t-a')).not.toHaveProperty('session')
  })

  it('opens nothing when no claude: handler is registered, and says why (negative)', async () => {
    const { starter, get, links } = await setup([task('t-a')], undefined, { handler: false })
    expect(await starter.start('t-a', undefined)).toMatchObject({ ok: false, status: 422, error: "Couldn't start Claude: Claude desktop isn't installed on this machine" })
    expect(links()).toEqual([])
    expect(get('t-a').status).toBe('pending')
  })

  it('keeps the task Pending when the opener cannot start (negative)', async () => {
    const host = hostEnv({ SystemRoot: 'C:/nope/nothing' }, 'win32')
    const { starter, get } = await setup([task('t-a')], undefined, { host })
    expect(await starter.start('t-a', undefined)).toMatchObject({ ok: false, status: 422, error: "Couldn't start Claude: rundll32.exe was not found" })
    expect(get('t-a')).toMatchObject({ status: 'pending', rev: 1 })
  })

  it('refuses what has no Start in Claude: general, Done, linked, with a conversation, archived, gone, bad prompt (negative)', async () => {
    const { starter, links } = await setup(
      [
        task('t-general', { projectId: undefined }),
        task('t-done', { status: 'done' }),
        task('t-linked', { status: 'progress', session: { kind: 'desktop', folder, prompt: 'p', startedAt: 1, cliSessionId: 'c' } }),
        task('t-chat', { chat: { sessionId: 's', startedAt: 1, messages: [] } }),
        task('t-old', { projectId: 'p-old' }),
        task('t-ok'),
      ],
      [project('p-play'), project('p-old', { closedAt: 5 })],
    )
    for (const id of ['t-general', 't-done', 't-linked', 't-chat', 't-old']) expect(await starter.start(id, undefined), id).toMatchObject({ ok: false, status: 409 })
    expect(await starter.start('t-gone', undefined)).toMatchObject({ ok: false, status: 404 })
    expect(await starter.start('t-ok', '  ')).toMatchObject({ ok: false, status: 400 })
    expect(await starter.start('t-ok', 5)).toMatchObject({ ok: false, status: 400 })
    expect(links()).toEqual([])
  })

  it('opens one link when the button is pressed twice quickly (negative)', async () => {
    const { starter, links } = await setup([task('t-a')])
    const [first, second] = await Promise.all([starter.start('t-a', undefined), starter.start('t-a', undefined)])
    expect([first.ok, second.ok].sort()).toEqual([false, true])
    expect(links()).toHaveLength(1)
  })
})

describe('retry', () => {
  it('opens the same link again and changes nothing in the store', async () => {
    const { starter, get, links } = await setup([task('t-a', { title: 'Do it' })])
    await starter.start('t-a', undefined)
    const before = structuredClone(get('t-a'))
    expect(await starter.retry('t-a')).toEqual({ ok: true, cut: false })
    expect(links()).toHaveLength(2)
    expect(links()[1]).toBe(links()[0])
    expect(get('t-a')).toEqual(before)
  })

  it('refuses a task with no pending launch (negative)', async () => {
    const { starter, links } = await setup([task('t-a'), task('t-b', { status: 'progress', session: { kind: 'desktop', folder, prompt: 'p', startedAt: 1, cliSessionId: 'c' } })])
    expect(await starter.retry('t-a')).toMatchObject({ ok: false, status: 409 })
    expect(await starter.retry('t-b')).toMatchObject({ ok: false, status: 409 })
    expect(await starter.retry('t-gone')).toMatchObject({ ok: false, status: 404 })
    expect(links()).toEqual([])
  })

  it('opens nothing when the folder went in the meantime (negative)', async () => {
    const gone = path.join(root, 'soon-gone')
    mkdirSync(gone)
    const { starter, links } = await setup([task('t-a')], [project('p-play', { folder: gone })])
    await starter.start('t-a', undefined)
    rmSync(gone, { recursive: true })
    expect(await starter.retry('t-a')).toMatchObject({ ok: false, status: 422, reason: "Playground's folder isn't on this machine any more" })
    expect(links()).toHaveLength(1)
  })
})
