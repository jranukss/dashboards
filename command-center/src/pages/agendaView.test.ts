import { describe, expect, it } from 'vitest'
import type { CalendarCache } from '../../shared/model.ts'
import { meetingRows, nextMeetingText, remaining, sourceLine, span, timeOf } from './agendaView.ts'

const NOW = new Date(2026, 10, 10, 9, 0, 0).getTime()
const MIN = 60_000
const event = (title: string, from: number, to: number, over = {}) => ({ title, start: NOW + from * MIN, end: NOW + to * MIN, ...over })
const cache = (events: CalendarCache['events'], over: Partial<CalendarCache> = {}): CalendarCache => ({ events, fetchedAt: NOW - 4 * MIN, state: 'ok', ...over })

describe('agendaView', () => {
  it('writes spans as minutes and hours', () => {
    expect([span(25), span(60), span(65), span(180)]).toEqual(['25 min', '1 h', '1 h 5 min', '3 h'])
  })

  it('keeps the meetings that have not ended, in start order, and drops one at its end (exactly 0)', () => {
    const events = [event('Later', 120, 150), event('Over', -60, 0), event('Now', -10, 20)]
    expect(remaining(events, NOW).map((e) => e.title)).toEqual(['Now', 'Later'])
    expect(remaining(events, NOW + 20 * MIN).map((e) => e.title)).toEqual(['Later'])
  })

  it('makes the first the callout: "in 25 min", and "Now" once it has started, down to the start itself', () => {
    const soon = [event('Check-in', 25, 55, { joinUrl: 'https://x.example.test/j' }), event('Planning', 180, 240)]
    const [next, rest] = meetingRows(soon, NOW)
    expect(next).toMatchObject({ next: true, now: false, startsIn: 'in 25 min', time: timeOf(NOW + 25 * MIN), end: timeOf(NOW + 55 * MIN), meta: '30 min', joinUrl: 'https://x.example.test/j' })
    expect(rest).toMatchObject({ title: 'Planning', meta: '1 h' })
    expect(rest.next).toBeUndefined()
    expect(meetingRows(soon, NOW + 24.5 * MIN)[0].startsIn).toBe('in 1 min')
    expect(meetingRows(soon, NOW + 25 * MIN)[0]).toMatchObject({ now: true, startsIn: 'Now' })
  })

  it('shows the meeting detail after the duration, and a link only when there is one (AC 4)', () => {
    const [row] = meetingRows([event('Sync', 5, 35, { meta: '3 attendees' })], NOW)
    expect(row.meta).toBe('30 min · 3 attendees')
    expect(row.joinUrl).toBeUndefined()
  })

  it('says the next meeting in the header', () => {
    expect(nextMeetingText(cache([event('A', 25, 55)]), NOW)).toBe('Next meeting in 25 min')
    expect(nextMeetingText(cache([event('A', -5, 55)]), NOW)).toBe('Next meeting now')
    expect(nextMeetingText(cache([event('A', 125, 155)]), NOW)).toBe('Next meeting in 2 h 5 min')
    expect(nextMeetingText(cache([event('A', -50, -5)]), NOW)).toBe('No more meetings today')
    expect(nextMeetingText(cache([], { state: 'stale' }), NOW)).toBe('No more meetings today')
  })

  it('says nothing in the header when the calendar has not answered (negative)', () => {
    expect(nextMeetingText(undefined, NOW)).toBeUndefined()
    expect(nextMeetingText(cache([], { state: 'unavailable' }), NOW)).toBeUndefined()
    expect(nextMeetingText(cache([], { state: 'disconnected' }), NOW)).toBeUndefined()
  })

  it('writes the source line for each state', () => {
    expect(sourceLine(cache([]), NOW)).toEqual({ state: 'ok', source: 'From Google Calendar · updated 4 min ago · refreshes every 10 min' })
    expect(sourceLine(cache([], { fetchedAt: NOW - 20_000 }), NOW).source).toContain('updated just now')
    expect(sourceLine(cache([], { fetchedAt: NOW - 125 * MIN }), NOW).source).toContain('updated 2 h ago')
    expect(sourceLine(cache([], { state: 'stale', fetchedAt: new Date(2026, 10, 10, 9, 40).getTime() }), NOW)).toEqual({
      state: 'stale',
      source: "Couldn't refresh from Google Calendar · last updated 09:40",
    })
    expect(sourceLine(cache([], { state: 'unavailable', fetchedAt: undefined }), NOW)).toEqual({ state: 'unavailable' })
    expect(sourceLine(cache([], { state: 'disconnected', fetchedAt: undefined }), NOW)).toEqual({ state: 'disconnected' })
    expect(sourceLine(undefined, NOW)).toEqual({ state: 'unavailable' })
  })
})
