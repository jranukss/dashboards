import { describe, expect, test } from 'vitest'
import { MIN_GAP, ORDER_STEP, bottomOf, orderBetween, renumber, topOf } from './order.ts'

describe('orderBetween', () => {
  test('halfway between two neighbours', () => {
    expect(orderBetween(1024, 2048)).toBe(1536)
    expect(orderBetween(-3, 5)).toBe(1)
  })

  test('one step past a single neighbour, and 0 in an empty column', () => {
    expect(orderBetween(undefined, 1024)).toBe(1024 - ORDER_STEP)
    expect(orderBetween(1024, undefined)).toBe(1024 + ORDER_STEP)
    expect(orderBetween(undefined, undefined)).toBe(0)
  })

  test('null when the neighbours differ by 1e-9 (AC 4)', () => {
    expect(orderBetween(1, 1 + 1e-9)).toBeNull()
  })

  test('null when the gap is just under the minimum, a number when it is not', () => {
    expect(orderBetween(10, 10 + MIN_GAP / 2)).toBeNull()
    expect(orderBetween(10, 10 + MIN_GAP * 4)).toBeCloseTo(10 + MIN_GAP * 2)
  })

  test('null when the midpoint of large neighbours one float apart rounds onto one of them', () => {
    const prev = 1_760_000_000_000
    const next = prev + 2 ** -12
    expect(next - prev).toBeGreaterThan(MIN_GAP)
    expect(orderBetween(prev, next)).toBeNull()
  })

  test('null when the neighbours are equal or out of order', () => {
    expect(orderBetween(5, 5)).toBeNull()
    expect(orderBetween(6, 5)).toBeNull()
  })
})

describe('topOf and bottomOf', () => {
  test('one step above the smallest and below the largest', () => {
    expect(topOf([300, -20, 4000])).toBe(-20 - ORDER_STEP)
    expect(bottomOf([300, -20, 4000])).toBe(4000 + ORDER_STEP)
  })

  test('0 for an empty column', () => {
    expect(topOf([])).toBe(0)
    expect(bottomOf([])).toBe(0)
  })
})

describe('renumber', () => {
  test('restores gaps of 1024 in the same sequence (AC 4)', () => {
    const squeezed = [1, 1 + 1e-9, 1 + 2e-9, 7]
    const fresh = renumber(squeezed)
    expect(fresh).toEqual([1024, 2048, 3072, 4096])
    expect(orderBetween(fresh[0], fresh[1])).toBe(1536)
  })

  test('an empty column stays empty', () => {
    expect(renumber([])).toEqual([])
  })
})
