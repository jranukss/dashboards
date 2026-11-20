import { expect, test } from 'vitest'
import { placeMenu } from './menuPlacement'

const viewport = { width: 1280, height: 500 }
const list = { width: 220, height: 291 }
const at = (top: number, left: number, size = 32) => ({ top, left, right: left + size, bottom: top + size })

test('T03.12 opens below the trigger, start-aligned, when there is room', () => {
  const p = placeMenu({ trigger: at(40, 100), list, viewport })
  expect(p).toEqual({ top: 76, left: 100, maxHeight: undefined, up: false, start: true })
})

test('T03.12 flips above when the list does not fit below and there is more room above', () => {
  const p = placeMenu({ trigger: at(423, 100), list, viewport })
  expect(p.up).toBe(true)
  expect(p.top).toBe(423 - 4 - 291)
  expect(p.maxHeight).toBeUndefined()
})

test('T03.12 stays below when neither side fits and below has more room, capping the height', () => {
  const p = placeMenu({ trigger: at(40, 100), list: { width: 220, height: 900 }, viewport })
  expect(p.up).toBe(false)
  expect(p.maxHeight).toBe(500 - 72 - 4 - 8)
  expect(p.top + p.maxHeight!).toBeLessThanOrEqual(500 - 8)
})

test('T03.12 caps the height above when above is the larger side', () => {
  const p = placeMenu({ trigger: at(400, 100), list: { width: 220, height: 900 }, viewport })
  expect(p.up).toBe(true)
  expect(p.maxHeight).toBe(400 - 4 - 8)
  expect(p.top).toBe(8)
})

test('T03.12 shifts to the trigger\'s end edge when the list would pass the right edge', () => {
  const p = placeMenu({ trigger: at(40, 1240), list, viewport })
  expect(p.start).toBe(false)
  expect(p.left).toBe(1272 - 220)
})

test('T03.12 align end keeps the end edge, and falls back to start when the left edge would be passed', () => {
  expect(placeMenu({ trigger: at(40, 600), list, viewport, align: 'end' })).toMatchObject({ start: false, left: 632 - 220 })
  expect(placeMenu({ trigger: at(40, 10), list, viewport, align: 'end' })).toMatchObject({ start: true, left: 10 })
})

test('T03.12 stays 8px inside the window when neither alignment fits (a narrow window)', () => {
  const p = placeMenu({ trigger: at(40, 150), list: { width: 400, height: 100 }, viewport: { width: 360, height: 640 } })
  expect(p.left).toBe(8)
})

test('T03.12 a trigger scrolled out of view never yields a negative cap', () => {
  const p = placeMenu({ trigger: at(-200, 100), list, viewport })
  expect(p.maxHeight ?? 0).toBeGreaterThanOrEqual(0)
})

test('T16.10 prefer up opens above when the list fits there, even with room below', () => {
  const p = placeMenu({ trigger: at(400, 100), list, viewport: { width: 1280, height: 900 }, prefer: 'up' })
  expect(p.up).toBe(true)
  expect(p.top).toBe(400 - 4 - 291)
})

test('T16.10 prefer up flips down when there is no room above', () => {
  const p = placeMenu({ trigger: at(40, 100), list, viewport, prefer: 'up' })
  expect(p.up).toBe(false)
  expect(p.top).toBe(76)
})
