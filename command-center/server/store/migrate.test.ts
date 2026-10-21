import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { migrate, StoreFormatError } from './migrate.ts'

/* eslint-disable @typescript-eslint/no-explicit-any */
const fixture = () => JSON.parse(readFileSync(path.join(import.meta.dirname, '../../tests/fixtures/poc-store.json'), 'utf8')) as Record<string, any>
const NOW = 1_790_000_000_000

describe('POC fixture to schema 4 (T02.03 AC 1, 5)', () => {
  const poc = fixture()
  const store = migrate(poc, NOW)
  const task = (id: string) => store.tasks.find((t) => t.id === id)!

  it('keeps every project and task, with revs', () => {
    expect(store.schemaVersion).toBe(4)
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
    const text = JSON.stringify(store)
    for (const key of ['owner', 'git', 'pr', 'branch', 'worktree', 'openPr', 'activity', 'turnEndsAt', 'transcriptKb', 'asked', 'description', 'ignoredFolders', 'claudeMd'])
      expect(text, key).not.toContain(`"${key}":`)
    expect(text).not.toContain('in_progress')
    expect(store.tasks.some((t) => 'owner' in t)).toBe(false)
  })

  it('turns a real session into a TaskSession and drops a simulated one', () => {
    expect(task('poc-t2').session).toEqual({
      kind: 'background',
      folder: 'C:\\fixtures\\playground',
      prompt: 'Wire the calendar refresh to the Refresh button on Home.',
      startedAt: 1760800100000,
      cliSessionId: 'fx-working',
      model: 'sonnet',
      lastActivityAt: 1760800200000,
    })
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
    const run = () => migrate({ schemaVersion: 5 })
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
