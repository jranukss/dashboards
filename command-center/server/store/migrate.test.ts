import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { HIST_LAUNCH_CANCELLED, HIST_MOVED_IN, migrate, StoreFormatError } from './migrate.ts'

/* eslint-disable @typescript-eslint/no-explicit-any */
const fixture = () => JSON.parse(readFileSync(path.join(import.meta.dirname, '../../tests/fixtures/poc-store.json'), 'utf8')) as Record<string, any>
const NOW = 1_790_000_000_000

describe('POC fixture to schema 6 (T02.03 AC 1, 5)', () => {
  const poc = fixture()
  const store = migrate(poc, NOW)
  const task = (id: string) => store.tasks.find((t) => t.id === id)!

  it('keeps every project and task, with revs', () => {
    expect(store.schemaVersion).toBe(6)
    expect(store.projects.map((p) => p.id)).toEqual(poc.projects.map((p: { id: string }) => p.id))
    expect(store.tasks.map((t) => t.id)).toEqual(poc.tasks.map((t: { id: string }) => t.id))
    expect([...store.projects, ...store.tasks].every((r) => r.rev === 1)).toBe(true)
  })

  it('maps projects: colour name, folder, closedAt kept, claudeMd dropped', () => {
    expect(store.projects[0]).toEqual({ id: 'poc-playground', name: 'Playground', color: 'cobalt', folder: 'C:\\fixtures\\playground', createdAt: 0, rev: 1 })
    expect(store.projects[1]).toMatchObject({ color: 'green', closedAt: 1760600000000 })
    expect(JSON.stringify(store.projects)).not.toContain('claudeMd')
  })

  it('maps task fields: status, priority, details, due', () => {
    expect(task('poc-t1')).toMatchObject({ projectId: 'poc-playground', details: "Steps for a new teammate's first day.", priority: 'high', due: '2026-10-21', status: 'pending' })
    expect(task('poc-t2')).toMatchObject({ status: 'progress', priority: 'none' })
    expect(task('poc-t5').projectId).toBeUndefined()
    expect(task('poc-t1').history).toEqual([{ at: 1760800000000, status: 'pending', text: 'Created' }])
    expect(task('poc-t2').history[1].status).toBe('progress')
  })

  it('drops owner, git, pr, branch, worktree and simulator fields (negative)', () => {
    const text = JSON.stringify({ ...store, sessions: [] })
    for (const key of ['owner', 'git', 'pr', 'branch', 'worktree', 'openPr', 'activity', 'turnEndsAt', 'transcriptKb', 'asked', 'description', 'ignoredFolders', 'claudeMd'])
      expect(text, key).not.toContain(`"${key}":`)
    expect(text).not.toContain('in_progress')
    expect(store.tasks.some((t) => 'owner' in t)).toBe(false)
  })

  it('turns a real session into a Claude session record and drops a simulated one', () => {
    expect(task('poc-t2').session).toEqual({
      kind: 'app',
      appSessionId: 's-poc-t2',
      folder: 'C:\\fixtures\\playground',
      prompt: 'Wire the calendar refresh to the Refresh button on Home.',
      startedAt: 1760800100000,
    })
    expect(store.sessions.map((s) => s.id)).toEqual(['s-poc-t2'])
    expect(store.sessions[0]).toMatchObject({ claudeSessionId: 'fx-working', owner: { kind: 'task', taskId: 'poc-t2' }, model: 'sonnet', lastActivityAt: 1760800200000 })
    expect(task('poc-t3').session).toBeUndefined()
  })

  it('drops terminal-mode sessions even when real', () => {
    const raw = fixture()
    raw.tasks[1].session.mode = 'terminal'
    expect(migrate(raw, NOW).tasks[1].session).toBeUndefined()
  })

  it('keeps chat, with from instead of role', () => {
    expect(task('poc-t5').chat).toEqual({
      sessionId: 'fx-chat',
      startedAt: 1760800700000,
      messages: [
        { from: 'you', text: 'What should a two-day offsite cover?', at: 1760800700000 },
        { from: 'claude', text: 'Day one for goals and retros, day two for planning.', at: 1760800760000 },
      ],
    })
  })

  it('sets doneAt to updatedAt for Done tasks only', () => {
    const raw = fixture()
    raw.tasks[3].status = 'done'
    const out = migrate(raw, NOW)
    expect(out.tasks[3].doneAt).toBe(out.tasks[3].updatedAt)
    expect(out.tasks[0].doneAt).toBeUndefined()
  })

  it('maps ignoredFolders to deletedFolders and keeps notebooks', () => {
    expect(store.deletedFolders).toEqual(['c:\\fixtures\\deleted-project'])
    const nb = store.notebooks[0]
    expect(nb).toMatchObject({ id: 'weekly-sync', dueWeekday: 2 })
    expect(nb.clients.find((c) => c.id === 'c-old')).toEqual({ id: 'c-old', name: 'Hooli Old', removedAt: NOW })
    expect(nb.clients.find((c) => c.id === 'c-acme')).toEqual({ id: 'c-acme', name: 'Acme Corp' })
    expect(nb.entries[1].raw).toBe('Hooli Old closed their account.')
    expect(nb.chat?.messages.map((m) => m.from)).toEqual(['you', 'assistant'])
    expect(nb.chat?.messages[1].filed).toEqual(['e1'])
    expect(nb.chat).not.toHaveProperty('pending')
  })

  it('creates no sample projects or tasks (R-DATA-8)', () => {
    expect(store.projects).toHaveLength(2)
    expect(store.tasks).toHaveLength(5)
    expect(store.pendingDeletes).toEqual([])
    expect(store.meta).toEqual({})
    expect(migrate({ projects: [], tasks: [] }, NOW)).toMatchObject({ projects: [], tasks: [], notebooks: [] })
  })
})

