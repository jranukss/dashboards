import { describe, expect, it } from 'vitest'
import { createRing } from './ring.ts'

describe('terminal ring buffer', () => {
  it('T17.01 keeps output in order', () => {
    const ring = createRing(100)
    ring.push('a')
    ring.push('')
    ring.push('bc')
    expect(ring.text()).toBe('abc')
    expect(ring.size).toBe(3)
  })

  it('T17.01 drops whole old chunks past the limit', () => {
    const ring = createRing(10)
    ring.push('aaaa')
    ring.push('bbbb')
    ring.push('cccc')
    expect(ring.text()).toBe('bbbbcccc')
    expect(ring.size).toBe(8)
  })

  it('T17.01 one chunk over the limit keeps its end', () => {
    const ring = createRing(5)
    ring.push('0123456789')
    expect(ring.text()).toBe('56789')
    expect(ring.size).toBe(5)
  })

  it('T17.01 counts bytes, not characters, and never keeps half a character', () => {
    const ring = createRing(5)
    ring.push('ééé')
    expect(Buffer.byteLength(ring.text())).toBeLessThanOrEqual(5)
    expect(ring.text()).not.toContain('�')
    expect(ring.text()).toBe('éé')
  })
})
