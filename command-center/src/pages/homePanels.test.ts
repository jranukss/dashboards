import { describe, expect, test } from 'vitest'
import type { LiveEntry } from '../../shared/live.ts'
import { waitingForJuan } from '../../shared/counts.ts'
import type { ClaudeSession, Project, Task } from '../../shared/model.ts'
import { claudeSession, NOW, project, task } from '../../tests/store-builders.ts'
import { waitingRows, waitingTasks, workingRows, workingSessionRows, workingTasks } from './homePanels.ts'

const MIN = 60_000
const playground = project('playground', { name: 'Playground', color: 'teal' })
const session = (over = {}) => ({ kind: 'background' as const, folder: 'C:\\x', prompt: 'p', startedAt: NOW - 60 * MIN, ...over })
/** The rows Home draws: what `waitingForJuan` picks, in its order. */
const rowsOf = (tasks: Task[], projects: Project[], sessions: ClaudeSession[] = []) => waitingRows(waitingForJuan({ projects, tasks, sessions }).items, projects, NOW)
const entry = (over: Partial<LiveEntry> = {}): LiveEntry => ({ state: 'working', startedAt: NOW - 6 * MIN, lastActivityAt: NOW, ...over })

describe('T09.02 waiting rows', () => {
  const older = task({ projectId: 'playground', status: 'waiting', title: 'Old question', session: session({ askedAt: NOW - 30 * MIN, question: 'Which library?' }) })
  const newer = task({ projectId: 'playground', status: 'waiting', title: 'New question', session: session({ askedAt: NOW - 4 * MIN, question: 'Retry?' }) })
  const hidden = task({ projectId: 'old', status: 'waiting', title: 'Hidden', session: session({ askedAt: NOW - 90 * MIN }) })

  test('AC 1 the oldest question comes first and each row has its project, question and "Asked N min ago"', () => {
    const rows = rowsOf([newer, older], [playground])
    expect(rows.map((r) => r.title)).toEqual(['Old question', 'New question'])
    expect(rows[0]).toEqual({ id: older.id, title: 'Old question', kind: 'question', project: { name: 'Playground', color: 'teal' }, question: 'Which library?', asked: 'Asked 30 min ago' })
    expect(rows[1]!.asked).toBe('Asked 4 min ago')
  })

  test('AC 4 a waiting task of an archived project is left out (negative)', () => {
    expect(waitingTasks([older, hidden], [playground])).toEqual([older])
  })

  test('only waiting tasks, and a task with no question or time just has its title', () => {
    const bare = task({ projectId: 'playground', status: 'waiting', title: 'Bare' })
    expect(rowsOf([bare, task({ projectId: 'playground', status: 'progress' })], [playground])).toEqual([{ id: bare.id, title: 'Bare', project: { name: 'Playground', color: 'teal' } }])
  })
})

