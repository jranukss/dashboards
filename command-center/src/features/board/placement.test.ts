import { expect, test } from 'vitest'
import { moveInLayout, neighbours, positionOf } from './placement.ts'

test('T06.02 a drop above the first card has that card as its next neighbour', () => {
  expect(neighbours(['a', 'b', 'c'], ['c', 'a', 'b'], 'c')).toEqual({ beforeId: 'a' })
})

test('T06.02 a drop at the end of the shown Done lane lands above the hidden older task (R-TASK-5e)', () => {
  // Shown: recent1, recent2, then the dropped card; hidden: older1, older2 sit below in the lane.
  const lane = ['recent1', 'recent2', 'older1', 'older2', 'x']
  expect(neighbours(lane, ['recent1', 'recent2', 'x'], 'x')).toEqual({ beforeId: 'older1' })
})

test('T06.02 a drop at the very end of a lane with nothing hidden goes after its last card', () => {
  expect(neighbours(['a', 'b', 'x'], ['a', 'b', 'x'], 'x')).toEqual({ afterId: 'b' })
})

test('T06.02 a drop into an empty lane has no neighbour', () => {
  expect(neighbours(['x'], ['x'], 'x')).toEqual({})
})

test('T06.02 a neighbour that left the lane during the drag is skipped (R-TASK-5b)', () => {
  expect(neighbours(['b', 'x'], ['a', 'x', 'b'], 'x')).toEqual({ beforeId: 'b' })
  expect(neighbours(['a', 'x'], ['a', 'x', 'gone'], 'x')).toEqual({ afterId: 'a' })
})

test('T06.02 the chosen below slot is kept in another lane (R-TASK-5a)', () => {
  const layout = { pending: ['p1'], review: ['r1', 'r2'] }
  const next = moveInLayout(layout, 'p1', 'r1', true)
  expect(next.review).toEqual(['r1', 'p1', 'r2'])
  expect(moveInLayout(layout, 'p1', 'r1', false).review).toEqual(['p1', 'r1', 'r2'])
  expect(positionOf(next, 'p1')).toEqual({ status: 'review', position: 2, total: 3 })
})

test('T06.02 moving within a lane takes the other card place, and onto itself changes nothing', () => {
  const layout = { pending: ['a', 'b', 'c'] }
  expect(moveInLayout(layout, 'c', 'a', false).pending).toEqual(['c', 'a', 'b'])
  expect(moveInLayout(layout, 'a', 'c', true).pending).toEqual(['b', 'c', 'a'])
  expect(moveInLayout(layout, 'a', 'a', false)).toBe(layout)
})

test('T06.11 with a pointer, a card in its own lane goes above or below the card it is over by the centre rule (BUG-062)', () => {
  const layout = { pending: ['a', 'b', 'c'] }
  expect(moveInLayout(layout, 'c', 'a', true, true).pending).toEqual(['a', 'c', 'b'])
  expect(moveInLayout(layout, 'c', 'a', false, true).pending).toEqual(['c', 'a', 'b'])
  expect(moveInLayout(layout, 'a', 'c', false, true).pending).toEqual(['b', 'a', 'c'])
  expect(moveInLayout(layout, 'a', 'c', true, true).pending).toEqual(['b', 'c', 'a'])
  // Already on the chosen side: nothing changes.
  expect(moveInLayout(layout, 'c', 'b', true, true)).toBe(layout)
  expect(moveInLayout(layout, 'a', 'b', false, true)).toBe(layout)
  expect(moveInLayout(layout, 'a', 'a', true, true)).toBe(layout)
})
