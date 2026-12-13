import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { migrate } from '../../server/store/migrate.ts'
import { isoDate, isIsoDate, weekOf } from '../../shared/dates.ts'
import type { Store } from '../../shared/model.ts'
import { makeSandboxProject, tempFolder } from './sandbox.ts'
import { bigJson } from './stores/big.ts'
import { loadFixtureStore, readFixtureStore, resolvePlaceholders, STORE_NAMES, STORES_DIR } from './stores.ts'

const roots: string[] = []
const sandbox = () => {
  const root = tempFolder('cc-stores-test-')
  roots.push(root)
  return root
}
afterAll(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })))

const NOW = new Date(2026, 9, 25, 14, 30)
const day = (n: number) => isoDate(new Date(2026, 9, 25 + n))
const STATUSES = ['pending', 'progress', 'waiting', 'review', 'done']
const COLORS = ['cobalt', 'violet', 'green', 'amber', 'rose', 'teal']

/** The shape of shared/model.ts, checked by hand: the types only exist at compile time. */
function expectValidStore(store: Store) {
  const ids = (list: { id: string }[]) => list.map((x) => x.id)
  for (const list of [store.projects, store.tasks, store.sessions]) expect(new Set(ids(list)).size, 'unique ids').toBe(list.length)
  for (const p of store.projects) {
    expect(COLORS, p.id).toContain(p.color)
    expect([typeof p.name, typeof p.folder, typeof p.createdAt, typeof p.rev], p.id).toEqual(['string', 'string', 'number', 'number'])
    if (p.closedAt !== undefined) expect(typeof p.closedAt).toBe('number')
  }
  for (const t of store.tasks) {
    expect(STATUSES, t.id).toContain(t.status)
    expect(['none', 'low', 'medium', 'high'], t.id).toContain(t.priority)
    expect([typeof t.title, typeof t.details, typeof t.order, typeof t.createdAt, typeof t.updatedAt, typeof t.rev], t.id).toEqual(['string', 'string', 'number', 'number', 'number', 'number'])
    if (t.projectId) expect(ids(store.projects), t.id).toContain(t.projectId)
    if (t.due !== undefined) expect(isIsoDate(t.due), `${t.id} due ${t.due}`).toBe(true)
    expect(t.doneAt !== undefined, `${t.id} doneAt only when done`).toBe(t.status === 'done')
    for (const h of t.history) expect([typeof h.at, STATUSES.includes(h.status), typeof h.text], t.id).toEqual(['number', true, 'string'])
    if (t.session) {
      expect(['background', 'app'], t.id).toContain(t.session.kind)
      if (t.session.kind === 'app') expect(ids(store.sessions), t.id).toContain(t.session.appSessionId)
      expect([typeof t.session.folder, typeof t.session.prompt, typeof t.session.startedAt], t.id).toEqual(['string', 'string', 'number'])
    }
  }
  for (const s of store.sessions) expect(typeof s.accountId, s.id).toBe('string')
  for (const nb of store.notebooks) {
    const clients = ids(nb.clients)
    for (const e of nb.entries) {
      expect(clients, e.id).toContain(e.clientId)
      expect([typeof e.at, isIsoDate(e.cycle)], e.id).toEqual(['number', true])
    }
  }
  expect(store.calendar?.events.every((e) => typeof e.start === 'number' && typeof e.end === 'number') ?? true).toBe(true)
}

