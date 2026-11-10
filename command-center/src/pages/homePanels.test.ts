import { describe, expect, test } from 'vitest'
import type { LiveEntry } from '../../shared/live.ts'
import { NOW, project, task } from '../../tests/store-builders.ts'
import { waitingRows, waitingTasks, workingRows, workingTasks } from './homePanels.ts'

const MIN = 60_000
const playground = project('playground', { name: 'Playground', color: 'teal' })
const session = (over = {}) => ({ kind: 'background' as const, folder: 'C:\\x', prompt: 'p', startedAt: NOW - 60 * MIN, ...over })
const entry = (over: Partial<LiveEntry> = {}): LiveEntry => ({ state: 'working', startedAt: NOW - 6 * MIN, lastActivityAt: NOW, ...over })

describe('T09.02 waiting rows', () => {
  const older = task({ projectId: 'playground', status: 'waiting', title: 'Old question', session: session({ askedAt: NOW - 30 * MIN, question: 'Which library?' }) })
  const newer = task({ projectId: 'playground', status: 'waiting', title: 'New question', session: session({ askedAt: NOW - 4 * MIN, question: 'Retry?' }) })
  const hidden = task({ projectId: 'old', status: 'waiting', title: 'Hidden', session: session({ askedAt: NOW - 90 * MIN }) })

  test('AC 1 the oldest question comes first and each row has its project, question and "Asked N min ago"', () => {
    const rows = waitingRows([newer, older], [playground], NOW)
    expect(rows.map((r) => r.title)).toEqual(['Old question', 'New question'])
    expect(rows[0]).toEqual({ id: older.id, title: 'Old question', project: { name: 'Playground', color: 'teal' }, question: 'Which library?', asked: 'Asked 30 min ago' })
    expect(rows[1]!.asked).toBe('Asked 4 min ago')
  })

  test('AC 4 a waiting task of an archived project is left out (negative)', () => {
    expect(waitingTasks([older, hidden], [playground])).toEqual([older])
  })

  test('only waiting tasks, and a task with no question or time just has its title', () => {
    const bare = task({ projectId: 'playground', status: 'waiting', title: 'Bare' })
    expect(waitingRows([bare, task({ projectId: 'playground', status: 'progress' })], [playground], NOW)).toEqual([{ id: bare.id, title: 'Bare', project: { name: 'Playground', color: 'teal' } }])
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
