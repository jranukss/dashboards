import { describe, expect, test } from 'vitest'
import type { LiveEntry } from '../../shared/live.ts'
import type { Task } from '../../shared/model.ts'
import { boardSummary, cardDue, cardLive, cardProps } from './boardCards.ts'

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
