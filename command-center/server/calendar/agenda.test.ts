import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { CalendarCache } from '../../shared/model.ts'
import { STUB_CLAUDE, tempFolder } from '../../tests/fixtures/sandbox.ts'
import { fileBackend } from '../store/backend.ts'
import { openStore } from '../store/store.ts'
import type { Store, StoreChange } from '../store/store.ts'
import { createAgenda, LIST_EVENTS_TOOL, NOT_CHECKED, UNREADABLE } from './agenda.ts'
import type { Agenda, AgendaOptions } from './agenda.ts'

let root = ''
let home = ''
let calls = ''
let store: Store
let agenda: Agenda
/** Environment of the stub `claude`: `CC_STUB_CALENDAR` and `CC_STUB_CALENDAR_EVENTS` are set per test. */
let stubEnv: Record<string, string | undefined> = {}
let clock: () => number

const recorded = (): { args: string[]; cwd: string }[] =>
  readFileSync(calls, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l))
const callCount = () => {
  try {
    return recorded().length
  } catch {
    return 0
  }
}
const argAfter = (args: string[], flag: string) => args[args.indexOf(flag) + 1]
const calendar = (): CalendarCache => store.get().calendar!
const titles = () => calendar().events.map((e) => e.title)
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function until(done: () => boolean) {
  for (let i = 0; i < 400 && !done(); i++) await wait(25)
  expect(done()).toBe(true)
}

/** An event the stub answers with. */
const event = (title: string, start: string, end: string, extra: Record<string, unknown> = {}) => ({ title, start, end, joinUrl: '', meta: '', ...extra })

function makeAgenda(over: Partial<AgendaOptions> = {}) {
  agenda = createAgenda({
    store,
    home,
    cwd: path.join(root, 'data', 'conversations'),
    claude: () => ({ bin: STUB_CLAUDE, dataDir: path.join(root, 'data'), env: { ...process.env, CC_CLAUDE_HOME: home, CC_CLAUDE_ARGS_LOG: calls, ...stubEnv } }),
    now: clock,
    ...over,
  })
  return agenda
}

beforeEach(async () => {
  root = tempFolder('cc-agenda-')
  home = path.join(root, 'claude')
  calls = path.join(root, 'calls.jsonl')
  mkdirSync(home, { recursive: true })
  stubEnv = {}
  clock = () => Date.now()
  store = await openStore(fileBackend(path.join(root, 'data'), { log: () => undefined }))
  store.apply((d) => {
    d.settings.assistantModel = 'sonnet'
  })
})