describe('idempotent (T02.03 AC 2)', () => {
  it('leaves a migrated store unchanged', () => {
    const once = migrate(fixture(), NOW)
    expect(migrate(structuredClone(once), NOW + 1)).toEqual(once)
  })
})

describe('refusals (negative)', () => {
  it('rejects shapes that are not a store', () => {
    for (const raw of [null, [], 'x', { projects: [] }, { schemaVersion: 3, projects: [], tasks: [] }, { schemaVersion: 'four' }])
      expect(() => migrate(raw), JSON.stringify(raw)).toThrow(StoreFormatError)
  })

  it('refuses a newer version without calling it corrupt', () => {
    const run = () => migrate({ schemaVersion: 7 })
    expect(run).toThrow(/newer Command Center/)
    expect(run).not.toThrow(StoreFormatError)
  })
})

describe('orders renumbered per lane, sequence kept (T02.03 AC 6)', () => {
  const task = (id: string, status: string, extra: Record<string, unknown>) => ({ id, projectId: 'p', title: id, description: '', status, owner: 'you', createdAt: 1, updatedAt: 1, history: [], ...extra })
  const raw = {
    projects: [{ id: 'p', name: 'P', color: '#fff', folder: 'C:\\p' }],
    tasks: [
      task('c-late', 'pending', { createdAt: 1_760_800_000_000 }),
      task('dragged-top', 'pending', { createdAt: 1_760_900_000_000, order: 5 }),
      task('c-early', 'pending', { createdAt: 1_760_700_000_000 }),
      task('done-old', 'done', { updatedAt: 1_760_000_000_000 }),
      task('done-new', 'done', { updatedAt: 1_760_500_000_000 }),
      task('general', 'pending', { projectId: undefined, createdAt: 3 }),
    ],
  }
  const out = migrate(raw, NOW)
  const lane = (status: string, projectId?: string) => out.tasks.filter((t) => t.status === status && t.projectId === projectId).sort((a, b) => a.order - b.order)

  it('keeps the on-screen sequence of each lane', () => {
    expect(lane('pending', 'p').map((t) => t.id)).toEqual(['dragged-top', 'c-early', 'c-late'])
    expect(lane('done', 'p').map((t) => t.id)).toEqual(['done-new', 'done-old'])
  })

  it('numbers each lane 1024, 2048, … and keeps general tasks in their own lane', () => {
    expect(lane('pending', 'p').map((t) => t.order)).toEqual([1024, 2048, 3072])
    expect(lane('done', 'p').map((t) => t.order)).toEqual([1024, 2048])
    expect(lane('pending', undefined).map((t) => t.order)).toEqual([1024])
  })

  it('leaves no order above 1e9 (negative)', () => {
    expect(out.tasks.every((t) => t.order < 1e9)).toBe(true)
  })
})

