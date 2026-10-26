import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { dueGroup, duration, isIsoDate, isoDate, relative, weekOf } from './dates.ts'

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

describe('weekOf', () => {
  test('a Saturday belongs to Wed Oct 14 – Tue Oct 20, due Tue Oct 20 (AC 1)', () => {
    expect(weekOf(new Date(2026, 9, 17, 15, 30))).toEqual({ start: '2026-10-14', end: '2026-10-20', due: '2026-10-20' })
  })

  test('Wednesday 00:00 local starts the new week, not the previous one (AC 2)', () => {
    expect(weekOf(new Date(2026, 9, 21, 0, 0, 0, 0))).toEqual({ start: '2026-10-21', end: '2026-10-27', due: '2026-10-27' })
    expect(weekOf(new Date(2026, 9, 20, 23, 59, 59, 999)).due).toBe('2026-10-20')
  })

  test('Tuesday is the last day of its own week', () => {
    expect(weekOf(new Date(2026, 9, 20, 9)).start).toBe('2026-10-14')
  })

  test('weeks cross month and year ends', () => {
    expect(weekOf(new Date(2026, 11, 31))).toEqual({ start: '2026-12-30', end: '2027-01-05', due: '2027-01-05' })
  })
})

describe('isoDate', () => {
  test('formats the local calendar date', () => {
    expect(isoDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })
})

describe('isIsoDate', () => {
  test('accepts real calendar dates', () => {
    expect(isIsoDate('2026-10-17')).toBe(true)
    expect(isIsoDate('2028-02-29')).toBe(true)
  })

  test('rejects malformed and rolled-over dates', () => {
    for (const bad of ['', 'abc', '2026-13-01', '2026-02-30', '2026-2-3', '2026-10-17T00:00', ' 2026-10-17', undefined, 20261017]) {
      expect(isIsoDate(bad)).toBe(false)
    }
  })
})

describe('dueGroup', () => {
  const today = new Date(2026, 9, 17, 18, 0)

  test('due today is Today, never Overdue (AC 3)', () => {
    expect(dueGroup('2026-10-17', today)).toBe('today')
    expect(dueGroup('2026-10-17', new Date(2026, 9, 17, 23, 59, 59))).toBe('today')
    expect(dueGroup('2026-10-17', new Date(2026, 9, 17, 0, 0))).toBe('today')
  })

  test('each group by local calendar day', () => {
    expect(dueGroup('2026-10-16', today)).toBe('overdue')
    expect(dueGroup('2025-01-01', today)).toBe('overdue')
    expect(dueGroup('2026-10-18', today)).toBe('tomorrow')
    expect(dueGroup('2026-10-19', today)).toBe('next7')
    expect(dueGroup('2026-10-24', today)).toBe('next7')
    expect(dueGroup('2026-10-25', today)).toBe('later')
  })
})

describe('relative', () => {
  const today = new Date(2026, 9, 17, 9, 0)

  test('due today reads "today", never late (AC 3)', () => {
    expect(relative('2026-10-17', today)).toBe('today')
    expect(relative('2026-10-17', new Date(2026, 9, 17, 23, 59))).toBe('today')
  })

  test('future and past distances', () => {
    expect(relative('2026-10-18', today)).toBe('tomorrow')
    expect(relative('2026-10-19', today)).toBe('in 2 d')
    expect(relative('2026-10-24', today)).toBe('in 7 d')
    expect(relative('2026-10-16', today)).toBe('1 d late')
    expect(relative('2026-10-15', today)).toBe('2 d late')
  })
})

describe('duration', () => {
  const now = new Date(2026, 9, 18, 14, 0).getTime()

  test('under a minute is "now"', () => {
    expect(duration(0, now)).toBe('now')
    expect(duration(59_999, now)).toBe('now')
  })

  test('45 minutes is "45 min"; 3 hours is "3 h"; 2 days is the short date (AC 5)', () => {
    expect(duration(45 * MIN, now)).toBe('45 min')
    expect(duration(3 * HOUR, now)).toBe('3 h')
    expect(duration(2 * DAY, now)).toBe('Oct 16')
  })

  test('boundaries floor to the unit below', () => {
    expect(duration(MIN, now)).toBe('1 min')
    expect(duration(HOUR - 1, now)).toBe('59 min')
    expect(duration(HOUR, now)).toBe('1 h')
    expect(duration(DAY - 1, now)).toBe('23 h')
    expect(duration(DAY, now)).toBe('Oct 17')
  })

  test('duration of NaN or Infinity is now', () => {
    expect(duration(Number.NaN, now)).toBe('now')
    expect(duration(Infinity, now)).toBe('now')
    expect(duration(5 * MIN, now)).toBe('5 min')
  })

  test('negative spans (clock skew) read "now"', () => {
    expect(duration(-5 * MIN, now)).toBe('now')
  })
})

/** Pinned to a zone with a clock change, so these prove the day maths on a machine without one (BUG-009). */
describe('the daylight-saving change on Nov 1 (America/Chicago)', () => {
  let saved: string | undefined
  beforeAll(() => {
    saved = process.env.TZ
    process.env.TZ = 'America/Chicago'
  })
  afterAll(() => {
    if (saved === undefined) delete process.env.TZ
    else process.env.TZ = saved
  })

  test('DST tests run under a zone with a clock change', () => {
    expect(new Date(2026, 9, 20).getTimezoneOffset()).not.toBe(new Date(2026, 10, 2).getTimezoneOffset())
  })

  test('the US daylight-saving change on Nov 1 does not shift the week', () => {
    expect(weekOf(new Date(2026, 10, 1, 1, 30))).toEqual({ start: '2026-10-28', end: '2026-11-03', due: '2026-11-03' })
    expect(weekOf(new Date(2026, 10, 4, 0, 0))).toEqual({ start: '2026-11-04', end: '2026-11-10', due: '2026-11-10' })
  })

  test('the daylight-saving change on Nov 1 does not move a due date between groups', () => {
    const sat = new Date(2026, 9, 31, 23, 30)
    expect(dueGroup('2026-11-01', sat)).toBe('tomorrow')
    expect(dueGroup('2026-11-07', sat)).toBe('next7')
    expect(dueGroup('2026-11-08', sat)).toBe('later')
    expect(dueGroup('2026-10-31', new Date(2026, 10, 1, 0, 30))).toBe('overdue')
  })

  test('counts calendar days across the daylight-saving change', () => {
    expect(relative('2026-11-03', new Date(2026, 9, 31, 12))).toBe('in 3 d')
    expect(relative('2026-10-31', new Date(2026, 10, 2, 12))).toBe('2 d late')
  })
})
