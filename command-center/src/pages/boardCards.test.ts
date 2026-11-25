import { describe, expect, test } from 'vitest'
import type { LiveEntry } from '../../shared/live.ts'
import type { Task } from '../../shared/model.ts'
import { boardSummary, cardAction, cardDue, cardLive, cardProps, launchTryAgainAt, LAUNCH_WAIT_MS } from './boardCards.ts'

const today = new Date(2026, 9, 26)

test('T05.02 a due date reads Oct 24, Today or Tomorrow, and an overdue one is red with N d late', () => {
  expect(cardDue('2026-11-03', today)).toEqual({ due: 'Nov 3' })
  expect(cardDue('2026-10-27', today)).toEqual({ due: 'Tomorrow' })
  expect(cardDue('2026-10-26', today)).toEqual({ due: 'Today', dueState: 'today' })
  expect(cardDue('2026-10-25', today)).toEqual({ due: 'Oct 25', dueState: 'late', dueLate: '1 d late' })
  expect(cardDue('2026-10-24', today)).toEqual({ due: 'Oct 24', dueState: 'late', dueLate: '2 d late' })
})

test('T05.02 a card gets its id, title, priority and due, and never a status or a handler', () => {
  const task = { id: 't1', title: 'Write', status: 'review', priority: 'high', due: '2026-10-27' } as Task
  const props = cardProps(task, today)
  expect(props).toEqual({ id: 't1', title: 'Write', priority: 'high', due: 'Tomorrow' })
  expect(Object.keys(props)).not.toContain('status')
  expect(cardProps({ ...task, due: undefined }, today)).toEqual({ id: 't1', title: 'Write', priority: 'high' })
})

test('T05.02 the summary names waiting first when above 0, else says nothing is waiting', () => {
  const counts = { pending: 4, progress: 1, waiting: 0, review: 4, done: 2 }
  expect(boardSummary(counts)).toBe('1 in progress · 4 in review · nothing waiting on you')
  expect(boardSummary({ ...counts, waiting: 2, review: 3 })).toBe('2 waiting on you · 1 in progress · 3 in review')
  expect(boardSummary({ pending: 0, progress: 0, waiting: 1, review: 0, done: 0 })).toBe('1 waiting on you')
  expect(boardSummary({ pending: 0, progress: 0, waiting: 0, review: 0, done: 0 })).toBe('nothing waiting on you')
})