describe('v4 to v5 (T15.01 AC 1, 2)', () => {
  const v4 = () => JSON.parse(readFileSync(path.join(import.meta.dirname, '../../tests/fixtures/migrations/store-v4.json'), 'utf8')) as Record<string, any>
  const FOLDER = v4().projects[0].folder
  const alive = (pid: number) => pid === 4242
  const migrated = () => migrate(v4(), NOW, alive)
  const task = (store: ReturnType<typeof migrated>, id: string) => store.tasks.find((t) => t.id === id)!

  it('v4 → v5 turns background sessions into records', () => {
    const store = migrated()
    expect(store.schemaVersion).toBe(6)
    expect(store.sessions.map((s) => s.id)).toEqual(['s-t-bg-working', 's-t-bg-waiting', 's-t-bg-review', 's-t-desktop'])
    expect(store.sessions[0]).toEqual({
      id: 's-t-bg-working',
      claudeSessionId: 'cli-working',
      accountId: 'system',
      owner: { kind: 'task', taskId: 't-bg-working' },
      cwd: FOLDER,
      title: 'Task t-bg-working',
      view: 'chat',
      permissionMode: 'auto',
      model: 'sonnet',
      state: 'working',
      pid: 4242,
      createdAt: 5000,
      updatedAt: 6000,
      lastActivityAt: 6000,
      rev: 1,
    })
    expect(task(store, 't-bg-working').session).toEqual({ kind: 'app', appSessionId: 's-t-bg-working', folder: FOLDER, prompt: 'Do it', startedAt: 5000, manualMoveAt: 5500 })
  })

  it('maps the state from the task status, and the process only counts while it is alive', () => {
    const store = migrated()
    const state = (id: string) => store.sessions.find((s) => s.id === id)!.state
    expect([state('s-t-bg-working'), state('s-t-bg-waiting'), state('s-t-bg-review')]).toEqual(['working', 'waiting', 'idle'])
    const raw = v4()
    raw.tasks[0].session.pid = 99
    expect(migrate(raw, NOW, alive).sessions[0]).toMatchObject({ state: 'idle', pid: 99 })
    expect(migrate(v4(), NOW, () => false).sessions[0].state).toBe('idle')
  })

  it('copies the question, the final text and the failure, and leaves the task its own copies', () => {
    const store = migrated()
    expect(store.sessions[1]).toMatchObject({ question: 'Which one?', error: 'Usage limit reached', permissionMode: 'acceptEdits' })
    expect(store.sessions[2].finalText).toBe('All done.')
    expect(task(store, 't-bg-waiting').session).toEqual({
      kind: 'app',
      appSessionId: 's-t-bg-waiting',
      folder: FOLDER,
      prompt: 'Ask me',
      startedAt: 5000,
      question: 'Which one?',
      askedAt: 6100,
      stopped: { by: 'archive', at: 7000 },
    })
    expect(task(store, 't-bg-review').session).toMatchObject({ kind: 'app', finalText: 'All done.' })
  })

  it('leaves a background run that was never linked, a task without a session and a general chat as they were (negative)', () => {
    const store = migrated()
    const raw = v4()
    for (const id of ['t-bg-unlinked', 't-plain', 't-general']) expect(task(store, id)).toEqual(raw.tasks.find((t: { id: string }) => t.id === id))
  })

  it('keeps every task, its status, history, order and rev', () => {
    const raw = v4()
    const store = migrated()
    const retired = ['t-desktop', 't-launch']
    expect(store.tasks.filter((t) => !retired.includes(t.id)).map((t) => [t.id, t.status, t.order, t.rev, t.history])).toEqual(raw.tasks.filter((t: any) => !retired.includes(t.id)).map((t: any) => [t.id, t.status, t.order, t.rev, t.history]))
    expect(store.tasks.map((t) => [t.id, t.status, t.order, t.rev])).toEqual(raw.tasks.map((t: any) => [t.id, t.status, t.order, t.rev]))
    expect(store).toMatchObject({ projects: raw.projects, meta: raw.meta, deletedFolders: [], pendingDeletes: [] })
  })

  it('adds an empty list when no session is linked', () => {
    const raw = v4()
    raw.tasks = raw.tasks.filter((t: any) => !t.session?.cliSessionId)
    expect(migrate(raw, NOW, alive).sessions).toEqual([])
  })

  it('v5 loads unchanged', () => {
    const once = migrated()
    expect(migrate(structuredClone(once), NOW + 1, () => true)).toEqual(once)
  })

  it('does not change the file it was given', () => {
    const raw = v4()
    migrate(raw, NOW, alive)
    expect(raw).toEqual(v4())
  })
})

