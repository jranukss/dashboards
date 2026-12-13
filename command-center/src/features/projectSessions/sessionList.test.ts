import { describe, expect, test } from 'vitest'
import type { ClaudeSession } from '../../../shared/model.ts'
import { lastActiveText, orderSessions, rowLine, rowState, summaryLine, waitingCount } from './sessionList.ts'

const NOW = new Date('2026-11-23T12:00:00').getTime()
const MIN = 60_000

const session = (id: string, over: Partial<ClaudeSession> = {}): ClaudeSession => ({
  id,
  claudeSessionId: `c-${id}`,
  accountId: 'system',
  owner: { kind: 'project', projectId: 'p' },
  cwd: 'C:/fixtures/p',
  title: id,
  view: 'chat',
  permissionMode: 'default',
  state: 'idle',
  createdAt: NOW - 60 * MIN,
  updatedAt: NOW - 60 * MIN,
  rev: 1,
  ...over,
})

describe('orderSessions', () => {
  test('waiting for Juan first, then working, then the rest by last activity, newest first', () => {
    const list = [
      session('old-idle', { lastActivityAt: NOW - 50 * MIN }),
      session('work-old', { state: 'working', lastActivityAt: NOW - 9 * MIN }),
      session('new-idle', { lastActivityAt: NOW - 2 * MIN }),
      session('wait', { state: 'waiting', lastActivityAt: NOW - 30 * MIN }),
      session('work-new', { state: 'working', lastActivityAt: NOW - MIN }),
      session('stopped', { state: 'stopped', lastActivityAt: NOW - 20 * MIN }),
      session('no-activity', { updatedAt: NOW - 40 * MIN }),
    ]
    expect(orderSessions(list).map((s) => s.id)).toEqual(['wait', 'work-new', 'work-old', 'new-idle', 'stopped', 'no-activity', 'old-idle'])
    expect(list.map((s) => s.id)[0]).toBe('old-idle')
  })
})

test('waitingCount and the C-SES-14 line leave out a part that is 0, and say nothing when both are 0', () => {
  const list = [session('a', { state: 'waiting' }), session('b', { state: 'waiting' }), session('c', { state: 'working' }), session('d')]
  expect(waitingCount(list)).toBe(2)
  expect(summaryLine(list)).toBe('2 waiting for you · 1 working')
  expect(summaryLine([session('a', { state: 'waiting' })])).toBe('1 waiting for you')
  expect(summaryLine([session('a', { state: 'working' })])).toBe('1 working')
  expect(summaryLine([session('a')])).toBeUndefined()
  expect(waitingCount([])).toBe(0)
})

test('rowState maps a failed session to Stopped', () => {
  expect(['idle', 'working', 'waiting', 'stopped', 'failed'].map((state) => rowState(session('x', { state: state as ClaudeSession['state'] })))).toEqual(['idle', 'working', 'waiting', 'stopped', 'stopped'])
})

test('rowLine is the request while waiting, then the last text, then the error', () => {
  expect(rowLine(session('x', { state: 'waiting', question: 'Run `npm test`?', finalText: 'Earlier text' }))).toBe('Run `npm test`?')
  expect(rowLine(session('x', { finalText: 'Done. I updated the checklist.' }))).toBe('Done. I updated the checklist.')
  expect(rowLine(session('x', { state: 'failed', error: 'Claude stopped: usage limit.' }))).toBe('Claude stopped: usage limit.')
  expect(rowLine(session('x'))).toBeUndefined()
})

test('lastActiveText follows C-SES-2: minutes, hours, then the date', () => {
  expect(lastActiveText(session('x', { lastActivityAt: NOW - 20_000 }), NOW)).toBe('Last active just now')
  expect(lastActiveText(session('x', { lastActivityAt: NOW - 4 * MIN }), NOW)).toBe('Last active 4 min ago')
  expect(lastActiveText(session('x', { updatedAt: NOW - 3 * 60 * MIN }), NOW)).toBe('Last active 3 h ago')
  expect(lastActiveText(session('x', { lastActivityAt: new Date('2026-11-17T09:00:00').getTime() }), NOW)).toBe('Last active Nov 17')
})
