import { describe, expect, it } from 'vitest'
import { httpsLink, readEvents } from './parse.ts'

const event = (over: Record<string, unknown> = {}) => ({ title: 'Standup', start: '2026-11-10T10:00:00-06:00', end: '2026-11-10T10:30:00-06:00', joinUrl: '', meta: '', ...over })
const read = (...events: unknown[]) => readEvents({ events })

describe('calendar answer: events', () => {
  it('T09.04 AC 7: sorts by the instant each start names, not by its text or the answer order, across offsets', () => {
    const events = read(
      event({ title: 'Late', start: '2026-11-10T15:00:00-06:00', end: '2026-11-10T16:00:00-06:00' }),
      // 12:00 at +01:00 is 05:00 at -06:00: the earliest, though its text sorts after "10:00".
      event({ title: 'Lisbon', start: '2026-11-10T12:00:00+01:00', end: '2026-11-10T13:00:00+01:00' }),
      event({ title: 'Morning', start: '2026-11-10T10:00:00-06:00', end: '2026-11-10T10:30:00-06:00' }),
      event({ title: 'UTC', start: '2026-11-10T20:00:00Z', end: '2026-11-10T21:00:00Z' }),
    )!
    expect(events.map((e) => e.title)).toEqual(['Lisbon', 'Morning', 'UTC', 'Late'])
    expect(events[0]).toMatchObject({ start: Date.parse('2026-11-10T05:00:00-06:00'), end: Date.parse('2026-11-10T06:00:00-06:00') })
  })

  it('T09.04 AC 7: drops an all-day event and one whose start does not parse, without failing (negative)', () => {
    const events = read(
      event({ title: 'Holiday', start: '2026-11-10', end: '2026-11-11' }),
      event({ title: 'Holiday as the calendar writes it', start: '2026-11-02T00:00:00-06:00', end: '2026-11-03T00:00:00-06:00' }),
      event({ title: 'Broken', start: 'tomorrow at ten' }),
      event({ title: 'No offset', start: '2026-11-10T10:00:00' }),
      event({ title: 'Impossible', start: '2026-13-45T10:00:00-06:00' }),
      event({ title: 'Broken end', end: 'soon' }),
      event({ title: 'Ends before it starts', end: '2026-11-10T09:00:00-06:00' }),
      event({ title: 'No start', start: undefined }),
      event({ title: 'Kept' }),
    )!
    expect(events.map((e) => e.title)).toEqual(['Kept'])
  })

  it('T09.04 keeps a meeting that starts at midnight and is shorter than a day', () => {
    expect(read(event({ title: 'Night shift', start: '2026-11-10T00:00:00-06:00', end: '2026-11-10T08:00:00-06:00' }))!.map((e) => e.title)).toEqual(['Night shift'])
  })

  it('T09.04 drops items that are not events and an event with no title; keeps meta as given', () => {
    const events = read(null, 'text', 7, event({ title: '  ' }), event({ meta: 'Room 2' }))!
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ title: 'Standup', meta: 'Room 2' })
    expect(events[0]).not.toHaveProperty('joinUrl')
  })

  it('T09.04 an answer that is not {events: [...]} is not read at all', () => {
    for (const bad of [undefined, null, 'x', [], {}, { events: 'none' }, { events: {} }]) expect(readEvents(bad)).toBeUndefined()
    expect(readEvents({ events: [] })).toEqual([])
  })
})

describe('calendar answer: join links', () => {
  it('T09.04 AC 10: keeps any https link, Meet or not', () => {
    expect(read(event({ joinUrl: 'https://example.com/join/x' }))![0]!.joinUrl).toBe('https://example.com/join/x')
    expect(read(event({ joinUrl: ' https://meet.google.com/abc-defg-hij ' }))![0]!.joinUrl).toBe('https://meet.google.com/abc-defg-hij')
  })

  it('T09.04 AC 10: an empty, javascript:, http:, data: or unparseable value is no link, and the event stays (negative)', () => {
    for (const joinUrl of ['', '   ', 'javascript:alert(1)', 'JavaScript:alert(1)', 'http://example.com/x', 'data:text/html,hi', 'meet.google.com/abc', 'https://', 42, null, undefined]) {
      const [kept] = read(event({ joinUrl }))!
      expect(kept, String(joinUrl)).toBeDefined()
      expect(kept).not.toHaveProperty('joinUrl')
    }
  })

  it('T09.04 httpsLink refuses a link longer than 2000 characters', () => {
    expect(httpsLink(`https://example.com/${'a'.repeat(2000)}`)).toBeUndefined()
    expect(httpsLink('https://example.com/a')).toBe('https://example.com/a')
  })
})
