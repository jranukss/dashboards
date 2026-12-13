import { describe, expect, it } from 'vitest'
import { task } from '../../../tests/store-builders.ts'
import type { LiveEntry } from '../../../shared/live.ts'
import type { ClaudeSession, Task } from '../../../shared/model.ts'
import { errorQuestion, taskTransition } from './taskStatus.ts'
import type { TurnEnd } from './taskStatus.ts'

const NOW = 1_000_000

const session = (over: Partial<ClaudeSession> = {}): ClaudeSession => ({
  id: 's1',
  claudeSessionId: 'c1',
  accountId: 'system',
  owner: { kind: 'task', taskId: 't1' },
  cwd: '/work',
  title: 'Fix it',
  view: 'chat',
  permissionMode: 'default',
  state: 'idle',
  createdAt: 1,
  updatedAt: 1,
  rev: 1,
  ...over,
})

const appTask = (over: Partial<Task> = {}, sessionOver: Partial<NonNullable<Task['session']>> = {}): Task => task({ id: 't1', projectId: 'p', session: { kind: 'app', folder: '/work', prompt: 'Go', startedAt: 1, appSessionId: 's1', ...sessionOver }, ...over })

const working: LiveEntry = { state: 'working', startedAt: NOW - 1000, lastActivityAt: NOW, activity: 'Running npm test' }
const finished = (text: string): TurnEnd => ({ isError: false, interrupted: false, text })