describe('named fixture stores (T02.08)', () => {
  it('has exactly the stores default, empty, big and accounts, each a schema-5 file (accounts: schema 6)', () => {
    expect(readdirSync(STORES_DIR).filter((f) => f.endsWith('.json')).sort()).toEqual(STORE_NAMES.map((n) => `${n}.json`).sort())
    for (const name of STORE_NAMES) expect(readFixtureStore(name), name).toMatchObject({ schemaVersion: name === 'accounts' ? 6 : 5 })
  })

  it.each(STORE_NAMES)('%s loads through migrate, once, and validates against the model (AC 1)', (name) => {
    const migrated = migrate(loadFixtureStore(name, sandbox(), NOW), NOW.getTime())
    expect(migrate(structuredClone(migrated), NOW.getTime())).toEqual(migrated)
    expectValidStore(migrated)
  })

  it('default and big hold v1 Claude desktop links, which load as app sessions (T18.03)', () => {
    for (const name of ['default', 'big'] as const) {
      const raw = loadFixtureStore(name, sandbox(), NOW)
      const desktop = raw.tasks.filter((t) => (t.session?.kind as string) === 'desktop')
      expect(desktop.length, name).toBeGreaterThan(0)
      const migrated = migrate(raw, NOW.getTime())
      expect(migrated.tasks.filter((t) => (t.session?.kind as string) === 'desktop'), name).toEqual([])
      expect(migrated.sessions.length - raw.sessions.length, name).toBe(desktop.length)
    }
  })

  it('big.json is what big.ts generates (regenerate it when they differ)', () => {
    expect(readFileSync(path.join(STORES_DIR, 'big.json'), 'utf8')).toBe(bigJson())
  })

  it('big has 500 tasks across 50 projects and 30 linked sessions, with no general tasks', () => {
    const store = loadFixtureStore('big', sandbox(), NOW)
    expect(store.tasks).toHaveLength(500)
    expect(store.projects).toHaveLength(50)
    expect(new Set(store.tasks.map((t) => t.projectId)).size).toBe(50)
    expect(store.tasks.filter((t) => t.session)).toHaveLength(30)
    expect(new Set(store.tasks.map((t) => t.status)).size).toBe(5)
  })

  it('empty has no projects, no tasks and a notebook with no clients', () => {
    const store = loadFixtureStore('empty', sandbox(), NOW)
    expect(store.projects).toEqual([])
    expect(store.tasks).toEqual([])
    expect(store.notebooks).toMatchObject([{ id: 'weekly-sync', clients: [], entries: [] }])
  })

  it('default holds the planned projects, tasks, notebook and calendar, and no hooks record', () => {
    const store = loadFixtureStore('default', sandbox(), NOW)
    expect(store.projects.map((p) => [p.id, p.name, p.color, p.closedAt !== undefined])).toEqual([
      ['p-playground', 'Playground', 'cobalt', false],
      ['p-dashboards', 'Dashboards', 'violet', false],
      ['p-acme', 'Acme Portal', 'green', false],
      ['p-oldsite', 'Old Site', 'amber', true],
    ])
    expect(isoDate(new Date(store.projects[3].closedAt!))).toBe('2026-10-10')
    const task = (id: string) => store.tasks.find((t) => t.id === id)!
    expect(store.tasks.map((t) => t.id).sort()).toEqual(
      [
        't-onboarding', 't-login-copy', 't-long-title', 't-overdue', 't-working', 't-waiting', 't-needs-input', 't-review-1', 't-review-2', 't-review-3', 't-done-today', 't-done-old',
        't-dash-review', 't-dash-due-today', 't-old-stopped', 't-old-pending', 't-kevin', 't-steven', 't-general-done',
      ].sort(),
    )
    expect(task('t-onboarding')).toMatchObject({ projectId: 'p-playground', title: 'Write onboarding checklist', status: 'pending', priority: 'high' })
    expect(task('t-long-title').title).toHaveLength(180)
    expect(task('t-waiting').session).toMatchObject({ kind: 'desktop', cliSessionId: 'fx-asked' })
    expect(task('t-waiting').session!.question).toHaveLength(2000)
    expect(task('t-working')).toMatchObject({ status: 'progress', session: { kind: 'background', cliSessionId: 'fx-working' } })
    expect(task('t-needs-input')).toMatchObject({ status: 'waiting', session: { kind: 'background', cliSessionId: 'fx-needs-input' } })
    expect(task('t-review-1')).toMatchObject({ status: 'review', session: { kind: 'desktop', cliSessionId: 'fx-finished' } })
    expect(task('t-review-2').session).toBeUndefined()
    expect(task('t-review-3').session).toBeUndefined()
    expect(task('t-old-stopped')).toMatchObject({ projectId: 'p-oldsite', status: 'waiting', session: { kind: 'background', stopped: { by: 'archive' } } })
    expect(store.sessions.map((s) => [s.id, s.owner.kind])).toEqual(expect.arrayContaining([['s-play-1', 'project'], ['s-general-1', 'general'], ['s-acme-1', 'project'], ['s-oldsite-1', 'project']]))
    expect(task('t-kevin')).toMatchObject({ title: 'Give Kevin feedback about undocumented Jira tickets', status: 'pending' })
    expect(task('t-kevin').projectId).toBeUndefined()
    expect(task('t-steven')).toMatchObject({ status: 'progress', chat: { sessionId: 'fx-chat' } })
    expect(task('t-steven').projectId).toBeUndefined()
    expect(task('t-general-done').status).toBe('done')
    expect(store.meta.hooks).toBeUndefined()

    const nb = store.notebooks[0]
    expect(nb.clients.map((c) => [c.name, c.removedAt !== undefined])).toEqual([['Acme Corp', false], ['Globex', false], ['Initech', false], ['Umbrella Health', false], ['Hooli Old', true]])
    const week = weekOf(NOW).due
    const lastWeek = day(2 - 7) // NOW is a Sunday: this week's due day is Tuesday the 27th
    const entries = (cycle: string) => nb.entries.filter((e) => e.cycle === cycle)
    expect(week).toBe(day(2))
    expect(entries(week).map((e) => e.clientId)).toEqual(['c-acme', 'c-globex', 'c-globex'])
    expect(entries(lastWeek)).toHaveLength(2)
    expect(nb.entries.filter((e) => e.clientId === 'c-hooli')).toHaveLength(1)

    const [now, soon, later] = store.calendar!.events
    expect(now.start).toBeLessThan(NOW.getTime())
    expect(now.end).toBeGreaterThan(NOW.getTime())
    expect(soon).toMatchObject({ start: NOW.getTime() + 25 * 60_000 })
    expect(soon.joinUrl).toMatch(/^https:\/\//)
    expect(later.start).toBeGreaterThan(soon.end)
    expect(later.joinUrl).toBeUndefined()
  })

  it('every default entry sits inside its cycle week and no timestamp is in the future', () => {
    const store = loadFixtureStore('default', sandbox(), NOW)
    for (const e of store.notebooks[0].entries) {
      const week = weekOf(new Date(e.at))
      expect(e.cycle, e.id).toBe(week.due)
    }
    for (const t of store.tasks) expect(Math.max(t.createdAt, t.updatedAt, t.doneAt ?? 0), t.id).toBeLessThanOrEqual(NOW.getTime())
  })

  it('resolves due dates against the start time: overdue is yesterday, onboarding tomorrow, due-today today (AC 2)', () => {
    const due = (now: Date) => {
      const store = loadFixtureStore('default', sandbox(), now)
      const get = (id: string) => store.tasks.find((t) => t.id === id)!.due
      return [get('t-overdue'), get('t-onboarding'), get('t-dash-due-today')]
    }
    expect(due(NOW)).toEqual([day(-1), day(1), day(0)])
    // across a month and a leap-day boundary
    expect(due(new Date(2028, 1, 29, 23, 59))).toEqual(['2028-02-28', '2028-03-01', '2028-02-29'])
  })

  it('a task done today is done today even a minute after midnight', () => {
    const store = loadFixtureStore('default', sandbox(), new Date(2026, 9, 25, 0, 1))
    const doneAt = store.tasks.find((t) => t.id === 't-done-today')!.doneAt!
    expect(isoDate(new Date(doneAt))).toBe('2026-10-25')
    expect(isoDate(new Date(store.tasks.find((t) => t.id === 't-done-old')!.doneAt!))).toBe('2026-10-17')
  })

  it('points Playground at the sandbox folder, Dashboards at a CRLF CLAUDE.md and Acme at a folder that does not exist (AC 3)', () => {
    const root = sandbox()
    const playground = makeSandboxProject(root)
    const store = loadFixtureStore('default', root, NOW)
    const folder = (id: string) => store.projects.find((p) => p.id === id)!.folder
    expect(folder('p-playground')).toBe(playground)
    expect(playground).toContain(' ')
    expect(existsSync(path.join(playground, 'CLAUDE.md'))).toBe(false)
    const claude = readFileSync(path.join(folder('p-dashboards'), 'CLAUDE.md'), 'utf8')
    expect(claude).toContain('\r\n')
    expect(claude.replaceAll('\r\n', '')).not.toContain('\n')
    expect(existsSync(folder('p-oldsite'))).toBe(true)
    expect(folder('p-acme').startsWith(root + path.sep)).toBe(true)
    expect(existsSync(folder('p-acme'))).toBe(false)
    for (const t of store.tasks) if (t.session) expect(t.session.folder.startsWith(root + path.sep), t.id).toBe(true)
  })

  it('creates folders only inside the sandbox it is given (negative)', () => {
    const parent = sandbox()
    const root = path.join(parent, 'box')
    mkdirSync(root)
    loadFixtureStore('big', root, NOW)
    loadFixtureStore('default', root, NOW)
    expect(readdirSync(parent)).toEqual(['box'])
    expect(readdirSync(path.join(root, 'big'))).toHaveLength(50)
  })
})

describe('resolvePlaceholders', () => {
  const at = (value: unknown) => resolvePlaceholders(value, NOW, path.join('C:', 'box'))

  it('resolves dates, instants, cycles and sandbox paths, in nested values', () => {
    expect(at({ a: ['{{TODAY}}', '{{TODAY+1}}', '{{TODAY-30}}'], b: '{{NOW}}', c: '{{NOW+25m}}', d: '{{NOW-2h}}', e: '{{NOW-8d}}', f: '{{NOW+90s}}' })).toEqual({
      a: ['2026-10-25', '2026-10-26', '2026-09-25'],
      b: NOW.getTime(),
      c: NOW.getTime() + 25 * 60_000,
      d: NOW.getTime() - 2 * 3_600_000,
      e: NOW.getTime() - 8 * 86_400_000,
      f: NOW.getTime() + 90_000,
    })
    expect(at('{{TODAY-7@12:00}}')).toBe(new Date(2026, 9, 18, 12, 0).getTime())
    expect(at(['{{CYCLE}}', '{{CYCLE-1}}'])).toEqual(['2026-10-27', '2026-10-20'])
    expect(at('{{SANDBOX}}/Fixture A')).toBe(path.join('C:', 'box', 'Fixture A'))
    expect(at('{{SANDBOX_MISSING}}/Fixture B')).toBe(path.join('C:', 'box', 'missing', 'Fixture B'))
  })

  it('leaves other values alone and refuses an unknown placeholder (negative)', () => {
    expect(at({ n: 3, s: 'plain', t: true, z: null })).toEqual({ n: 3, s: 'plain', t: true, z: null })
    expect(() => at('{{TOMORROW}}')).toThrow('Unknown fixture placeholder')
    expect(() => at('{{NOW+5}}')).toThrow('Unknown fixture placeholder')
    expect(() => at('{{SANDBOX}}/{{TODAY}}')).toThrow('Unknown fixture placeholder')
  })

  it('no stored file keeps a placeholder after resolving', () => {
    for (const name of STORE_NAMES) expect(JSON.stringify(loadFixtureStore(name, sandbox(), NOW)), name).not.toContain('{{')
  })
})