describe('desktop links retired (T18.03 AC 1, 2)', () => {
  const v4 = () => JSON.parse(readFileSync(path.join(import.meta.dirname, '../../tests/fixtures/migrations/store-v4.json'), 'utf8')) as Record<string, any>
  const FOLDER = v4().projects[0].folder
  const store = migrate(v4(), NOW, () => false)
  const task = (id: string) => store.tasks.find((t) => t.id === id)!

  it('desktop sessions with a cliSessionId become app sessions that resume that session', () => {
    expect(store.sessions.find((s) => s.id === 's-t-desktop')).toEqual({
      id: 's-t-desktop',
      claudeSessionId: 'cli-desktop',
      accountId: 'system',
      owner: { kind: 'task', taskId: 't-desktop' },
      cwd: FOLDER,
      title: 'Task t-desktop',
      view: 'chat',
      permissionMode: 'acceptEdits',
      question: 'Sure?',
      state: 'waiting',
      createdAt: 5000,
      updatedAt: 5000,
      rev: 1,
    })
    expect(task('t-desktop').session).toEqual({ kind: 'app', appSessionId: 's-t-desktop', folder: FOLDER, prompt: 'Desktop', startedAt: 5000, question: 'Sure?', askedAt: 6000 })
    expect(task('t-desktop').history.at(-1)).toEqual({ at: NOW, status: 'waiting', text: HIST_MOVED_IN })
  })

  it('a pending launch with no session is cleared and the task keeps its lane, with C-HIST-1', () => {
    expect(task('t-launch').session).toBeUndefined()
    expect(task('t-launch').status).toBe('progress')
    expect(task('t-launch').history.at(-1)).toEqual({ at: NOW, status: 'progress', text: HIST_LAUNCH_CANCELLED })
    expect(store.sessions.some((s) => s.owner.kind === 'task' && s.owner.taskId === 't-launch')).toBe(false)
  })

  it('the copy says what the product copy says', () => {
    expect(HIST_LAUNCH_CANCELLED).toBe('Claude desktop launch cancelled: Claude now runs inside Command Center')
    expect(HIST_MOVED_IN).toBe('Conversation moved from Claude desktop. It continues here.')
  })

  it('a schema-5 store with a desktop link is retired on load, and loading the result again changes nothing', () => {
    const v5 = migrate(v4(), NOW, () => false)
    const old = structuredClone(v5) as any
    old.tasks.find((t: any) => t.id === 't-plain').session = { kind: 'desktop', folder: FOLDER, prompt: 'p', startedAt: 1, cliSessionId: 'cli-late', desktopSessionId: 'local_y' }
    const loaded = migrate(old, NOW + 5, () => false)
    expect(loaded.sessions.find((s) => s.id === 's-t-plain')).toMatchObject({ claudeSessionId: 'cli-late' })
    expect(loaded.tasks.find((t) => t.id === 't-plain')!.session).toMatchObject({ kind: 'app', appSessionId: 's-t-plain' })
    expect(migrate(structuredClone(loaded), NOW + 9, () => false)).toEqual(loaded)
  })

  it('drops settings.openIn and keeps the other settings', () => {
    expect(store.settings).toEqual({ assistantModel: 'opus', theme: 'system' })
    expect(JSON.stringify(store)).not.toContain('desktopSessionId')
  })

  it('T18.04 settings.terminal dropped: a v4 file and a schema-5 store that still has it load without it, and loading again changes nothing', () => {
    expect(JSON.stringify(v4().settings)).toContain('terminal')
    expect(store.settings).not.toHaveProperty('terminal')
    const v5 = structuredClone(store) as any
    v5.settings = { ...v5.settings, terminal: 'cmd', openIn: 'terminal', theme: 'dark' }
    const loaded = migrate(v5, NOW + 5, () => false)
    expect(loaded.settings).toEqual({ assistantModel: 'opus', theme: 'dark' })
    expect(migrate(structuredClone(loaded), NOW + 9, () => false)).toEqual(loaded)
  })
})