describe('T16.14 session rows', () => {
  const alpha = project('alpha', { name: 'Alpha', color: 'cobalt' })
  const MINUTE = 60_000
  const asked = claudeSession({ title: 'Fix the build', owner: { kind: 'project', projectId: 'alpha' }, state: 'waiting', question: 'Run `npm test`? (+1 more)', asking: 'permission', updatedAt: NOW - 9 * MINUTE })
  const chat = claudeSession({ title: 'Plan the week', state: 'waiting', question: 'Which day?', asking: 'question', updatedAt: NOW - 3 * MINUTE })

  test('AC 3 a project session and a general conversation get the owner line, the tag, the question line and the time', () => {
    expect(rowsOf([], [alpha], [chat, asked])).toEqual([
      { id: asked.id, title: 'Fix the build', kind: 'permission', project: { name: 'Alpha · Claude session', color: 'cobalt' }, question: 'Run `npm test`? (+1 more)', asked: 'Asked 9 min ago' },
      { id: chat.id, title: 'Plan the week', kind: 'question', project: { name: 'General conversation' }, question: 'Which day?', asked: 'Asked 3 min ago' },
    ])
  })

  test('AC 4 a session the helper stopped is tagged Stopped with the reason, and no "Asked"', () => {
    const stopped = claudeSession({ title: 'Long build', state: 'stopped', stopped: { by: 'helper-stop', at: NOW - MINUTE } })
    const restarted = claudeSession({ title: 'Other build', state: 'stopped', stopped: { by: 'helper-restart', at: NOW - 2 * MINUTE } })
    const failed = claudeSession({ title: 'Broken', state: 'failed', error: 'Usage limit reached', updatedAt: NOW - 3 * MINUTE })
    const rows = rowsOf([], [alpha], [stopped, restarted, failed])
    expect(rows.map((r) => [r.title, r.kind, r.question, r.asked])).toEqual([
      ['Broken', 'stopped', 'Usage limit reached', undefined],
      ['Other build', 'stopped', 'Stopped because the background helper restarted. Respond to continue.', undefined],
      ['Long build', 'stopped', 'Stopped when the background helper was stopped. Respond to continue.', undefined],
    ])
  })

  test('a task stopped by the helper is tagged Stopped with its reason too', () => {
    const t = task({ projectId: 'alpha', status: 'waiting', session: { kind: 'app', appSessionId: 'x', folder: 'C:/x', prompt: 'p', startedAt: 0, stopped: { by: 'helper-stop', at: NOW } } })
    expect(rowsOf([t], [alpha])[0]).toMatchObject({ kind: 'stopped', question: 'Stopped when the background helper was stopped. Respond to continue.' })
  })

  test('working rows list project and general sessions that work, linking to their page; archived, idle and task sessions are left out (negative)', () => {
    const working = claudeSession({ title: 'Refactor', owner: { kind: 'project', projectId: 'alpha' }, state: 'working', updatedAt: NOW })
    const generalWorking = claudeSession({ title: 'Talk', state: 'working', updatedAt: NOW - MINUTE })
    const archived = claudeSession({ title: 'Old', owner: { kind: 'project', projectId: 'old' }, state: 'working' })
    const forTask = claudeSession({ title: 'Task one', owner: { kind: 'task', taskId: 't1' }, state: 'working' })
    const rows = workingSessionRows([generalWorking, archived, forTask, working, claudeSession({ state: 'idle' })], [alpha])
    expect(rows).toEqual([
      { id: working.id, title: 'Refactor', project: 'Alpha', color: 'cobalt', activity: 'working', href: `/sessions/${working.id}` },
      { id: generalWorking.id, title: 'Talk', project: 'General conversation', activity: 'working', href: `/sessions/${generalWorking.id}` },
    ])
  })
})

describe('T09.02 working rows', () => {
  const first = task({ projectId: 'playground', status: 'progress', title: 'First', session: session() })
  const second = task({ projectId: 'playground', status: 'progress', title: 'Second', session: session() })
  const chat = task({ status: 'progress', title: 'Help Steven' })

  test('AC 1 newest start first, each with its project and running time', () => {
    const live = new Map([[first.id, entry({ startedAt: NOW - 20 * MIN })], [second.id, entry({ startedAt: NOW - 20_000 })]])
    expect(workingRows([first, second], [playground], live, NOW)).toEqual([
      { id: second.id, title: 'Second', project: 'Playground', color: 'teal', running: 'now' },
      { id: first.id, title: 'First', project: 'Playground', color: 'teal', running: '20 min' },
    ])
  })

  test('a general task is listed only while Claude replies, as "replying"', () => {
    expect(workingTasks([chat], [playground], new Map([[chat.id, entry()]]))).toEqual([])
    expect(workingRows([chat], [playground], new Map([[chat.id, entry({ replying: true })]]), NOW)).toEqual([{ id: chat.id, title: 'Help Steven', activity: 'replying' }])
  })

  test('AC 5 a task that left In progress, or whose session is not working, is not listed (negative)', () => {
    const moved = { ...first, status: 'review' as const }
    expect(workingTasks([moved], [playground], new Map([[first.id, entry()]]))).toEqual([])
    expect(workingTasks([first], [playground], new Map([[first.id, entry({ state: 'waiting' })]]))).toEqual([])
    expect(workingTasks([first], [playground], new Map())).toEqual([])
  })

  test('an archived project, a quiet entry and a desktop launch not yet sent are not listed (negative; Q-039, R-CL-4)', () => {
    const old = task({ projectId: 'old', status: 'progress', session: session() })
    const launching = task({ projectId: 'playground', status: 'progress', session: session({ kind: 'desktop', launch: { at: NOW } }) })
    const live = new Map([[old.id, entry()], [first.id, entry({ quiet: true })], [launching.id, entry()]])
    expect(workingTasks([old, first, launching], [playground], live)).toEqual([])
  })
})
