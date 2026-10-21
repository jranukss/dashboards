import { describe, expect, it } from 'vitest'
import type { ProjectColor } from './model.ts'
import { PROJECT_COLORS, isProjectColor, leastUsedColor } from './projects.ts'

const used = (...colors: ProjectColor[]) => colors.map((color) => ({ color }))

describe('leastUsedColor (Q-035, T02.05 AC 4)', () => {
  it('starts with the first colour of the palette', () => {
    expect(leastUsedColor([])).toBe('cobalt')
  })

  it('picks the unused colour when six projects use five', () => {
    expect(leastUsedColor(used('cobalt', 'cobalt', 'violet', 'green', 'amber', 'teal'))).toBe('rose')
  })

  it('picks the least used, ties by palette order, when all are used', () => {
    expect(leastUsedColor(used('cobalt', 'cobalt', 'violet', 'violet', 'green', 'amber', 'rose', 'teal', 'teal'))).toBe('green')
    expect(leastUsedColor(used(...PROJECT_COLORS, ...PROJECT_COLORS))).toBe('cobalt')
  })

  it('does not count archived projects', () => {
    expect(leastUsedColor([...used('cobalt', 'violet', 'green', 'amber', 'teal'), { color: 'rose', closedAt: 5 }])).toBe('rose')
  })
})

describe('isProjectColor', () => {
  it('accepts the six names only', () => {
    expect(PROJECT_COLORS.every(isProjectColor)).toBe(true)
    expect(['blue', '', null, 3, 'toString'].some(isProjectColor)).toBe(false)
  })
})
