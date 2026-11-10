/**
 * Reads the calendar call's answer `{events[{title,start,end,joinUrl,meta}]}` (R-MEET-1, T09.04). Claude only
 * proposes: an event that does not make sense is dropped, never guessed at. Times arrive as ISO 8601 with the
 * event's own UTC offset and are kept as the instant they name, so the order does not depend on the offset
 * or on the model's own order.
 */
import type { CalendarCache } from '../../shared/model.ts'

export type CalendarEvent = CalendarCache['events'][number]

/** The most events and the longest text taken from one answer. */
const MAX_EVENTS = 100
const MAX_TEXT_CHARS = 300
const MAX_URL_CHARS = 2000
const DAY_MS = 24 * 60 * 60 * 1000

/** Date and time with an offset: `2026-11-10T10:00:00-06:00` or `...Z`. A date alone, or a time with no offset, is not accepted. */
const WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/i
const MIDNIGHT = /T00:00(:00(\.0+)?)?(Z|[+-]\d{2}:?\d{2})$/i

/** The instant a timestamp with an offset names, or undefined. */
function instant(value: unknown): number | undefined {
  if (typeof value !== 'string' || !WITH_OFFSET.test(value.trim())) return undefined
  const ms = Date.parse(value.trim())
  return Number.isNaN(ms) ? undefined : ms
}

const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.trim().slice(0, max) : '')

/** The link when it is an `https:` URL, else undefined (an empty value, `javascript:` and `http:` are no link). */
export function httpsLink(value: unknown): string | undefined {
  const link = text(value, MAX_URL_CHARS + 1)
  if (!link || link.length > MAX_URL_CHARS) return undefined
  try {
    return new URL(link).protocol === 'https:' ? link : undefined
  } catch {
    return undefined
  }
}

/**
 * The timed events of an answer, ordered by start, or undefined when the answer is not `{events: [...]}`.
 * Dropped: an event with no title, a start or end that does not parse, an end before the start, and all-day
 * events (a date with no time, or a whole number of days from one midnight to another, which is how the
 * calendar writes a holiday: those are not meetings to join).
 */
export function readEvents(value: unknown): CalendarEvent[] | undefined {
  if (!value || typeof value !== 'object' || !Array.isArray((value as { events?: unknown }).events)) return undefined
  const events: CalendarEvent[] = []
  for (const item of (value as { events: unknown[] }).events.slice(0, MAX_EVENTS)) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Record<string, unknown>
    const start = instant(raw.start)
    const end = instant(raw.end)
    const title = text(raw.title, MAX_TEXT_CHARS)
    if (!title || start === undefined || end === undefined || end < start) continue
    if (MIDNIGHT.test(String(raw.start).trim()) && end > start && (end - start) % DAY_MS === 0) continue
    const joinUrl = httpsLink(raw.joinUrl)
    const meta = text(raw.meta, MAX_TEXT_CHARS)
    events.push({ title, start, end, ...(joinUrl ? { joinUrl } : {}), ...(meta ? { meta } : {}) })
  }
  return events.sort((a, b) => a.start - b.start || a.end - b.end)
}