describe('T07.08 cardLive', () => {
  const NOW = 10 * 60_000
  const entry = (over: Partial<LiveEntry> = {}): LiveEntry => ({ state: 'working', startedAt: 4 * 60_000, lastActivityAt: NOW - 1000, ...over })
  const task = (over: Partial<Task> = {}) => ({ id: 't1', title: 'Wire', status: 'progress', ...over }) as Task

  test('T16.04 a session the app just made reads "Starting Claude…" until it shows activity (C-START-24)', () => {
    const app = (session: Partial<NonNullable<Task['session']>> = {}, over: Partial<Task> = {}) => task({ session: { kind: 'app', folder: 'C:/p', prompt: 'p', startedAt: 1, appSessionId: 's-1', ...session }, ...over })
    expect(cardLive(app(), undefined, NOW)).toEqual({ state: 'none', live: 'Starting Claude…', liveTone: 'progress' })
    expect(cardLive(app({}, { status: 'pending' }), undefined, NOW)).toMatchObject({ live: 'Starting Claude…' })
    // Negative: with a live entry, after activity, stopped, or waiting, the line is not shown.
    expect(cardLive(app(), entry(), NOW).live).not.toBe('Starting Claude…')
    expect(cardLive(app({ lastActivityAt: 5 }), undefined, NOW).live).toBeUndefined()
    expect(cardLive(app({ stopped: { by: 'archive', at: 2 } }), undefined, NOW).live).not.toBe('Starting Claude…')
    expect(cardLive(app({}, { status: 'waiting' }), undefined, NOW).live).toBeUndefined()
  })

  test('a working task reads "Claude is working · N min", or its activity with the duration', () => {
    expect(cardLive(task(), entry(), NOW)).toEqual({ state: 'working', live: 'Claude is working · 6 min', liveTone: 'progress' })
    expect(cardLive(task(), entry({ activity: 'Editing calc.py', startedAt: 8 * 60_000 }), NOW)).toMatchObject({ live: 'Editing calc.py · 2 min' })
    expect(cardLive(task(), entry({ startedAt: NOW - 20_000 }), NOW)).toMatchObject({ live: 'Claude is working · now' })
  })

  test('a waiting task reads "Asked N min ago" with its question; a permission prompt asks to approve the step', () => {
    const waiting = task({ status: 'waiting', session: { askedAt: NOW - 4 * 60_000, question: 'Which one?' } as Task['session'] })
    expect(cardLive(waiting, entry({ state: 'waiting' }), NOW)).toEqual({ state: 'waiting', live: 'Asked 4 min ago', liveTone: 'waiting', question: 'Which one?' })
    const prompt = task({ status: 'waiting', session: { askedAt: NOW - 10_000, question: 'Approve the step in Claude' } as Task['session'] })
    expect(cardLive(prompt, entry({ state: 'waiting' }), NOW)).toMatchObject({ live: 'Asked just now', question: 'Approve the step in Claude' })
  })

  test('no dot when the session finished, is archived (quiet), or sits in another lane than its entry', () => {
    expect(cardLive(task(), entry({ state: 'finished' }), NOW)).toEqual({ state: 'none' })
    expect(cardLive(task(), entry({ quiet: true }), NOW)).toEqual({ state: 'none' })
    expect(cardLive(task({ status: 'pending' }), entry(), NOW)).toEqual({ state: 'none' })
    expect(cardLive(task(), undefined, NOW)).toEqual({ state: 'none' })
  })

  test('a waiting card keeps its question when no entry is known, and a general reply reads "Claude is replying…"', () => {
    const waiting = task({ status: 'waiting', session: { question: 'Which one?' } as Task['session'] })
    expect(cardLive(waiting, undefined, NOW)).toEqual({ state: 'none', question: 'Which one?' })
    expect(cardLive(task({ status: 'pending' }), entry({ replying: true }), NOW)).toEqual({ state: 'working', live: 'Claude is replying…', liveTone: 'progress' })
  })
})

describe('T07.04 the card of a task started in Claude', () => {
  const NOW = 10 * 60_000
  const session = { kind: 'desktop', folder: 'C:/p', prompt: 'p', startedAt: NOW } as const
  const task = (over: Partial<Task> = {}) => ({ id: 't1', title: 'Add divide', projectId: 'p', status: 'pending', ...over }) as Task
  const launching = (at: number) => task({ status: 'progress', session: { ...session, launch: { at } } })

  test('a project task with no conversation that is not Done offers Start in Claude; general, Done and read-only tasks offer nothing (negative)', () => {
    for (const status of ['pending', 'progress', 'waiting', 'review'] as const) expect(cardAction(task({ status }), NOW)).toEqual({ action: 'start' })
    expect(cardAction(task({ status: 'done' }), NOW)).toEqual({})
    expect(cardAction(task({ projectId: undefined }), NOW)).toEqual({})
  })

  test('a launch under 2 minutes has no action and says what to do; at 2 minutes it offers Try again, and it never goes back to Start in Claude', () => {
    const at = NOW - 119_999
    expect(cardAction(launching(at), NOW)).toEqual({})
    expect(cardLive(launching(at), undefined, NOW)).toEqual({ state: 'none', liveTone: 'idle', live: 'Opened in Claude desktop · confirm the folder and press send' })
    for (const later of [NOW + 1, NOW + 60 * 60_000, NOW + 30 * 24 * 60 * 60_000]) {
      expect(cardAction(launching(at), later)).toEqual({ action: 'retry' })
      expect(cardLive(launching(at), undefined, later)).toMatchObject({ liveTone: 'idle', live: 'Not started yet? Press send in Claude desktop, or try again.' })
    }
    expect(launchTryAgainAt(launching(at))).toBe(at + LAUNCH_WAIT_MS)
    expect(launchTryAgainAt(task())).toBeUndefined()
  })

  test('a linked session shows the Claude tag and Open conversation, and its launch is over', () => {
    const linked = task({ status: 'progress', session: { ...session, cliSessionId: 'cli-1', desktopSessionId: 'local_1' } })
    expect(cardAction(linked, NOW)).toEqual({ claude: true, action: 'open' })
    expect(launchTryAgainAt(linked)).toBeUndefined()
    expect(cardAction(task({ chat: { sessionId: 's', startedAt: 1, messages: [] } }), NOW)).toEqual({ claude: true, action: 'open' })
  })

  test('T07.06 a waiting task with a session says Respond, in any other lane Open conversation', () => {
    const waiting = task({ status: 'waiting', session: { ...session, cliSessionId: 'cli-1', desktopSessionId: 'local_1' } })
    expect(cardAction(waiting, NOW)).toEqual({ claude: true, action: 'respond' })
    expect(cardAction({ ...waiting, status: 'review' }, NOW)).toEqual({ claude: true, action: 'open' })
    expect(cardAction(task({ status: 'waiting', chat: { sessionId: 's', startedAt: 1, messages: [] } }), NOW)).toEqual({ claude: true, action: 'open' })
  })
})

