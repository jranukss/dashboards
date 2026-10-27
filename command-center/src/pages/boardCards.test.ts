import { expect, test } from 'vitest'
import type { Task } from '../../shared/model.ts'
import { boardSummary, cardDue, cardProps } from './boardCards.ts'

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