describe('v5 to v6 (T21.01 AC 1)', () => {
  const session = (id: string) => ({ id, claudeSessionId: `c-${id}`, owner: { kind: 'general' }, cwd: '/x', title: id, view: 'chat', permissionMode: 'default', state: 'idle', createdAt: 1, updatedAt: 2, rev: 3 })
  const v5 = (): Record<string, any> => ({
    schemaVersion: 5,
    projects: [{ id: 'p-1', name: 'One', color: 'cobalt', folder: '/p', createdAt: 1, rev: 1 }],
    tasks: [{ id: 't-1', projectId: 'p-1', title: 'T', details: '', status: 'pending', priority: 'none', order: 1024, createdAt: 1, updatedAt: 1, history: [], rev: 1 }],
    sessions: [session('s-1'), { ...session('s-2'), owner: { kind: 'project', projectId: 'p-1' }, model: 'sonnet' }],
    notebooks: [],
    deletedFolders: ['/gone'],
    pendingDeletes: [
      { id: 'd-1', kind: 'session', recordId: 's-3', at: 5, sessions: [session('s-3')] },
      { id: 'd-2', kind: 'task', recordId: 't-9', at: 6 },
    ],
    settings: { assistantModel: 'opus', theme: 'dark', notifications: 'on' },
    meta: { lastProjectId: 'p-1' },
  })

  it('T21.01 v5 → v6 adds accountId system to every session and nothing else', () => {
    const before = v5()
    const expected = structuredClone(before)
    expected.schemaVersion = 6
    for (const s of [...expected.sessions, ...expected.pendingDeletes[0].sessions]) s.accountId = 'system'
    const after = migrate(structuredClone(before), NOW, () => false)
    expect(after).toEqual(expected)
    expect(after.sessions.map((s) => s.accountId)).toEqual(['system', 'system'])
    expect(after.settings).not.toHaveProperty('claudeAccounts')
    expect(after.projects[0]).not.toHaveProperty('accountId')
  })

  it('a store already at v6 comes back as it is, and its sessions keep their account', () => {
    const six = { ...v5(), schemaVersion: 6, sessions: [{ ...session('s-1'), accountId: 'acc-work0001' }], pendingDeletes: [] }
    expect(migrate(structuredClone(six), NOW, () => false)).toEqual(six)
  })

  it('the big fixture loads with every session on system, and loading it again changes nothing', () => {
    const big = JSON.parse(readFileSync(path.join(import.meta.dirname, '../../tests/fixtures/stores/big.json'), 'utf8'))
    const loaded = migrate(big, NOW, () => false)
    expect(loaded.schemaVersion).toBe(6)
    expect(loaded.sessions.length).toBeGreaterThan(0)
    expect(loaded.sessions.every((s) => s.accountId === 'system')).toBe(true)
    expect(migrate(structuredClone(loaded), NOW, () => false)).toEqual(loaded)
  })
})