describe('T07.09 cardLive for a run that archiving or deleting stopped', () => {
  const stopped = (by: 'archive' | 'delete' | 'you' | 'helper-restart' | 'helper-stop', status: Task['status'] = 'waiting') => ({ id: 't1', title: 'Wire', status, session: { kind: 'background', stopped: { by, at: 1 } } }) as Task
  const entry: LiveEntry = { state: 'working', startedAt: 1, lastActivityAt: 2 }

  test('the archived board says it plainly, with no dot and no pulse state; live again it says how to go on (Q-038, CR-014)', () => {
    expect(cardLive(stopped('archive'), entry, 10, true)).toEqual({ state: 'none', live: 'Stopped when the project was archived', liveTone: 'idle' })
    expect(cardLive(stopped('archive'), undefined, 10)).toEqual({ state: 'none', live: 'Stopped when the project was archived. Respond to continue.', liveTone: 'idle' })
    expect(cardLive(stopped('delete'), undefined, 10)).toMatchObject({ live: 'Stopped when the project was deleted. Respond to continue.' })
  })

  test('T20.02 a session the helper restart stopped says C-HLP-11 on its card, also on an archived board', () => {
    const line = 'Stopped because the background helper restarted. Respond to continue.'
    expect(cardLive(stopped('helper-restart'), undefined, 10)).toEqual({ state: 'none', live: line, liveTone: 'idle' })
    expect(cardLive(stopped('helper-restart'), entry, 10, true)).toMatchObject({ live: line })
    expect(cardLive(stopped('helper-restart', 'review'), undefined, 10).live).toBeUndefined()
  })

  test('T20.03 a session the helper stop stopped says C-HLP-10 on its card, also on an archived board', () => {
    const line = 'Stopped when the background helper was stopped. Respond to continue.'
    expect(cardLive(stopped('helper-stop'), undefined, 10)).toEqual({ state: 'none', live: line, liveTone: 'idle' })
    expect(cardLive(stopped('helper-stop'), entry, 10, true)).toMatchObject({ live: line })
    expect(cardLive(stopped('helper-stop', 'review'), undefined, 10).live).toBeUndefined()
  })

  test('a run Juan stopped, or a card that left Waiting, gets no such line (negative)', () => {
    expect(cardLive(stopped('you'), undefined, 10).live).toBeUndefined()
    expect(cardLive(stopped('archive', 'review'), undefined, 10).live).toBeUndefined()
  })
})
