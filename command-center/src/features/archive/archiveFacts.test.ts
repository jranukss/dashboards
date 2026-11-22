import { describe, expect, it } from 'vitest'
import type { Task } from '../../../shared/model.ts'
import { liveRuns } from '../../../shared/runs.ts'
import { archiveFacts, archiveLines, bannerSentences, stoppedRuns } from './archiveFacts.ts'

const today = new Date(2026, 9, 20)
const task = (fields: Partial<Task>): Task => ({ id: 't', title: 't', details: '', status: 'pending', priority: 'none', order: 1, createdAt: 1, updatedAt: 1, history: [], rev: 1, ...fields })
const session = (kind: 'background' | 'desktop', extra: Partial<NonNullable<Task['session']>> = {}) => ({ kind, folder: 'C:/work', prompt: 'p', startedAt: 1, ...extra })

describe('T05.07 archiveFacts', () => {
  it('counts open tasks, live runs, desktop conversations, tasks due within 7 days and questions; the sessions the app runs add to the runs', () => {
    const facts = archiveFacts(
      [
        task({ id: 'a', due: '2026-10-21' }),
        task({ id: 'b', status: 'progress', session: session('background', { pid: 10 }) }),
        task({ id: 'dead', status: 'progress', session: session('background') }),
        task({ id: 'c', status: 'waiting', session: session('desktop', { question: 'Which?' }) }),
        task({ id: 'd', status: 'done', due: '2026-10-21', session: session('background') }),
        task({ id: 'e', due: '2026-10-27' }),
        task({ id: 'f', due: '2026-10-28' }),
        task({ id: 'g', due: '2026-10-19' }),
        task({ id: 'h', status: 'waiting', session: session('background', { stopped: { by: 'archive', at: 1 } }) }),
      ],
      today,
      2,
    )
    expect(facts).toEqual({ open: 8, sessions: 3, desktop: 1, due: 2, questions: 1 })
  })

  it('writes only the lines that apply, in singular and plural, and never says paused', () => {
    expect(archiveLines({ open: 0, sessions: 0, desktop: 0, due: 0, questions: 0 })).toEqual([])
    expect(archiveLines({ open: 1, sessions: 1, desktop: 1, due: 1, questions: 1 })).toEqual([
      '1 open task stays as it is',
      '1 Claude session stops now; its conversation is kept.',
      '1 conversation in the Claude desktop app keeps running there.',
      '1 task is due in the next 7 days and leaves Due dates.',
      '1 question from Claude stops showing in Waiting for you',
    ])
    const plural = archiveLines({ open: 5, sessions: 2, desktop: 2, due: 3, questions: 2 }).join('\n')
    expect(plural).toContain('5 open tasks stay as they are')
    expect(plural).toContain('2 Claude sessions stop now; their conversations are kept.')
    expect(plural).toContain('2 conversations in the Claude desktop app keep running there.')
    expect(plural).toContain('3 tasks are due in the next 7 days and leave Due dates.')
    expect(plural).toContain('2 questions from Claude stop showing in Waiting for you')
    expect(plural).not.toMatch(/paused/i)
  })

  it('counts runs the archive stopped, and the banner says nothing when there are no sessions', () => {
    expect(stoppedRuns([task({ session: session('background', { stopped: { by: 'archive', at: 1 } }) }), task({ session: session('background', { stopped: { by: 'you', at: 1 } }) })])).toBe(1)
    expect(bannerSentences(0, 0)).toEqual([])
    expect(bannerSentences(1, 1)).toEqual(['1 background run was stopped; its conversation is kept.', '1 conversation in the Claude desktop app keeps running there.'])
    expect(bannerSentences(2, 0)).toEqual(['2 background runs were stopped; their conversations are kept.'])
  })

  it('T07.09 the banner says a run that could not be stopped is still running', () => {
    expect(bannerSentences(0, 0, 1)).toEqual(['1 background run is still running; it could not be stopped.'])
    expect(bannerSentences(1, 0, 2)).toEqual(['1 background run was stopped; its conversation is kept.', '2 background runs are still running; they could not be stopped.'])
  })

  it.each([0, 1, 2])('T07.09 the dialog count is the list the server stops: %i live runs (AC 10)', (n) => {
    const live = Array.from({ length: n }, (_, i) => task({ id: `live-${i}`, status: 'progress', session: session('background', { pid: 100 + i }) }))
    const others = [
      task({ id: 'dead', status: 'progress', session: session('background') }),
      task({ id: 'stopped', status: 'waiting', session: session('background', { stopped: { by: 'archive', at: 1 } }) }),
      task({ id: 'desktop', status: 'progress', session: session('desktop', { pid: 5 }) }),
    ]
    const tasks = [...others, ...live]
    expect(archiveFacts(tasks, today).sessions).toBe(n)
    expect(liveRuns(tasks).map((t) => t.id)).toEqual(live.map((t) => t.id))
  })
})
