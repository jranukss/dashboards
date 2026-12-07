import { describe, expect, it } from 'vitest'
import { centredTop, neighbourInLane } from './keyboardStep.ts'

const layout = { pending: ['a', 'b'], 'in-progress': ['c', 'd', 'e'] }

describe('neighbourInLane', () => {
  it('steps to the next and the previous card of the same lane', () => {
    expect(neighbourInLane(layout, 'c', 1)).toBe('d')
    expect(neighbourInLane(layout, 'e', -1)).toBe('d')
  })
  it('never leaves the lane: nothing past the first or last card', () => {
    expect(neighbourInLane(layout, 'e', 1)).toBeUndefined()
    expect(neighbourInLane(layout, 'c', -1)).toBeUndefined()
    expect(neighbourInLane(layout, 'b', 1)).toBeUndefined()
  })
  it('knows no card that is not on the board', () => {
    expect(neighbourInLane(layout, 'z', 1)).toBeUndefined()
  })
})

describe('centredTop', () => {
  // A short, a 3x-tall and a short card, 10 px apart: the dragged first card (60 high) must land closest to the tall one.
  const rects = [{ top: 0, height: 60 }, { top: 70, height: 180 }, { top: 260, height: 60 }]
  const centre = (r: { top: number; height: number }) => r.top + r.height / 2
  it('puts the dragged box closest to the next card, however tall it is', () => {
    const top = centredTop(rects[1]!, 60)
    const dragged = { top, height: 60 }
    const nearest = rects.map((r, i) => [Math.abs(centre(r) - centre(dragged)), i] as const).sort((x, y) => x[0] - y[0])[0]![1]
    expect(nearest).toBe(1)
  })
  it('matches a plain step between short cards', () => {
    expect(centredTop({ top: 70, height: 60 }, 60)).toBe(70)
  })
})