describe('taskTransition', () => {
  it('AC 1: a turn running moves a Pending task to In progress with the live activity', () => {
    const tr = taskTransition(session(), working, undefined, undefined, appTask(), NOW)
    expect(tr).toMatchObject({ taskId: 't1', appSessionId: 's1', from: 'pending', derived: { status: 'progress', activity: 'Running npm test' }, lastActivityAt: NOW })
  })

  it('a task already In progress is not written again for a new activity line', () => {
    expect(taskTransition(session(), working, undefined, undefined, appTask({ status: 'progress' }), NOW)).toBeNull()
  })

  it('AC 2: a pending request moves it to Waiting for you with its line, and asks once', () => {
    const request = { line: 'Run `npm test`?', raised: true }
    const tr = taskTransition(session(), working, request, undefined, appTask({ status: 'progress' }), NOW)
    expect(tr).toMatchObject({ from: 'progress', derived: { status: 'waiting', question: 'Run `npm test`?' }, asked: true })
  })

  it('answering one of two requests changes the line but is not a new ask', () => {
    const waiting = appTask({ status: 'waiting' }, { question: 'Run `npm test`? (+1 more)' })
    const tr = taskTransition(session(), working, { line: 'Edit a.ts?', raised: false }, undefined, waiting, NOW)
    expect(tr).toMatchObject({ derived: { status: 'waiting', question: 'Edit a.ts?' }, asked: false })
  })

  it('AC 3: a successful result moves it to In review with the final message', () => {
    const tr = taskTransition(session(), undefined, undefined, finished('Done. All tests pass.'), appTask({ status: 'progress' }), NOW)
    expect(tr).toMatchObject({ derived: { status: 'review', finalText: 'Done. All tests pass.' } })
    expect(tr).not.toHaveProperty('asked')
  })

  it('AC 4: a final message that ends with a question moves it to Waiting for you with that text', () => {
    const tr = taskTransition(session(), undefined, undefined, finished('I changed it.\nShould I also update the tests?'), appTask({ status: 'progress' }), NOW)
    expect(tr).toMatchObject({ derived: { status: 'waiting', question: 'I changed it.\nShould I also update the tests?' } })
  })

  it('a question mark in code or a link is not a question', () => {
    const tr = taskTransition(session(), undefined, undefined, finished('Set `a ? b : c`, see https://x.dev/?page=2'), appTask({ status: 'progress' }), NOW)
    expect(tr?.derived.status).toBe('review')
  })

  it('AC 5: an error result moves it to Waiting for you with the reason (TQ-006 A)', () => {
    const tr = taskTransition(session(), undefined, undefined, { isError: true, interrupted: false, text: '', error: 'The build failed.' }, appTask({ status: 'progress' }), NOW)
    expect(tr?.derived).toEqual({ status: 'waiting', question: 'Claude stopped with an error: The build failed. Respond to continue.' })
  })

  it('an error with no reason of its own does not repeat itself', () => {
    expect(errorQuestion('Claude stopped with an error.')).toBe('Claude stopped with an error. Respond to continue.')
    expect(errorQuestion(undefined)).toBe('Claude stopped with an error. Respond to continue.')
  })

  it('a stopped turn is left to Stop (negative)', () => {
    expect(taskTransition(session(), undefined, undefined, { isError: false, interrupted: true, text: '' }, appTask({ status: 'progress' }), NOW)).toBeNull()
  })

  it('AC 6: Juan moved it to Pending during the turn: it stays until activity after the move', () => {
    const moved = appTask({ status: 'pending' }, { manualMoveAt: NOW })
    expect(taskTransition(session(), working, undefined, undefined, moved, NOW)).toBeNull()
    expect(taskTransition(session(), working, undefined, undefined, moved, NOW + 1)).toMatchObject({ from: 'pending', manualMoveAt: NOW, derived: { status: 'progress' } })
  })

  it('a Done task does not move without activity after it was done (Q-004, R-CL-26)', () => {
    const done = appTask({ status: 'done', doneAt: NOW })
    expect(taskTransition(session(), working, undefined, undefined, done, NOW)).toBeNull()
    expect(taskTransition(session(), working, undefined, undefined, done, NOW + 5)).toMatchObject({ derived: { status: 'progress' } })
  })

  it('a move to clear is a change even when the lane is already right', () => {
    const moved = appTask({ status: 'progress' }, { manualMoveAt: NOW - 10 })
    expect(taskTransition(session(), working, undefined, undefined, moved, NOW)).toMatchObject({ derived: { status: 'progress' }, manualMoveAt: NOW - 10 })
  })

  it('the same final message again changes nothing', () => {
    const review = appTask({ status: 'review' }, { finalText: 'Done.' })
    expect(taskTransition(session(), undefined, undefined, finished('Done.'), review, NOW)).toBeNull()
  })

  it('nothing to say with no turn, no request and no result', () => {
    expect(taskTransition(session(), undefined, undefined, undefined, appTask(), NOW)).toBeNull()
  })

  it('AC 8 (negative): a project or general session changes no task', () => {
    const request = { line: 'Run `npm test`?', raised: true }
    for (const owner of [{ kind: 'project', projectId: 'p' }, { kind: 'general' }] as const) {
      expect(taskTransition(session({ owner }), working, request, undefined, appTask(), NOW)).toBeNull()
    }
  })

  it('another task, another session, a stopped or failed task, and no task are left alone (negative)', () => {
    const request = { line: 'Run `npm test`?', raised: true }
    expect(taskTransition(session(), working, request, undefined, undefined, NOW)).toBeNull()
    expect(taskTransition(session(), working, request, undefined, appTask({ id: 't2' }), NOW)).toBeNull()
    expect(taskTransition(session({ id: 's2' }), working, request, undefined, appTask(), NOW)).toBeNull()
    expect(taskTransition(session(), working, request, undefined, appTask({}, { stopped: { by: 'you', at: 1 } }), NOW)).toBeNull()
    expect(taskTransition(session(), working, request, undefined, appTask({}, { failed: { at: 1, reason: 'x', exitCode: 1 } }), NOW)).toBeNull()
    expect(taskTransition(session(), working, request, undefined, task({ id: 't1', session: { kind: 'background', folder: '/w', prompt: 'p', startedAt: 1, cliSessionId: 'c1' } }), NOW)).toBeNull()
  })
})