afterEach(async () => {
  agenda.close()
  await store.close()
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

describe('agenda: refresh', { timeout: 30_000 }, () => {
  it('T09.04 AC 1: three events from the stub are cached with fetchedAt and state ok, ordered by start; the call uses only the calendar tools', async () => {
    clock = () => new Date(2026, 10, 10, 9, 5).getTime()
    const cache = await makeAgenda().refresh()

    expect(cache).toBe(calendar())
    expect(titles()).toEqual(['Team standup', 'Design review', 'Client call'])
    expect(calendar()).toMatchObject({ state: 'ok', fetchedAt: clock() })
    expect(calendar()).not.toHaveProperty('lastError')
    expect(calendar().events[0]).toMatchObject({ joinUrl: 'https://meet.google.com/abc-defg-hij' })
    expect(calendar().events[2]).toMatchObject({ joinUrl: 'https://example.com/join/client' })
    expect(calendar().events[1]).toMatchObject({ meta: 'Room 2' })

    const [call, ...rest] = recorded()
    expect(rest).toEqual([])
    expect(call!.args).toEqual(expect.arrayContaining(['-p', '--output-format', 'json', '--tools', '', '--disable-slash-commands', '--allowedTools', LIST_EVENTS_TOOL, '--json-schema', '--session-id']))
    expect(call!.args).not.toContain('--strict-mcp-config')
    expect(call!.args).not.toContain('--resume')
  })

  it('T09.04 AC 2: a failed refresh keeps the cached events and marks them stale with the reason (negative: no empty list)', async () => {
    await makeAgenda().refresh()
    const before = calendar()
    stubEnv.CC_STUB_CALENDAR = 'error'
    const cache = await agenda.refresh()

    expect(cache.state).toBe('stale')
    expect(cache.lastError).toMatch(/asked to fail/)
    expect(cache.events).toEqual(before.events)
    expect(cache.fetchedAt).toBe(before.fetchedAt)
    expect(titles()).toHaveLength(3)

    stubEnv.CC_STUB_CALENDAR = 'ok'
    await agenda.refresh()
    expect(calendar().state).toBe('ok')
    expect(calendar()).not.toHaveProperty('lastError')
  })

  it('T09.04 a failed first refresh has no cache to fall back on: unavailable, with the reason', async () => {
    stubEnv.CC_STUB_CALENDAR = 'error'
    const cache = await makeAgenda().refresh()
    expect(cache).toMatchObject({ state: 'unavailable', events: [] })
    expect(cache.lastError).toMatch(/asked to fail/)
    expect(cache).not.toHaveProperty('fetchedAt')
  })

  it('T09.04 a connector that is not connected: disconnected with no cache, stale with one', async () => {
    stubEnv.CC_STUB_CALENDAR = 'disconnected'
    expect(await makeAgenda().refresh()).toMatchObject({ state: 'disconnected', events: [] })

    stubEnv.CC_STUB_CALENDAR = 'ok'
    await agenda.refresh()
    stubEnv.CC_STUB_CALENDAR = 'disconnected'
    expect(await agenda.refresh()).toMatchObject({ state: 'stale', lastError: expect.stringMatching(/not connected/) })
    expect(titles()).toHaveLength(3)
  })

  it('T09.04 an answer that is not {events: [...]} fails the refresh and keeps the cache', async () => {
    await makeAgenda().refresh()
    stubEnv.CC_STUB_CALENDAR_EVENTS = '"nothing"'
    expect(await agenda.refresh()).toMatchObject({ state: 'stale', lastError: UNREADABLE })
    expect(titles()).toHaveLength(3)
  })

  it('T09.04 AC 3: two refreshes at once run one claude call, and both get the same cache', async () => {
    makeAgenda()
    const [a, b] = await Promise.all([agenda.refresh(), agenda.refresh()])
    expect(callCount()).toBe(1)
    expect(a).toBe(b)
    expect(a.state).toBe('ok')

    await agenda.refresh()
    expect(callCount()).toBe(2)
  })

  it('T09.04 AC 6: the call uses the model Settings names now; a refresh already running keeps its own', async () => {
    makeAgenda()
    const running = agenda.refresh()
    store.apply((d) => {
      d.settings.assistantModel = 'haiku'
    })
    await running
    await agenda.refresh()
    expect(recorded().map((c) => argAfter(c.args, '--model'))).toEqual(['sonnet', 'haiku'])

    store.apply((d) => {
      d.settings.assistantModel = 'opus'
    })
    await agenda.refresh()
    expect(argAfter(recorded()[2]!.args, '--model')).toBe('opus')
  })
})

describe('agenda: answers', { timeout: 30_000 }, () => {
  it('T09.04 AC 7: out of order events with different offsets are cached by instant; all-day and unparseable ones are dropped (negative)', async () => {
    stubEnv.CC_STUB_CALENDAR_EVENTS = JSON.stringify([
      event('Afternoon', '2026-11-10T15:00:00-06:00', '2026-11-10T16:00:00-06:00'),
      event('Lisbon', '2026-11-10T12:00:00+01:00', '2026-11-10T13:00:00+01:00', { joinUrl: 'https://example.com/join/x', meta: 'Lisbon office' }),
      event('Holiday', '2026-11-10', '2026-11-11', { meta: 'All day' }),
      event('Broken', 'tomorrow', '2026-11-10T11:00:00-06:00'),
      event('Morning', '2026-11-10T10:00:00-06:00', '2026-11-10T10:30:00-06:00'),
    ])
    const cache = await makeAgenda().refresh()
    expect(cache.state).toBe('ok')
    expect(titles()).toEqual(['Lisbon', 'Morning', 'Afternoon'])
    expect(cache.events[0]).toMatchObject({ start: Date.parse('2026-11-10T05:00:00-06:00'), joinUrl: 'https://example.com/join/x', meta: 'Lisbon office' })
  })

  it('T09.04 AC 10: a non-Meet https link is kept; an empty or javascript: link leaves the event with no link', async () => {
    stubEnv.CC_STUB_CALENDAR_EVENTS = JSON.stringify([
      event('Zoom', '2026-11-10T10:00:00-06:00', '2026-11-10T11:00:00-06:00', { joinUrl: 'https://example.com/join/x' }),
      event('Empty', '2026-11-10T11:00:00-06:00', '2026-11-10T12:00:00-06:00'),
      event('Script', '2026-11-10T12:00:00-06:00', '2026-11-10T13:00:00-06:00', { joinUrl: 'javascript:alert(1)' }),
    ])
    await makeAgenda().refresh()
    expect(calendar().events.map((e) => e.joinUrl)).toEqual(['https://example.com/join/x', undefined, undefined])
  })

  it('T09.04 AC 9: [] with one list_events call is a real empty day: state ok, one call', async () => {
    await makeAgenda().refresh()
    stubEnv.CC_STUB_CALENDAR_EVENTS = '[]'
    const before = callCount()
    const cache = await agenda.refresh()
    expect(cache).toMatchObject({ state: 'ok', events: [] })
    expect(cache).not.toHaveProperty('lastError')
    expect(callCount() - before).toBe(1)
  })

  it('T09.04 AC 8: [] with no list_events call runs a second call; a second miss keeps the cache, stale, "The calendar was not checked" (negative)', async () => {
    await makeAgenda().refresh()
    const before = callCount()
    const kept = calendar()
    stubEnv.CC_STUB_CALENDAR = 'notool'
    const cache = await agenda.refresh()

    expect(callCount() - before).toBe(2)
    expect(NOT_CHECKED).toBe('The calendar was not checked')
    expect(cache).toMatchObject({ state: 'stale', lastError: NOT_CHECKED, events: kept.events, fetchedAt: kept.fetchedAt })
    expect(cache.events).toHaveLength(3)
  })

  it('T09.04 AC 8: with no cache, two misses are unavailable, never an ok empty day', async () => {
    stubEnv.CC_STUB_CALENDAR = 'notool'
    const cache = await makeAgenda().refresh()
    expect(callCount()).toBe(2)
    expect(cache).toMatchObject({ state: 'unavailable', lastError: NOT_CHECKED, events: [] })
  })

  it('T09.04 AC 8: events with no calendar tool call are not trusted either', async () => {
    stubEnv.CC_STUB_CALENDAR = 'notool'
    stubEnv.CC_STUB_CALENDAR_EVENTS = JSON.stringify([event('Invented', '2026-11-10T10:00:00-06:00', '2026-11-10T11:00:00-06:00')])
    expect(await makeAgenda().refresh()).toMatchObject({ state: 'unavailable', lastError: NOT_CHECKED, events: [] })
  })

  it('T21.03 the transcript is looked up in the home the lean call ran on (the global default account)', async () => {
    const account = path.join(root, 'account home')
    mkdirSync(account, { recursive: true })
    const claude = () => ({ bin: STUB_CLAUDE, dataDir: path.join(root, 'data'), home: account, env: { ...process.env, CC_CLAUDE_HOME: home, CLAUDE_CONFIG_DIR: account, CC_CLAUDE_ARGS_LOG: calls, ...stubEnv } })
    const cache = await makeAgenda({ home: path.join(root, 'elsewhere'), claude }).refresh()
    expect(cache).toMatchObject({ state: 'ok' })
    expect(cache.events).toHaveLength(3)
    expect(recorded()[0]).toMatchObject({ configDir: account })
  })

  it('T09.04 AC 8: a transcript that cannot be found counts as no tool call', async () => {
    const cache = await makeAgenda({ home: path.join(root, 'elsewhere') }).refresh()
    expect(callCount()).toBe(2)
    expect(cache).toMatchObject({ state: 'unavailable', lastError: NOT_CHECKED })
  })
})

describe('agenda: schedule', { timeout: 30_000 }, () => {
  it('T09.04 AC 4: with no tab connected nothing is refreshed on a schedule (negative)', async () => {
    makeAgenda({ refreshMs: 50 })
    await wait(400)
    expect(callCount()).toBe(0)
    expect(store.get().calendar).toBeUndefined()
  })

  it('T09.04 a tab connecting to an empty cache refreshes at once, then every interval while a tab stays; the last tab leaving stops it', async () => {
    makeAgenda({ refreshMs: 300 })
    agenda.connected(1)
    await until(() => callCount() >= 1 && store.get().calendar?.state === 'ok')
    await until(() => callCount() >= 3)

    agenda.connected(2)
    agenda.disconnected(1)
    await until(() => callCount() >= 4)
    agenda.disconnected(0)
    await wait(100)
    const settled = callCount()
    await wait(700)
    expect(callCount()).toBe(settled)
  })

  it('T09.04 a tab connecting to a cache under 10 minutes old does not refresh; one over 10 minutes old does', async () => {
    let at = new Date(2026, 10, 10, 9, 0).getTime()
    clock = () => at
    await makeAgenda().refresh()
    expect(callCount()).toBe(1)

    at += 9 * 60_000
    agenda.connected(1)
    await wait(300)
    expect(callCount()).toBe(1)

    agenda.disconnected(0)
    at += 2 * 60_000
    agenda.connected(1)
    await until(() => callCount() === 2)
    // Joins the call still running, so it does not outlive the test and write into the next one's folders.
    await agenda.refresh()
  })

  it('T09.04 AC 5: at local midnight the list empties and a refresh runs', async () => {
    const t0 = Date.now()
    const start = new Date(2026, 10, 10, 23, 59, 57, 500).getTime()
    clock = () => start + (Date.now() - t0)
    const changes: StoreChange[] = []
    makeAgenda()
    await agenda.refresh()
    expect(callCount()).toBe(1)
    agenda.connected(1)
    store.subscribe((c) => changes.push(c))

    await until(() => callCount() === 2 && calendar().fetchedAt! >= new Date(2026, 10, 11).getTime())
    const emptied = changes.some((c) => c.type === 'changes' && c.fields.calendar?.events.length === 0)
    expect(emptied).toBe(true)
    expect(titles()).toHaveLength(3)
  })

  it('T09.04 AC 5: at midnight with no tab open the list still empties, and the next tab refreshes at once', async () => {
    const t0 = Date.now()
    const start = new Date(2026, 10, 10, 23, 59, 57, 500).getTime()
    clock = () => start + (Date.now() - t0)
    await makeAgenda().refresh()
    expect(callCount()).toBe(1)

    await until(() => calendar().events.length === 0)
    await wait(200)
    expect(callCount()).toBe(1)

    agenda.connected(1)
    await until(() => callCount() === 2 && calendar().events.length === 3)
  })

  it('T09.04 a cache saved on an earlier day is emptied when the agenda starts, and refreshed when a tab connects', async () => {
    const yesterday = new Date(2026, 10, 9, 20, 0).getTime()
    store.apply((d) => {
      d.calendar = { events: [{ title: 'Old', start: yesterday, end: yesterday + 3_600_000 }], fetchedAt: yesterday, state: 'ok' }
    })
    clock = () => new Date(2026, 10, 10, 9, 0).getTime()
    makeAgenda()
    expect(calendar().events).toEqual([])
    expect(calendar().fetchedAt).toBe(yesterday)

    agenda.connected(1)
    await until(() => calendar().events.length === 3)
    expect(callCount()).toBe(1)
  })
})

describe('agenda: machine row', { timeout: 30_000 }, () => {
  it('T09.04 says Not checked yet until a refresh has run', () => {
    expect(makeAgenda().row()).toMatchObject({ id: 'calendar', label: 'Google Calendar', state: 'pending', reason: 'Not checked yet' })
  })

  it('T09.04 says "Connected through your claude.ai account · last updated HH:MM" after a refresh', async () => {
    clock = () => new Date(2026, 10, 10, 9, 5).getTime()
    await makeAgenda().refresh()
    expect(agenda.row()).toEqual({ id: 'calendar', label: 'Google Calendar', path: '', state: 'found', reason: 'Connected through your claude.ai account · last updated 09:05' })
  })

  it('T09.04 gives the reason when the refresh failed, with the time of the last good one', async () => {
    clock = () => new Date(2026, 10, 10, 9, 5).getTime()
    await makeAgenda().refresh()
    stubEnv.CC_STUB_CALENDAR = 'notool'
    await agenda.refresh()
    expect(agenda.row()).toMatchObject({ state: 'cant-read', reason: `Couldn't refresh: ${NOT_CHECKED} · last updated 09:05` })
  })

  it('T09.04 says not connected, or unavailable, with no cache', async () => {
    stubEnv.CC_STUB_CALENDAR = 'disconnected'
    await makeAgenda().refresh()
    expect(agenda.row()).toMatchObject({ state: 'not-found', reason: expect.stringMatching(/^Not connected: connect Google Calendar to your claude\.ai account/) })

    store.apply((d) => {
      delete d.calendar
    })
    stubEnv.CC_STUB_CALENDAR = 'error'
    await agenda.refresh()
    expect(agenda.row()).toMatchObject({ state: 'cant-read', reason: expect.stringMatching(/^Couldn't refresh: .*asked to fail/) })
  })
})
