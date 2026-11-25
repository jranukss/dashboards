import { describe, expect, test } from 'vitest'
import { splitInput } from './terminalInput.ts'

describe('T17.02 splitInput keeps a paste under the helper limit (T17.05)', () => {
  test('a short line is one piece, and nothing is nothing', () => {
    expect(splitInput('hello\r')).toEqual(['hello\r'])
    expect(splitInput('')).toEqual([])
  })

  test('a long paste comes back whole, in pieces of at most 16,000 units', () => {
    const text = 'abc'.repeat(20_000)
    const pieces = splitInput(text)
    expect(pieces.join('')).toBe(text)
    expect(Math.max(...pieces.map((piece) => piece.length))).toBe(16_000)
    expect(Math.max(...pieces.map((piece) => new TextEncoder().encode(piece).length))).toBeLessThan(64 * 1024)
  })

  test('an emoji is never split between two pieces (negative: no lone surrogate)', () => {
    const text = 'a'.repeat(15_999) + '😀' + 'b'.repeat(10)
    const pieces = splitInput(text)
    expect(pieces).toEqual(['a'.repeat(15_999), '😀' + 'b'.repeat(10)])
    for (const piece of pieces) expect(() => encodeURIComponent(piece)).not.toThrow()
  })
})
